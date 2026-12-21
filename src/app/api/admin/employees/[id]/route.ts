import { appraisalMonthFor } from "@/lib/appraisal-rules";
import { parseCalendarDate } from "@/lib/leave-rules";
import { todayInIndia } from "@/lib/today";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { prisma } from "@/lib/db";

/**
 * Permanently deletes a user and everything that belongs to them: the account (email
 * included), leave and WFH requests, ledgers, balances, floating holiday picks and
 * reimbursement claims with their proofs.
 * Records of other people that merely point at them (an approver on a past request, the
 * author of a ledger adjustment) are kept, with that link cleared.
 */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === session.employeeId) {
    return NextResponse.json({ error: "You can't delete your own account" }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }
  if (session.role !== "admin" && employee.role === "admin") {
    return NextResponse.json({ error: "Only an admin can delete an admin account" }, { status: 403 });
  }

  if (employee.role === "admin") {
    const reports = await prisma.employee.count({ where: { assignedAdminId: id, status: "active" } });
    if (reports > 0) {
      return NextResponse.json(
        { error: `${employee.name} is the approver for ${reports} ${reports === 1 ? "person" : "people"}. Reassign them first.` },
        { status: 409 },
      );
    }
    const pending =
      (await prisma.leaveRequest.count({ where: { approverId: id, status: "pending" } })) +
      (await prisma.wfhRequest.count({ where: { approverId: id, status: "pending" } })) +
      (await prisma.floatingHolidaySelection.count({ where: { status: "pending", employee: { assignedAdminId: id } } }));
    if (pending > 0) {
      return NextResponse.json(
        { error: `${employee.name} has ${pending} pending ${pending === 1 ? "request" : "requests"} to decide. Clear them first.` },
        { status: 409 },
      );
    }
  }

  const assetsOut = await prisma.asset.count({ where: { employeeId: id, returnedAt: null } });
  if (assetsOut > 0) {
    return NextResponse.json(
      { error: `${employee.name} still has ${assetsOut} ${assetsOut === 1 ? "asset" : "assets"} issued. Mark them returned on Assets first.` },
      { status: 409 },
    );
  }

  await prisma.$transaction([
    // Links from other people's records.
    prisma.employee.updateMany({ where: { assignedAdminId: id }, data: { assignedAdminId: null } }),
    prisma.leaveRequest.updateMany({ where: { approverId: id, employeeId: { not: id } }, data: { approverId: null } }),
    prisma.floatingHolidaySelection.updateMany({ where: { approverId: id, employeeId: { not: id } }, data: { approverId: null } }),
    prisma.wfhRequest.updateMany({ where: { approverId: id, employeeId: { not: id } }, data: { approverId: null } }),
    prisma.leaveLedgerEntry.updateMany({ where: { createdById: id, employeeId: { not: id } }, data: { createdById: null } }),
    // Their own records, children before parents.
    prisma.leaveRequestDay.deleteMany({ where: { leaveRequest: { employeeId: id } } }),
    prisma.leaveRequest.deleteMany({ where: { employeeId: id } }),
    prisma.wfhRequest.deleteMany({ where: { employeeId: id } }),
    prisma.leaveLedgerEntry.deleteMany({ where: { employeeId: id } }),
    prisma.wfhLedgerEntry.deleteMany({ where: { employeeId: id } }),
    prisma.leaveBalance.deleteMany({ where: { employeeId: id } }),
    prisma.wfhBalance.deleteMany({ where: { employeeId: id } }),
    prisma.floatingHolidaySelection.deleteMany({ where: { employeeId: id } }),
    prisma.asset.deleteMany({ where: { employeeId: id } }),
    prisma.reimbursementClaim.updateMany({ where: { decidedById: id, employeeId: { not: id } }, data: { decidedById: null } }),
    prisma.reimbursementClaim.deleteMany({ where: { employeeId: id } }),
    prisma.employee.delete({ where: { id } }),
  ]);

  return NextResponse.json({ ok: true });
}

const editSchema = z.object({
  employeeCode: z.string().trim().min(1),
  role: z.enum(["admin", "hr", "employee"]),
  employmentType: z.enum(["full_time", "intern"]),
  assignedAdminId: z.string().nullable().optional(),
  // YYYY-MM-DD. The real joining date, which may be long before the HRMS existed.
  joinDate: z.string().optional(),
  // Admins only: "auto" follows the joining date, 1-12 sets the month by hand.
  appraisalMonth: z.union([z.literal("auto"), z.number().int().min(1).max(12)]).optional(),
});

