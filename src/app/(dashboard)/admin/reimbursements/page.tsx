import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/format";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AdminReimbursementDashboard } from "@/components/AdminReimbursementDashboard";

export default async function AdminReimbursementsPage() {
  await requirePageRole(["admin"]);
  const include = {
    employee: { select: { name: true, employeeCode: true } },
    decidedBy: { select: { name: true } },
    proof: { select: { fileName: true } },
  };
  const [live, past] = await Promise.all([
    prisma.reimbursementClaim.findMany({
      where: { status: "submitted" },
      include,
      orderBy: [{ estimatedSettlementDate: "asc" }, { submittedAt: "asc" }],
    }),
    prisma.reimbursementClaim.findMany({
      where: { status: { in: ["settled", "rejected"] } },
      include,
      orderBy: { decidedAt: "desc" },
      take: 200,
    }),
  ]);
  const liveTotal = live.reduce((sum, c) => sum + Number(c.amount), 0);

  return (
    <>
      <PageHeader
        title="Reimbursements"
        description={
          live.length === 0
            ? "No claims waiting to be settled."
            : `${live.length} claim${live.length === 1 ? "" : "s"} waiting, ${formatAmount(liveTotal)} in total.`
        }
      />
      <Panel title="All claims" flush>
        {/* Decimal amounts can't cross into a client component, so they go as strings. */}
        <AdminReimbursementDashboard
          live={live.map((c) => ({ ...c, amount: c.amount.toString() }))}
          past={past.map((c) => ({ ...c, amount: c.amount.toString() }))}
        />
      </Panel>
    </>
  );
}
