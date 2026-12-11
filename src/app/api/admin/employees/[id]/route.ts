import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Deletes a user. This is a soft delete: the account is marked exited, so they can no
 * longer sign in and disappear from every list, while their leave and WFH history is
 * kept for records. Their own pending requests are cancelled.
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
  if (!employee || employee.status !== "active") {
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
    prisma.leaveRequest.updateMany({ where: { employeeId: id, status: "pending" }, data: { status: "cancelled" } }),
    prisma.wfhRequest.updateMany({ where: { employeeId: id, status: "pending" }, data: { status: "cancelled" } }),
    prisma.employee.update({ where: { id }, data: { status: "exited" } }),
  ]);

  return NextResponse.json({ ok: true });
}
