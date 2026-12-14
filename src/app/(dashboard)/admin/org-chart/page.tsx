import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { OrgChart, type OrgPerson } from "@/components/OrgChart";

export default async function OrgChartPage() {
  const [people, photos] = await Promise.all([
    prisma.employee.findMany({
      where: { status: "active" },
      select: { id: true, name: true, email: true, employeeCode: true, role: true, employmentType: true, assignedAdminId: true },
      orderBy: { name: "asc" },
    }),
    prisma.profileFile.findMany({ where: { kind: "photo", employee: { status: "active" } }, select: { id: true, employeeId: true } }),
  ]);
  const photoBy = new Map(photos.map((p) => [p.employeeId, p.id]));
  const orgPeople: OrgPerson[] = people.map((p) => ({ ...p, photoId: photoBy.get(p.id) ?? null }));

  return (
    <>
      <PageHeader title="Org chart" description={`Who reports to whom across ${people.length} active people.`} />
      <OrgChart people={orgPeople} />
    </>
  );
}
