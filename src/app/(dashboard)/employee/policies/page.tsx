import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { PageHeader } from "@/components/shell/PageHeader";
import { PolicyLibrary } from "@/components/PolicyLibrary";

export default async function PoliciesPage() {
  const session = await getSession();
  const docs = await prisma.policyDocument.findMany({
    orderBy: { title: "asc" },
    select: { id: true, title: true, fileName: true, mimeType: true, sizeBytes: true, uploadedByName: true, uploadedAt: true },
  });

  return (
    <>
      <PageHeader title="Policies" description="Company policies and documents for everyone at EmergeFlow." />
      <PolicyLibrary
        canManage={canManagePeople(session?.role)}
        docs={docs.map((d) => ({ ...d, uploadedAt: d.uploadedAt.toISOString() }))}
      />
    </>
  );
}
