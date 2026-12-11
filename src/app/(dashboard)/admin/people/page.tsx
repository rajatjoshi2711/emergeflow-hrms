import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AdminEmployeeCreate } from "@/components/AdminEmployeeCreate";
import { AdminEmployeeAssignment } from "@/components/AdminEmployeeAssignment";

export default async function PeoplePage() {
  const session = await getSession();
  const people = await prisma.employee.findMany({ where: { status: "active" }, orderBy: { name: "asc" } });
  const admins = people.filter((p) => p.role === "admin");
  const genderMissing = people.filter((p) => !p.gender).length;

  return (
    <>
      <PageHeader
        title="People"
        description={`${people.length} active accounts, ${admins.length} of them admin${admins.length === 1 ? "" : "s"}.`}
      />
      {genderMissing > 0 && (
        <div
          className="ef-small mb-6 rounded-[var(--radius-card)] border p-4"
          style={{ background: "var(--warning-soft)", borderColor: "var(--warning)" }}
          role="status"
        >
          <strong>
            {genderMissing} {genderMissing === 1 ? "person has" : "people have"} no gender recorded.
          </strong>{" "}
          They were onboarded before it was collected. Set it in the Directory below. Anyone recorded as female
          gets this month&apos;s menstrual WFH days straight away.
        </div>
      )}
      <div className="flex flex-col gap-6">
        <Panel title="Add someone">
          <AdminEmployeeCreate admins={admins} canCreateAdmin={session?.role === "admin"} />
        </Panel>
        <Panel title="Directory" flush>
          <AdminEmployeeAssignment employees={people} admins={admins} currentUserId={session?.employeeId ?? ""}
            viewerIsAdmin={session?.role === "admin"}
          />
        </Panel>
      </div>
    </>
  );
}
