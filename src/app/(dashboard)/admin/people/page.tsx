import { prisma } from "@/lib/db";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AdminEmployeeCreate } from "@/components/AdminEmployeeCreate";
import { AdminEmployeeAssignment } from "@/components/AdminEmployeeAssignment";

export default async function PeoplePage() {
  const [employees, admins] = await Promise.all([
    prisma.employee.findMany({ where: { role: { not: "admin" }, status: "active" }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({ where: { role: "admin", status: "active" }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="People"
        description={`${employees.length + admins.length} active accounts: ${admins.length} admin${admins.length === 1 ? "" : "s"}, ${employees.length} other${employees.length === 1 ? "" : "s"}.`}
      />
      <div className="flex flex-col gap-6">
        <Panel title="Add someone">
          <AdminEmployeeCreate admins={admins} />
        </Panel>
        <Panel title="Directory" flush>
          <AdminEmployeeAssignment employees={employees} admins={admins} />
        </Panel>
      </div>
    </>
  );
}
