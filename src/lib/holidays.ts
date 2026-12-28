import { todayInIndia } from "@/lib/today";
import { prisma, withEmployeeLock, type Db } from "@/lib/db";
import { canDecideFor } from "@/lib/leave";
import { formatDate } from "@/lib/format";
import { FLOATING_MIN_NOTICE_DAYS, floatingHolidayAllowance, floatingLateRequestUntil, hasFloatingNotice } from "@/lib/leave-rules";

export async function getHolidaysForYear(year: number) {
  return prisma.holiday.findMany({
    where: { applicableYear: year },
    orderBy: { holidayDate: "asc" },
  });
}

export async function getHolidayPolicy(year: number) {
  return prisma.holidayPolicy.findUnique({ where: { applicableYear: year } });
}

export async function getFloatingSelections(employeeId: string, year: number) {
  return prisma.floatingHolidaySelection.findMany({
    where: { employeeId, year },
    include: { holiday: true },
  });
}

export type FloatingSelectionResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

function startOfTodayUtc(): Date {
  return todayInIndia();
}

/** This person's floating holidays for the year: the cap, one for interns, pro-rated for mid-year joiners. */
export async function floatingAllowanceFor(employeeId: string, year: number, db: Db = prisma): Promise<number> {
  const [policy, employee] = await Promise.all([
    db.holidayPolicy.findUnique({ where: { applicableYear: year } }),
    db.employee.findUnique({ where: { id: employeeId }, select: { employmentType: true, joinDate: true } }),
  ]);
  if (!employee) return 0;
  return floatingHolidayAllowance(policy?.maxFloatingHolidaysPerEmp ?? 0, employee, year);
}

/**
 * Requests a floating holiday. It needs a week's notice (bar one-off exceptions) and goes to the person's
 * approving admin, like leave. Someone with no approver (an admin) is approved at once.
 */
export async function selectFloatingHoliday(
  employeeId: string,
  holidayId: string,
  currentYear: number
): Promise<FloatingSelectionResult> {
  // Under the per-employee lock, so two picks at once can't both fit under the cap.
  return withEmployeeLock(employeeId, (tx) => selectFloatingHolidayLocked(employeeId, holidayId, currentYear, tx));
}

async function selectFloatingHolidayLocked(
  employeeId: string,
  holidayId: string,
  currentYear: number,
  prisma: Db
): Promise<FloatingSelectionResult> {
  const holiday = await prisma.holiday.findUnique({ where: { id: holidayId } });
  // This year's or next year's: early-January days need their week's notice in December.
  if (
    !holiday ||
    holiday.holidayType !== "floating" ||
    (holiday.applicableYear !== currentYear && holiday.applicableYear !== currentYear + 1)
  ) {
    return { ok: false, status: 404, error: "Floating holiday not found" };
  }
  const year = holiday.applicableYear;

  if (!hasFloatingNotice(holiday.holidayDate, startOfTodayUtc())) {
    const lateUntil = floatingLateRequestUntil(holiday.holidayDate);
    return {
      ok: false,
      status: 400,
      error: lateUntil
        ? `Requests for this floating holiday closed on ${formatDate(lateUntil)}`
        : `Floating holidays must be requested at least ${FLOATING_MIN_NOTICE_DAYS} days before the day`,
    };
  }

  const existing = await prisma.floatingHolidaySelection.findUnique({
    where: { employeeId_holidayId: { employeeId, holidayId } },
  });
  if (existing && (existing.status === "pending" || existing.status === "approved")) {
    return { ok: false, status: 400, error: "Already requested" };
  }

  // The day can't already be covered by a pending or approved leave request.
  const leaveOnDay = await prisma.leaveRequestDay.count({
    where: {
      leaveDate: holiday.holidayDate,
      leaveRequest: { employeeId, status: { in: ["pending", "approved"] } },
    },
  });
  if (leaveOnDay > 0) {
    return {
      ok: false,
      status: 409,
      error: "You already have leave applied on that day. Cancel the leave first if you want the floating holiday instead.",
    };
  }

  const cap = await floatingAllowanceFor(employeeId, year, prisma);
  const currentCount = await prisma.floatingHolidaySelection.count({
    where: { employeeId, year, status: { in: ["pending", "approved"] } },
  });
  if (currentCount >= cap) {
    return { ok: false, status: 400, error: `You can request at most ${cap} floating holiday(s) this year` };
  }

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { assignedAdminId: true } });
  const autoApprove = !employee?.assignedAdminId;
  const data = {
    status: autoApprove ? ("approved" as const) : ("pending" as const),
    approverId: null,
    requestedAt: new Date(),
    decidedAt: autoApprove ? new Date() : null,
  };

  // A rejected or cancelled pick keeps its row, so asking again reuses it.
  await prisma.floatingHolidaySelection.upsert({
    where: { employeeId_holidayId: { employeeId, holidayId } },
    update: data,
    create: { employeeId, holidayId, year, ...data },
  });
  return { ok: true };
}

/** Withdraws a pending or approved floating holiday. Only possible before the holiday date. */
export async function removeFloatingSelection(employeeId: string, holidayId: string): Promise<FloatingSelectionResult> {
  const existing = await prisma.floatingHolidaySelection.findUnique({
    where: { employeeId_holidayId: { employeeId, holidayId } },
    include: { holiday: true },
  });
  if (!existing || (existing.status !== "pending" && existing.status !== "approved")) {
    return { ok: false, status: 404, error: "Request not found" };
  }
  if (existing.holiday.holidayDate.getTime() <= startOfTodayUtc().getTime()) {
    return { ok: false, status: 400, error: "A floating holiday can only be withdrawn before its date" };
  }

  await prisma.floatingHolidaySelection.update({
    where: { employeeId_holidayId: { employeeId, holidayId } },
    data: { status: "cancelled" },
  });
  return { ok: true };
}

/** Approves or rejects a pending floating holiday request from someone the admin approves for. */
export async function decideFloatingHoliday(
  employeeId: string,
  holidayId: string,
  adminId: string,
  decision: "approved" | "rejected"
): Promise<FloatingSelectionResult> {
  const request = await prisma.floatingHolidaySelection.findUnique({
    where: { employeeId_holidayId: { employeeId, holidayId } },
    include: { employee: true },
  });
  if (!request) return { ok: false, status: 404, error: "Request not found" };
  if (!canDecideFor(request.employee, adminId)) {
    return { ok: false, status: 403, error: "Not authorized for this employee" };
  }
  if (request.status !== "pending") {
    return { ok: false, status: 409, error: "Request is no longer pending" };
  }

  return withEmployeeLock(employeeId, async (tx) => {
    if (decision === "approved") {
      // The cap counts pending picks too, but re-check in case the policy was lowered.
      const cap = await floatingAllowanceFor(employeeId, request.year, tx);
      const approved = await tx.floatingHolidaySelection.count({
        where: { employeeId, year: request.year, status: "approved" },
      });
      if (approved >= cap) {
        return { ok: false, status: 409, error: "They have already used every floating holiday allowed this year" } as const;
      }
    }
    const claimed = await tx.floatingHolidaySelection.updateMany({
      where: { employeeId, holidayId, status: "pending" },
      data: { status: decision, approverId: adminId, decidedAt: new Date() },
    });
    return claimed.count === 1
      ? ({ ok: true } as const)
      : ({ ok: false, status: 409, error: "Request is no longer pending" } as const);
  });
}
