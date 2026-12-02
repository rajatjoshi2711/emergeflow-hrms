import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LEAVE_TYPE_ID, getLeaveBalance } from "@/lib/leave";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { LeaveRequestForm } from "@/components/LeaveRequestForm";
import { LeaveRequestList } from "@/components/LeaveRequestList";

export default async function LeavePage() {
  const session = await getSession();
  if (!session) return null;

  const year = new Date().getFullYear();
  const [planned, unplanned, requests] = await Promise.all([
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.planned, year),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.unplanned, year),
    prisma.leaveRequest.findMany({
      where: { employeeId: session.employeeId },
      include: { days: true, leaveType: true },
      orderBy: { requestedAt: "desc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Leave"
        description={`${planned.available} planned and ${unplanned.available} unplanned days available in ${year}.`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
        <Panel title="New request">
          <LeaveRequestForm />
        </Panel>
        <Panel title="All requests" flush>
          <LeaveRequestList requests={requests} />
        </Panel>
      </div>
    </>
  );
}
