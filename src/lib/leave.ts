import { prisma, withEmployeeLock, type Db } from "@/lib/db";
import { menstrualWindow } from "@/lib/leave-rules";
import type { DayPart, LeaveCode } from "@/generated/prisma/enums";

export const LEAVE_TYPE_ID: Record<LeaveCode, number> = {
  planned: 1,
  unplanned: 2,
  unpaid: 3,
  carried_forward: 4,
};

export function dayAmount(dayPart: DayPart): number {
  return dayPart === "full" ? 1 : 0.5;
}

function toDateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function enumerateDates(start: Date, end: Date): Date[] {
  const dates: Date[] = [];
  const cursor = toDateOnly(start);
  const last = toDateOnly(end);
  while (cursor.getTime() <= last.getTime()) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export type LeaveBalanceSummary = {
  creditedTotal: number;
  used: number;
  lapsed: number;
  pending: number;
  available: number;
};

export async function pendingAmount(employeeId: string, leaveTypeId: number, year: number, db: Db = prisma) {
  const requests = await db.leaveRequest.findMany({
    where: {
      employeeId,
      leaveTypeId,
      status: "pending",
      days: { some: { leaveDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } } },
    },
    include: { days: true },
  });

  return requests
    .flatMap((request) => request.days)
    .filter((day) => day.leaveDate.getUTCFullYear() === year)
    .reduce((sum, day) => sum + dayAmount(day.dayPart), 0);
}

export async function getLeaveBalance(
  employeeId: string,
  leaveTypeId: number,
  year: number,
  db: Db = prisma
): Promise<LeaveBalanceSummary> {
  const balance = await db.leaveBalance.findUnique({
    where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
  });

  const creditedTotal = Number(balance?.creditedTotal ?? 0);
  const used = Number(balance?.used ?? 0);
  const lapsed = Number(balance?.lapsed ?? 0);
  const pending = await pendingAmount(employeeId, leaveTypeId, year, db);

  return { creditedTotal, used, lapsed, pending, available: creditedTotal - used - lapsed - pending };
}

export type LeaveDecisionResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

const NO_LONGER_PENDING = { ok: false, status: 409, error: "Request is no longer pending" } as const;

/**
 * Who may decide someone's request: their approving admin, or, when they have none
 * (admins themselves, usually), any other admin. Nobody decides their own.
 */
export function canDecideFor(employee: { id: string; assignedAdminId: string | null }, adminId: string): boolean {
  if (employee.id === adminId) return false;
  return employee.assignedAdminId ? employee.assignedAdminId === adminId : true;
}

async function loadLeaveForDecision(requestId: string, adminId: string) {
  const request = await prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { id: true, assignedAdminId: true, status: true } }, days: true },
  });
  if (!request) return { request: null, error: { ok: false, status: 404, error: "Request not found" } as const };
  if (!canDecideFor(request.employee, adminId)) {
    return { request: null, error: { ok: false, status: 403, error: "Not authorized for this employee" } as const };
  }
  if (request.status !== "pending") return { request: null, error: NO_LONGER_PENDING };
  return { request, error: null };
}

