import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { AssetDashboard, type AssetRow } from "@/components/AssetDashboard";

export default async function AssetsPage() {
  await requirePageRole(["admin", "hr"]);

  const [assets, employees] = await Promise.all([
    // Returned assets stay in the database but aren't shown.
    prisma.asset.findMany({
      where: { returnedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        type: true,
        company: true,
        assetCode: true,
        modelSpecs: true,
        issuedOn: true,
        vendorName: true,
        cost: true,
        costPlusGst: true,
        note: true,
        employee: { select: { id: true, name: true, employeeCode: true } },
      },
    }),
    prisma.employee.findMany({
      where: { status: "active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, employeeCode: true },
    }),
  ]);

  const rows: AssetRow[] = assets.map((a) => ({
    ...a,
    // Decimals and dates can't cross into a client component as-is.
    cost: a.cost?.toString() ?? null,
    issuedOn: a.issuedOn?.toISOString().slice(0, 10) ?? null,
  }));

  return (
    <>
      <PageHeader title="Assets" description="Laptops, monitors and mice issued to the team. Returned items are kept on record but hidden here." />
      <AssetDashboard assets={rows} employees={employees} />
    </>
  );
}
