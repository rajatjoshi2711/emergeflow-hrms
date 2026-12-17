import { isPolicy2027 } from "@/lib/leave-rules";
import { currentYearInIndia, todayInIndia } from "@/lib/today";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LEAVE_TYPE_ID, getLeaveBalance, getMenstrualWfhBalance, getWfhBalance } from "@/lib/leave";
import { getHolidaysForYear } from "@/lib/holidays";
import { LEAVE_ACCRUAL } from "@/lib/accrual";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { BalanceCard } from "@/components/BalanceCard";
import { LeaveRequestList } from "@/components/LeaveRequestList";

export default async function EmployeeOverview() {
  const session = await getSession();
  if (!session) return null;

  const year = currentYearInIndia();
  const today = new Date(new Date().toISOString().slice(0, 10));

  const [employee, plannedBalance, unplannedBalance, wfhBalance, recentRequests, holidays] = await Promise.all([
    prisma.employee.findUniqueOrThrow({
      where: { id: session.employeeId },
      include: { assignedAdmin: true },
    }),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.planned, year),
    getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.unplanned, year),
    getWfhBalance(session.employeeId, year),
    prisma.leaveRequest.findMany({
      where: { employeeId: session.employeeId },
      include: { days: true, leaveType: true },
      orderBy: { requestedAt: "desc" },
      take: 5,
    }),
    getHolidaysForYear(year),
  ]);

  const carriedBalance = await getLeaveBalance(session.employeeId, LEAVE_TYPE_ID.carried_forward, year);
  const menstrual = employee.gender === "female" ? await getMenstrualWfhBalance(session.employeeId, todayInIndia()) : null;
  const accrual = LEAVE_ACCRUAL[employee.employmentType];
  const leaveCadence =
    accrual.cadence === "quarterly"
      ? `${accrual.amountPerType} credited each quarter`
      : `${accrual.amountPerType} credited each month`;
  const upcoming = holidays.filter((h) => h.holidayType === "fixed" && h.holidayDate >= today).slice(0, 4);

  return (
    <>
      <PageHeader
        title={`Good to see you, ${employee.name.split(" ")[0]}`}
        description={isPolicy2027(todayInIndia()) ? `Balances for ${year}. Half of unused Casual and Sick leave carries into next year.` : `Balances for ${year}. Anything unused lapses on 31 December.`}
        actions={
          <div className="flex gap-2">
            <Link href="/employee/wfh" className="ef-btn ef-btn-secondary">
              Request WFH
            </Link>
            <Link href="/employee/leave" className="ef-btn ef-btn-primary">
              Request leave
            </Link>
          </div>
        }
      />

      <div className={`grid grid-cols-1 gap-4 ${menstrual ? "md:grid-cols-2 2xl:grid-cols-4" : "md:grid-cols-3"}`}>
        <BalanceCard label="Casual leave" balance={plannedBalance} cadence={leaveCadence} />
        <BalanceCard label="Sick leave" balance={unplannedBalance} cadence={leaveCadence} />
        {carriedBalance.creditedTotal > 0 && (
          <BalanceCard label="Carried forward" balance={carriedBalance} cadence={`From ${year - 1}, lapses on 31 December`} />
        )}
        <BalanceCard label="Work from home" balance={wfhBalance} cadence={isPolicy2027(todayInIndia()) ? "2 credited each month, unused days lapse at quarter end" : "2 credited each month"} />
        {menstrual && (
          <BalanceCard
            label="Menstrual WFH"
            balance={{ creditedTotal: menstrual.credited, used: menstrual.used, lapsed: 0, pending: 0, available: menstrual.available }}
            cadence={isPolicy2027(todayInIndia()) ? "2 each month, unused days lapse at quarter end" : "2 each month, unused days lapse at month end"}
          />
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
        <Panel
          title="Recent leave requests"
          actions={
            <Link href="/employee/leave" className="ef-btn ef-btn-text ef-btn-sm">
              View all
            </Link>
          }
          flush
        >
          <LeaveRequestList requests={recentRequests} />
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="Your details">
            <dl className="ef-small grid grid-cols-[110px_1fr] gap-y-2">
              <dt style={{ color: "var(--text-secondary)" }}>Employee ID</dt>
              <dd style={{ fontFamily: "var(--font-mono-token)" }}>{employee.employeeCode}</dd>
              <dt style={{ color: "var(--text-secondary)" }}>Type</dt>
              <dd>{employee.employmentType === "intern" ? "Intern" : "Full time"}</dd>
              <dt style={{ color: "var(--text-secondary)" }}>Joined</dt>
              <dd>{formatDate(employee.joinDate)}</dd>
              <dt style={{ color: "var(--text-secondary)" }}>Approver</dt>
              <dd>{employee.assignedAdmin?.name ?? (employee.role === "admin" ? "Not needed" : "Unassigned")}</dd>
            </dl>
          </Panel>

          <Panel
            title="Upcoming holidays"
            actions={
              <Link href="/employee/holidays" className="ef-btn ef-btn-text ef-btn-sm">
                Calendar
              </Link>
            }
          >
            {upcoming.length === 0 ? (
              <p className="ef-small" style={{ color: "var(--text-secondary)" }}>
                No more fixed holidays this year.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {upcoming.map((holiday) => (
                  <li key={holiday.id} className="ef-small flex justify-between gap-3">
                    <span className="font-medium">{holiday.name}</span>
                    <span style={{ color: "var(--text-secondary)" }}>{formatDate(holiday.holidayDate)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
