"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { DirectoryEmployee } from "@/lib/employees";
import { MONTH_NAMES, appraisalMonthFor } from "@/lib/appraisal-rules";

type Role = "admin" | "hr" | "employee";
type EmploymentType = "full_time" | "intern";

/** Side panel for editing a person's employee ID, role, type, approving admin, joining date and appraisal month. */
export function AdminEmployeeEditDrawer({
  employee,
  admins,
  currentUserId,
  viewerIsAdmin,
  onClose,
}: {
  employee: DirectoryEmployee;
  admins: DirectoryEmployee[];
  currentUserId: string;
  viewerIsAdmin: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [employeeCode, setEmployeeCode] = useState(employee.employeeCode);
  const [role, setRole] = useState<Role>(employee.role as Role);
  const [employmentType, setEmploymentType] = useState<EmploymentType>(employee.employmentType as EmploymentType);
  const [assignedAdminId, setAssignedAdminId] = useState(employee.assignedAdminId ?? "");
  const originalJoinIso = new Date(employee.joinDate).toISOString().slice(0, 10);
  const [joinDate, setJoinDate] = useState(originalJoinIso);
  // "auto" when the stored month is what the joining date gives, otherwise it was set by hand.
  const [appraisalMonth, setAppraisalMonth] = useState<string>(
    employee.appraisalMonth === null || employee.appraisalMonth === appraisalMonthFor(new Date(employee.joinDate))
      ? "auto"
      : String(employee.appraisalMonth)
  );
  const autoMonth = joinDate ? appraisalMonthFor(new Date(`${joinDate}T00:00:00.000Z`)) : null;
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function resetPassword() {
    if (
      !window.confirm(
        `Reset the password for ${employee.name}? Their current password stops working and they get a new one-time password, which they must change when they sign in.`
      )
    ) {
      return;
    }
    setError(null);
    setResetting(true);
    try {
      const response = await fetch(`/api/admin/employees/${employee.id}/reset-password`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Could not reset the password.");
        return;
      }
      setNewPassword(data.password);
      setCopied(false);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setResetting(false);
    }
  }

  const isSelf = employee.id === currentUserId;
  const approvers = admins.filter((a) => a.id !== employee.id);
  const needsApprover = role !== "admin";

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (needsApprover && !assignedAdminId) {
      setError("Choose an approving admin.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode,
          role,
          employmentType,
          assignedAdminId: needsApprover ? assignedAdminId : null,
          joinDate,
          ...(viewerIsAdmin ? { appraisalMonth: appraisalMonth === "auto" ? "auto" : Number(appraisalMonth) } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Could not save the changes.");
        return;
      }
      router.refresh();
      onClose();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="edit-employee-title">
      <div className="absolute inset-0" style={{ background: "rgba(15, 23, 42, 0.35)" }} onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative flex h-full w-full max-w-md flex-col bg-white"
        style={{ boxShadow: "var(--shadow-lg)" }}
      >
        <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--border)" }}>
          <div>
            <h2 id="edit-employee-title" className="ef-panel-title">
              Edit {employee.name}
            </h2>
            <p className="ef-caption">{employee.email}</p>
          </div>
          <button type="button" onClick={onClose} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <label className="ef-label">
            Employee ID
            <input
              className="ef-input"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              required
            />
          </label>

          <label className="ef-label">
            Role
            <select
              className="ef-input"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              disabled={isSelf}
            >
              <option value="employee">Employee</option>
              <option value="hr">HR</option>
              {viewerIsAdmin && <option value="admin">Admin</option>}
            </select>
            {isSelf && <span className="ef-caption">You can&apos;t change your own role.</span>}
          </label>

          <label className="ef-label">
            Type
            <select
              className="ef-input"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
            >
              <option value="full_time">Full time</option>
              <option value="intern">Intern</option>
            </select>
            {employmentType !== employee.employmentType && (
              <span className="ef-caption">
                Leave already credited stays as it is. Future monthly credits follow the new type.
              </span>
            )}
          </label>

          <label className="ef-label">
            Joining date
            <input type="date" className="ef-input" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} required />
            <span className="ef-caption">
              The actual date they joined the company, which may be before the HRMS existed.
              {joinDate !== originalJoinIso && " Leave already credited stays as it is."}
            </span>
          </label>

          {role !== "admin" && (
            <label className="ef-label">
              Appraisal month
              <select
                className="ef-input"
                value={appraisalMonth}
                onChange={(e) => setAppraisalMonth(e.target.value)}
                disabled={!viewerIsAdmin}
              >
                <option value="auto">From joining date{autoMonth ? ` (${MONTH_NAMES[autoMonth - 1]})` : ""}</option>
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={String(i + 1)}>
                    {name} (set by hand)
                  </option>
                ))}
              </select>
              <span className="ef-caption">
                {viewerIsAdmin
                  ? "Joined on the 1st to 15th: that month. Later: the next month. Pick a month to override it."
                  : "Follows the joining date. Only an admin can override it."}
              </span>
            </label>
          )}

          {needsApprover ? (
            <label className="ef-label">
              Approving admin
              <select
                className="ef-input"
                value={assignedAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Choose an admin
                </option>
                {approvers.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="ef-caption">Admins don&apos;t need an approving admin.</p>
          )}

          {viewerIsAdmin && !isSelf && (
            <div className="flex flex-col gap-2 border-t pt-4" style={{ borderColor: "var(--border)" }}>
              <p className="ef-label">Password</p>
              {newPassword ? (
                <div
                  className="rounded-[var(--radius-card)] border p-3"
                  style={{ background: "var(--success-soft)", borderColor: "var(--green-200)" }}
                  role="status"
                >
                  <p className="ef-caption mb-2">
                    New one-time password. It is shown only until you close this panel. Share it with {employee.name};
                    they will be asked to change it when they sign in.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code
                      className="rounded-[var(--radius-button)] border px-3 py-2 text-sm"
                      style={{ background: "#fff", borderColor: "var(--border)", fontFamily: "var(--font-mono-token)" }}
                    >
                      {newPassword}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(newPassword);
                        setCopied(true);
                      }}
                      className="ef-btn ef-btn-secondary ef-btn-sm"
                    >
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={resetPassword}
                  disabled={resetting}
                  className="ef-btn ef-btn-secondary self-start"
                >
                  {resetting ? "Resetting..." : "Reset password"}
                </button>
              )}
            </div>
          )}

          {error && (
            <p
              className="ef-small rounded-[var(--radius-card)] border p-3"
              style={{ background: "var(--danger-soft)", borderColor: "var(--danger)" }}
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t p-5" style={{ borderColor: "var(--border)" }}>
          <button type="button" onClick={onClose} className="ef-btn ef-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="ef-btn ef-btn-primary">
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
