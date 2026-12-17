import { currentYearInIndia } from "@/lib/today";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LEAVE_TYPE_ID, getLeaveBalance } from "@/lib/leave";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { LeaveRequestForm } from "@/components/LeaveRequestForm";
import { LeaveRequestList } from "@/components/LeaveRequestList";

export default async function LeavePage() {
  const session = await getSession();
  if (!session) return null;

  const year = currentYearInIndia();
  const [planned, unplanned, unpaid, carried, requests, fixedHolidays] = await Promise.all([
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.planned, year),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.unplanned, year),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.unpaid, year),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.carried_forward, year),
    prisma.leaveRequest.findMany({
      where: { employeeId: session.employeeId },
      include: { days: true, leaveType: true },
      orderBy: { requestedAt: "desc" },
    }),
    // This year and next, so a range picked in late December still gets warnings.
    prisma.holiday.findMany({
      where: { holidayType: "fixed", applicableYear: { in: [year, year + 1] } },
      select: { name: true, holidayDate: true },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Leave"
        description={`${planned.available} casual and ${unplanned.available} sick days available in ${year}${carried.creditedTotal > 0 ? `, plus ${carried.available} carried forward` : ""}. Leave without pay has no limit${unpaid.used > 0 ? `; ${unpaid.used} day${unpaid.used === 1 ? "" : "s"} taken this year` : ""}.`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
        <Panel title="New request">
          <LeaveRequestForm
            fixedHolidays={fixedHolidays.map((h) => ({ name: h.name, date: h.holidayDate.toISOString().slice(0, 10) }))}
            carriedForwardAvailable={carried.available}
          />
        </Panel>
        <Panel title="All requests" flush>
          <LeaveRequestList requests={requests} />
        </Panel>
      </div>
    </>
  );
}