export async function approveLeaveRequest(requestId: string, adminId: string): Promise<LeaveDecisionResult> {
  const { request, error } = await loadLeaveForDecision(requestId, adminId);
  if (!request) return error;
  if (request.employee.status !== "active") {
    return { ok: false, status: 400, error: "This person is no longer active. Reject the request instead." };
  }

  const year = request.days[0].leaveDate.getUTCFullYear();
  const amount = request.days.reduce((sum, day) => sum + dayAmount(day.dayPart), 0);

  return withEmployeeLock(request.employeeId, async (tx) => {
    // Re-check the balance now: credits can lapse, and other requests can be approved,
    // between submitting and approving. Other pending requests don't count here.
    if (request.leaveTypeId !== LEAVE_TYPE_ID.unpaid) {
      const balance = await getLeaveBalance(request.employeeId, request.leaveTypeId, year, tx);
      if (balance.available + balance.pending < amount) {
        return {
          ok: false,
          status: 409,
          error: `Only ${balance.available + balance.pending} day(s) left in this balance. Reject the request instead.`,
        } as const;
      }
    }

    // Only the first of two simultaneous decisions finds it still pending.
    const claimed = await tx.leaveRequest.updateMany({
      where: { id: requestId, status: "pending" },
      data: { status: "approved", approverId: adminId, decidedAt: new Date() },
    });
    if (claimed.count === 0) return NO_LONGER_PENDING;

    await tx.leaveLedgerEntry.create({
      data: {
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        entryType: "debit",
        amount,
        effectiveDate: new Date(),
        reason: `Approved leave request ${requestId}`,
        createdById: adminId,
      },
    });
    await tx.leaveBalance.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, year } },
      update: { used: { increment: amount } },
      create: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, year, used: amount },
    });
    return { ok: true } as const;
  });
}

export async function rejectLeaveRequest(requestId: string, adminId: string): Promise<LeaveDecisionResult> {
  const { request, error } = await loadLeaveForDecision(requestId, adminId);
  if (!request) return error;

  const claimed = await prisma.leaveRequest.updateMany({
    where: { id: requestId, status: "pending" },
    data: { status: "rejected", approverId: adminId, decidedAt: new Date() },
  });
  return claimed.count === 1 ? { ok: true } : NO_LONGER_PENDING;
}

export async function getWfhBalance(employeeId: string, year: number, db: Db = prisma): Promise<LeaveBalanceSummary> {
  const balance = await db.wfhBalance.findUnique({
    where: { employeeId_year: { employeeId, year } },
  });

  const requests = await db.wfhRequest.findMany({
    where: {
      employeeId,
      kind: "regular",
      status: "pending",
      wfhDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
    },
  });

  const creditedTotal = Number(balance?.credited ?? 0);
  const used = Number(balance?.used ?? 0);
  const lapsed = Number(balance?.lapsed ?? 0);
  const pending = requests.length;

  return { creditedTotal, used, lapsed, pending, available: creditedTotal - used - lapsed - pending };
}

export type MenstrualWfhBalance = {
  credited: number;
  used: number;
  available: number;
  /** First day of next month, when anything unused lapses. */
  lapsesOn: Date;
};

/**
 * Menstrual WFH for the month containing `today`. Computed straight from the
 * ledger rather than a cached balance row: only entries inside the current window
 * (a month until 2026, a quarter from 2027) count, which is what makes unused days
 * lapse at the window's end without a lapse job.
 */
export async function getMenstrualWfhBalance(
  employeeId: string,
  today: Date,
  db: Db = prisma
): Promise<MenstrualWfhBalance> {
  const { start, end } = menstrualWindow(today);
  const entries = await db.wfhLedgerEntry.groupBy({
    by: ["entryType"],
    where: { employeeId, kind: "menstrual", effectiveDate: { gte: start, lt: end } },
    _sum: { amount: true },
  });
  const total = (type: string) => Number(entries.find((e) => e.entryType === type)?._sum.amount ?? 0);

  const credited = total("credit");
  // A cancelled day comes back as an adjustment, so it nets off what was used.
  const used = total("debit") - total("adjustment");
  return { credited, used, available: credited - used, lapsesOn: end };
}

async function loadWfhForDecision(requestId: string, adminId: string) {
  const request = await prisma.wfhRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { id: true, assignedAdminId: true, status: true } } },
  });
  if (!request) return { request: null, error: { ok: false, status: 404, error: "Request not found" } as const };
  if (!canDecideFor(request.employee, adminId)) {
    return { request: null, error: { ok: false, status: 403, error: "Not authorized for this employee" } as const };
  }
  if (request.status !== "pending") return { request: null, error: NO_LONGER_PENDING };
  return { request, error: null };
}

