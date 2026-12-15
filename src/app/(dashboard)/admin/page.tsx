import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { NAME_SELECT } from "@/lib/employees";
import { getLeaveBalance } from "@/lib/leave";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AdminApprovalQueue } from "@/components/AdminApprovalQueue";
import { AdminWfhApprovalQueue } from "@/components/AdminWfhApprovalQueue";
import { AdminFloatingApprovalQueue } from "@/components/AdminFloatingApprovalQueue";
import { AdminRecentDecisions } from "@/components/AdminRecentDecisions";

export default async function ApprovalsPage() {
  const session = await requirePageRole(["admin"]);

  // Requests from people this admin approves for, plus anyone with no approver at all
  // (usually other admins), whom any admin but themselves may decide. Mirrors canDecideFor.
  const assignedToMe = {
    status: "pending" as const,
    employee: {
      OR: [
        { assignedAdminId: session.employeeId },
        { assignedAdminId: null, id: { not: session.employeeId } },
      ],
    },
  };

  const [pending, pendingWfh, recentDecisions, reportCount, pendingFloating] = await Promise.all([
    prisma.leaveRequest.findMany({
      where: assignedToMe,
      include: { employee: { select: NAME_SELECT }, leaveType: true, days: true },
      orderBy: { requestedAt: "asc" },
    }),
    prisma.wfhRequest.findMany({
      where: assignedToMe,
      include: { employee: { select: NAME_SELECT } },
      orderBy: { requestedAt: "asc" },
    }),
    prisma.leaveRequest.findMany({
      where: { status: { in: ["approved", "rejected"] }, approverId: session.employeeId },
      include: { employee: { select: NAME_SELECT }, leaveType: true, days: true },
      orderBy: { decidedAt: "desc" },
      take: 10,
    }),
    prisma.employee.count({ where: { assignedAdminId: session.employeeId, status: "active" } }),
    prisma.floatingHolidaySelection.findMany({
      where: assignedToMe,
      include: { employee: { select: NAME_SELECT }, holiday: true },
      orderBy: { requestedAt: "asc" },
    }),
  ]);

  const pendingWithBalance = await Promise.all(
    pending.map(async (request) => {
      const year = request.days[0].leaveDate.getUTCFullYear();
      if (request.leaveType.code === "unpaid") return { ...request, availableBalance: null };
      const balance = await getLeaveBalance(request.employeeId, request.leaveTypeId, year);
      return { ...request, availableBalance: balance.available };
    })
  );

  const waiting = pending.length + pendingWfh.length + pendingFloating.length;

  return (
    <>
      <PageHeader
        title="Approvals"
        description={
          waiting === 0
            ? `Nothing waiting. You approve for ${reportCount} ${reportCount === 1 ? "person" : "people"}.`
            : `${waiting} request${waiting === 1 ? "" : "s"} waiting on you, from the ${reportCount} ${reportCount === 1 ? "person" : "people"} you approve for.`
        }
      />
      <div className="flex flex-col gap-6">
        <Panel title={`Leave requests (${pending.length})`} flush>
          <AdminApprovalQueue pendingRequests={pendingWithBalance} />
        </Panel>
        <Panel title={`Work-from-home requests (${pendingWfh.length})`} flush>
          <AdminWfhApprovalQueue pendingRequests={pendingWfh} />
        </Panel>
        <Panel title={`Floating holiday requests (${pendingFloating.length})`} flush>
          <AdminFloatingApprovalQueue pendingRequests={pendingFloating} />
        </Panel>
        <Panel title="Your recent decisions" flush>
          <AdminRecentDecisions decisions={recentDecisions} />
        </Panel>
      </div>
    </>
  );
}
