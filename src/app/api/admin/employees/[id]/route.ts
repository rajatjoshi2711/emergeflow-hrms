import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Permanently deletes a user and everything that belongs to them: the account (email
 * included), leave and WFH requests, ledgers, balances and floating holiday picks.
 * Records of other people that merely point at them (an approver on a past request, the
 * author of a ledger adjustment) are kept, with that link cleared.
 */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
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
      (await prisma.wfhRequest.count({ where: { approverId: id, status: "pending" } }));
    if (pending > 0) {
      return NextResponse.json(
        { error: `${employee.name} has ${pending} pending ${pending === 1 ? "request" : "requests"} to decide. Clear them first.` },
        { status: 409 },
      );
    }
  }

  await prisma.$transaction([
    // Links from other people's records.
    prisma.employee.updateMany({ where: { assignedAdminId: id }, data: { assignedAdminId: null } }),
    prisma.leaveRequest.updateMany({ where: { approverId: id, employeeId: { not: id } }, data: { approverId: null } }),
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
    prisma.employee.delete({ where: { id } }),
  ]);

  return NextResponse.json({ ok: true });
}
