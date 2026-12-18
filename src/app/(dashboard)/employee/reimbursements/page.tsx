import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/format";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { ReimbursementForm } from "@/components/ReimbursementForm";
import { ReimbursementList } from "@/components/ReimbursementList";

export default async function ReimbursementsPage() {
  const session = await getSession();
  if (!session) return null;

  const claims = await prisma.reimbursementClaim.findMany({
    where: { employeeId: session.employeeId },
    include: { proof: { select: { fileName: true } } },
    orderBy: { submittedAt: "desc" },
  });
  const pendingTotal = claims
    .filter((c) => c.status === "submitted")
    .reduce((sum, c) => sum + Number(c.amount), 0);

  return (
    <>
      <PageHeader
        title="Reimbursements"
        description={
          pendingTotal > 0
            ? `${formatAmount(pendingTotal)} awaiting settlement.`
            : "Claim back money you spent on work."
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
        <Panel title="New claim">
          <ReimbursementForm />
        </Panel>
        <Panel title="Your claims" flush>
          <ReimbursementList claims={claims.map((c) => ({ ...c, amount: c.amount.toString() }))} />
        </Panel>
      </div>
    </>
  );
}
