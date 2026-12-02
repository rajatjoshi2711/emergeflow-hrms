import { getSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) return null;

  return (
    <>
      <PageHeader title="Account" description={`${session.name} · ${session.employeeCode} · ${ROLE_LABEL[session.role]}`} />
      <div className="max-w-xl">
        <Panel title="Change password">
          <ChangePasswordForm />
        </Panel>
      </div>
    </>
  );
}
