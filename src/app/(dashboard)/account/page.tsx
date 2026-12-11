import { getSession } from "@/lib/auth";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/roles";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) return null;

  return (
    <>
      <PageHeader title="Account" description={`${session.name} · ${session.employeeCode} · ${ROLE_LABEL[session.role]}`} />
      <div className="max-w-xl">
        {session.mustChangePassword && (
          <div
            className="ef-small mb-6 rounded-[var(--radius-card)] border p-4"
            style={{ background: "var(--warning-soft)", borderColor: "var(--warning)" }}
            role="status"
          >
            <strong>Set your own password to continue.</strong> You signed in with a one-time password from your
            admin. Enter it as your current password below, then choose a new one.
          </div>
        )}
        <Panel title="Change password">
          <ChangePasswordForm forced={session.mustChangePassword} homePath={ROLE_HOME[session.role]} />
        </Panel>
      </div>
    </>
  );
}