/** Edits a person's employee ID, role, employment type, approving admin, joining date and appraisal month. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the form and try again" }, { status: 400 });
  }
  const { employeeCode, role, employmentType } = parsed.data;

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee || employee.status !== "active") {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }
  if (session.role !== "admin" && (employee.role === "admin" || role === "admin")) {
    return NextResponse.json({ error: "Only an admin can edit admin accounts or make someone an admin" }, { status: 403 });
  }

  if (id === session.employeeId && role !== employee.role) {
    return NextResponse.json({ error: "You can't change your own role" }, { status: 400 });
  }

  if (employeeCode !== employee.employeeCode) {
    const taken = await prisma.employee.findUnique({ where: { employeeCode } });
    if (taken) {
      return NextResponse.json({ error: `Employee ID ${employeeCode} is already in use` }, { status: 409 });
    }
  }

  // An admin who stops being one must not leave anyone without an approver.
  if (employee.role === "admin" && role !== "admin") {
    const reports = await prisma.employee.count({ where: { assignedAdminId: id, status: "active" } });
    if (reports > 0) {
      return NextResponse.json(
        { error: `${employee.name} is the approver for ${reports} ${reports === 1 ? "person" : "people"}. Reassign them first.` },
        { status: 409 },
      );
    }
    const pending =
      (await prisma.leaveRequest.count({ where: { approverId: id, status: "pending" } })) +
      (await prisma.wfhRequest.count({ where: { approverId: id, status: "pending" } })) +
      (await prisma.floatingHolidaySelection.count({ where: { status: "pending", employee: { assignedAdminId: id } } }));
    if (pending > 0) {
      return NextResponse.json(
        { error: `${employee.name} has ${pending} pending ${pending === 1 ? "request" : "requests"} to decide. Clear them first.` },
        { status: 409 },
      );
    }
  }

  let assignedAdminId: string | null = null;
  if (role !== "admin") {
    if (!parsed.data.assignedAdminId) {
      return NextResponse.json({ error: "Choose an approving admin" }, { status: 400 });
    }
    const approver = await prisma.employee.findUnique({ where: { id: parsed.data.assignedAdminId } });
    if (!approver || approver.role !== "admin" || approver.status !== "active" || approver.id === id) {
      return NextResponse.json({ error: "The approver must be another active admin" }, { status: 400 });
    }
    assignedAdminId = approver.id;
  }
  // Nobody picks their own approver.
  if (id === session.employeeId && assignedAdminId !== employee.assignedAdminId) {
    return NextResponse.json({ error: "You can't change your own approving admin" }, { status: 400 });
  }

  let joinDate = employee.joinDate;
  if (parsed.data.joinDate !== undefined) {
    const parsedDate = parseCalendarDate(parsed.data.joinDate);
    if (!parsedDate || parsedDate.getTime() > todayInIndia().getTime() + 366 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "Enter a valid joining date" }, { status: 400 });
    }
    joinDate = parsedDate;
  }

  // The appraisal month follows the joining date unless an admin set it by hand. A month
  // that differs from the old joining date's rule was set by hand, so it is kept.
  let appraisalMonth = employee.appraisalMonth;
  const wasAutomatic = employee.appraisalMonth === null || employee.appraisalMonth === appraisalMonthFor(employee.joinDate);
  if (parsed.data.appraisalMonth !== undefined && session.role === "admin") {
    appraisalMonth = parsed.data.appraisalMonth === "auto" ? appraisalMonthFor(joinDate) : parsed.data.appraisalMonth;
  } else if (wasAutomatic) {
    appraisalMonth = appraisalMonthFor(joinDate);
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: { employeeCode, role, employmentType, assignedAdminId, joinDate, appraisalMonth },
  });

  return NextResponse.json({
    employee: {
      id: updated.id,
      employeeCode: updated.employeeCode,
      role: updated.role,
      employmentType: updated.employmentType,
      assignedAdminId: updated.assignedAdminId,
      joinDate: updated.joinDate,
      appraisalMonth: updated.appraisalMonth,
    },
  });
}
