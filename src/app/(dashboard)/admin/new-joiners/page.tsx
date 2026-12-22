import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { NewJoiners, type JoinerRow } from "@/components/NewJoiners";

export default async function NewJoinersPage() {
  await requirePageRole(["admin", "hr"]);
  const people = await prisma.employee.findMany({
    where: { isNewJoiner: true, status: "active" },
    orderBy: [{ joinDate: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      employeeCode: true,
      joinDate: true,
      onboardedAt: true,
      checklistCompletedAt: true,
      checklistItems: { select: { itemKey: true, completedAt: true } },
    },
  });

  const rows: JoinerRow[] = people.map((p) => ({
    id: p.id,
    name: p.name,
    employeeCode: p.employeeCode,
    joinDate: p.joinDate.toISOString(),
    onboarded: p.onboardedAt !== null,
    completedAt: p.checklistCompletedAt?.toISOString() ?? null,
    done: Object.fromEntries(p.checklistItems.map((i) => [i.itemKey, i.completedAt.toISOString()])),
  }));

  return (
    <>
      <PageHeader
        title="New joiners"
        description="First-day checklist progress for everyone added as a new employee. The portal stays locked for them until they finish."
      />
      <NewJoiners joiners={rows} />
    </>
  );
}