export async function approveWfhRequest(requestId: string, adminId: string): Promise<LeaveDecisionResult> {
  const { request, error } = await loadWfhForDecision(requestId, adminId);
  if (!request) return error;
  if (request.employee.status !== "active") {
    return { ok: false, status: 400, error: "This person is no longer active. Reject the request instead." };
  }

  const year = request.wfhDate.getUTCFullYear();

  return withEmployeeLock(request.employeeId, async (tx) => {
    const balance = await getWfhBalance(request.employeeId, year, tx);
    if (balance.available + balance.pending < 1) {
      return { ok: false, status: 409, error: "No WFH days left in this balance. Reject the request instead." } as const;
    }

    const claimed = await tx.wfhRequest.updateMany({
      where: { id: requestId, status: "pending" },
      data: { status: "approved", approverId: adminId, decidedAt: new Date() },
    });
    if (claimed.count === 0) return NO_LONGER_PENDING;

    await tx.wfhLedgerEntry.create({
      data: {
        employeeId: request.employeeId,
        entryType: "debit",
        amount: 1,
        effectiveDate: new Date(),
        reason: `Approved WFH request ${requestId}`,
      },
    });
    await tx.wfhBalance.upsert({
      where: { employeeId_year: { employeeId: request.employeeId, year } },
      update: { used: { increment: 1 } },
      create: { employeeId: request.employeeId, year, used: 1 },
    });
    return { ok: true } as const;
  });
}

export async function rejectWfhRequest(requestId: string, adminId: string): Promise<LeaveDecisionResult> {
  const { request, error } = await loadWfhForDecision(requestId, adminId);
  if (!request) return error;

  const claimed = await prisma.wfhRequest.updateMany({
    where: { id: requestId, status: "pending" },
    data: { status: "rejected", approverId: adminId, decidedAt: new Date() },
  });
  return claimed.count === 1 ? { ok: true } : NO_LONGER_PENDING;
}

/**
 * The employee withdraws their own leave. A pending request is simply cancelled. An
 * approved one can be withdrawn until its first day, and its days go back to the balance.
 */
export async function withdrawLeaveRequest(
  requestId: string,
  employeeId: string,
  today: Date
): Promise<LeaveDecisionResult & { wasApproved?: boolean }> {
  const request = await prisma.leaveRequest.findUnique({ where: { id: requestId }, include: { days: true } });
  if (!request || request.employeeId !== employeeId) return { ok: false, status: 404, error: "Request not found" };

  return withEmployeeLock(employeeId, async (tx) => {
    // Conditional updates, so a withdrawal racing an approval can't strand the debit.
    const pending = await tx.leaveRequest.updateMany({
      where: { id: requestId, status: "pending" },
      data: { status: "cancelled", decidedAt: new Date() },
    });
    if (pending.count === 1) return { ok: true, wasApproved: false } as const;

    const firstDay = Math.min(...request.days.map((d) => d.leaveDate.getTime()));
    if (firstDay <= today.getTime()) {
      return { ok: false, status: 400, error: "Leave can only be withdrawn before its first day" } as const;
    }

    const approved = await tx.leaveRequest.updateMany({
      where: { id: requestId, status: "approved" },
      data: { status: "cancelled", decidedAt: new Date() },
    });
    if (approved.count === 0) {
      return { ok: false, status: 409, error: "Only pending or upcoming approved leave can be withdrawn" } as const;
    }

    // Undo exactly what approval did: an adjustment in the ledger, and "used" back down.
    const year = request.days[0].leaveDate.getUTCFullYear();
    const amount = request.days.reduce((sum, day) => sum + dayAmount(day.dayPart), 0);
    await tx.leaveLedgerEntry.create({
      data: {
        employeeId,
        leaveTypeId: request.leaveTypeId,
        entryType: "adjustment",
        amount,
        effectiveDate: new Date(),
        reason: `Withdrew approved leave request ${requestId}`,
        createdById: employeeId,
      },
    });
    await tx.leaveBalance.update({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: request.leaveTypeId, year } },
      data: { used: { decrement: amount } },
    });
    return { ok: true, wasApproved: true } as const;
  });
}
