import { todayInIndia } from "@/lib/today";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getMenstrualWfhBalance, getWfhBalance } from "@/lib/leave";
import { isPolicy2027, menstrualWindow } from "@/lib/leave-rules";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { BalanceCard } from "@/components/BalanceCard";
import { WfhRequestForm } from "@/components/WfhRequestForm";
import { WfhRequestList } from "@/components/WfhRequestList";

export default async function WfhPage() {
  const session = await getSession();
  if (!session) return null;

  const now = todayInIndia();
  const year = now.getUTCFullYear();
  const [employee, balance, requests] = await Promise.all([
    prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId } }),
    getWfhBalance(session.employeeId, year),
    prisma.wfhRequest.findMany({
      where: { employeeId: session.employeeId },
      orderBy: { requestedAt: "desc" },
    }),
  ]);

  const isFemale = employee.gender === "female";
  const menstrual = isFemale ? await getMenstrualWfhBalance(session.employeeId, now) : null;
  const month = menstrualWindow(now);
  const quarterly = isPolicy2027(now);
  // The last day the menstrual balance covers, for the date picker and the copy.
  const monthLastDay = new Date(month.end.getTime() - 24 * 60 * 60 * 1000);

  return (
    <>
      <PageHeader title="Work from home" description={`Balances for ${year}.`} />

      <div className={`mb-6 grid grid-cols-1 gap-4 ${menstrual ? "md:grid-cols-2" : "md:max-w-md"}`}>
        <BalanceCard label="Work from home" balance={balance} cadence={quarterly ? "2 credited each month. Unused days lapse at the end of each quarter." : "2 credited each month. Unused days carry over to 31 December."} />
        {menstrual && (
          <BalanceCard
            label="Menstrual WFH"
            balance={{ creditedTotal: menstrual.credited, used: menstrual.used, lapsed: 0, pending: 0, available: menstrual.available }}
            cadence={`2 credited each month, no approval needed. Unused days lapse after ${formatDate(monthLastDay)}.`}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
        <Panel title="New request">
          <WfhRequestForm
            quarterlyWfh={quarterly}
            menstrual={
              menstrual
                ? {
                    available: menstrual.available,
                    minDate: month.start.toISOString().slice(0, 10),
                    maxDate: monthLastDay.toISOString().slice(0, 10),
                    period: quarterly ? "quarter" : "month",
                  }
                : null
            }
          />
        </Panel>
        <Panel title="All requests" flush>
          <WfhRequestList requests={requests} />
        </Panel>
      </div>
    </>
  );
}
