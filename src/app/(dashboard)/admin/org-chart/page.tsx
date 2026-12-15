import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { OrgChart, type OrgPerson } from "@/components/OrgChart";

export default async function OrgChartPage() {
  const session = await requirePageRole(["admin", "hr"]);
  const [people, photos] = await Promise.all([
    prisma.employee.findMany({
      where: { status: "active" },
      select: { id: true, name: true, email: true, employeeCode: true, role: true, employmentType: true, assignedAdminId: true },
      orderBy: { name: "asc" },
    }),
    prisma.profileFile.findMany({ where: { kind: "photo", employee: { status: "active" } }, select: { id: true, employeeId: true } }),
  ]);
  const photoBy = new Map(photos.map((p) => [p.employeeId, p.id]));
  const viewerIsAdmin = session?.role === "admin";
  // HR can't open admins' profile files, so admins show the placeholder to HR.
  const orgPeople: OrgPerson[] = people.map((p) => ({
    ...p,
    photoId: viewerIsAdmin || p.role !== "admin" ? (photoBy.get(p.id) ?? null) : null,
  }));

  return (
    <>
      <PageHeader title="Org chart" description={`Who reports to whom across ${people.length} active people.`} />
      <OrgChart people={orgPeople} viewerIsAdmin={viewerIsAdmin} />
    </>
  );
}
