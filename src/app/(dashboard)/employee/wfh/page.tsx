import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getWfhBalance } from "@/lib/leave";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { WfhRequestForm } from "@/components/WfhRequestForm";
import { WfhRequestList } from "@/components/WfhRequestList";

export default async function WfhPage() {
  const session = await getSession();
  if (!session) return null;

  const year = new Date().getFullYear();
  const [balance, requests] = await Promise.all([
    getWfhBalance(session.employeeId, year),
    prisma.wfhRequest.findMany({
      where: { employeeId: session.employeeId },
      orderBy: { requestedAt: "desc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Work from home"
        description={`${balance.available} days available in ${year}. Two are credited each month.`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
        <Panel title="New request">
          <WfhRequestForm />
        </Panel>
        <Panel title="All requests" flush>
          <WfhRequestList requests={requests} />
        </Panel>
      </div>
    </>
  );
}
