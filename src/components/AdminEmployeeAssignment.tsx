"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import type { DirectoryEmployee } from "@/lib/employees";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";
import { AdminEmployeeEditDrawer } from "@/components/AdminEmployeeEditDrawer";

export function AdminEmployeeAssignment({
  employees,
  admins,
  currentUserId,
  viewerIsAdmin,
}: {
  /** Everyone, admins included - gender applies to all of them. */
  employees: DirectoryEmployee[];
  admins: DirectoryEmployee[];
  currentUserId: string;
  /** HR can manage people too, but not admin accounts. */
  viewerIsAdmin: boolean;
}) {
  const router = useRouter();
  const [savingId, setSavingId] = useState<string | null>(null);

  async function save(employeeId: string, path: "assign" | "gender", body: Record<string, string>) {
    setSavingId(employeeId);
    try {
      await fetch(`/api/admin/employees/${employeeId}/${path}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.refresh();
    } finally {
      setSavingId(null);
    }
  }

  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DirectoryEmployee | null>(null);

  async function remove(employee: DirectoryEmployee) {
    const ok = window.confirm(
      `Delete ${employee.name} (${employee.employeeCode})?\n\nThis permanently deletes their account, email, and all leave and WFH records. It cannot be undone.`,
    );
    if (!ok) return;
    setError(null);
    setSavingId(employee.id);
    try {
      const response = await fetch(`/api/admin/employees/${employee.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "Could not delete this person.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSavingId(null);
    }
  }

  if (employees.length === 0) {
    return <p className="ef-empty">No employees yet. Add someone above.</p>;
  }

  return (
    <>
    {error && (
      <p className="ef-small m-4 rounded-[var(--radius-card)] border p-3" style={{ background: "var(--danger-soft)", borderColor: "var(--danger)" }} role="alert">
        {error}
      </p>
    )}
    {editing && (
      <AdminEmployeeEditDrawer
        key={editing.id}
        employee={editing}
        admins={admins}
        currentUserId={currentUserId}
        viewerIsAdmin={viewerIsAdmin}
        onClose={() => setEditing(null)}
      />
    )}
    <table className="ef-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>ID</th>
          <th>Email</th>
          <th>Role</th>
          <th>Type</th>
          <th>Gender</th>
          <th>Joined</th>
          <th>Approver</th>
          <th>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {employees.map((employee) => (
          <tr key={employee.id}>
            <td className="font-medium">{employee.name}</td>
            <td style={{ fontFamily: "var(--font-mono-token)", fontSize: 13 }}>{employee.employeeCode}</td>
            <td>{employee.email}</td>
            <td>{ROLE_LABEL[employee.role]}</td>
            <td>{employee.employmentType === "intern" ? "Intern" : "Full time"}</td>
            <td>
              <select
                value={employee.gender ?? ""}
                onChange={(e) => save(employee.id, "gender", { gender: e.target.value })}
                disabled={savingId === employee.id}
                className="ef-input"
                style={employee.gender ? undefined : { borderColor: "var(--warning)" }}
                aria-label={`Gender for ${employee.name}`}
              >
                <option value="" disabled>
                  Not set
                </option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </td>
            <td className="whitespace-nowrap">{formatDate(employee.joinDate)}</td>
            <td>
              {employee.role === "admin" ? (
                <span className="ef-caption">Not needed</span>
              ) : (
                <select
                  value={employee.assignedAdminId ?? ""}
                  onChange={(e) => save(employee.id, "assign", { assignedAdminId: e.target.value })}
                  disabled={savingId === employee.id}
                  className="ef-input"
                  aria-label={`Approver for ${employee.name}`}
                >
                  <option value="" disabled>
                    Unassigned
                  </option>
                  {admins.map((admin) => (
                    <option key={admin.id} value={admin.id}>
                      {admin.name}
                    </option>
                  ))}
                </select>
              )}
            </td>
            <td className="whitespace-nowrap text-right">
              {employee.id !== currentUserId && (viewerIsAdmin || employee.role !== "admin") && (
                <Link href={`/admin/people/${employee.id}`} className="ef-btn ef-btn-text ef-btn-sm" aria-label={`View ${employee.name}'s profile`}>
                  Profile
                </Link>
              )}
              {(viewerIsAdmin || employee.role !== "admin") && (
              <button
                onClick={() => setEditing(employee)}
                className="ef-btn ef-btn-text ef-btn-sm"
                aria-label={`Edit ${employee.name}`}
              >
                Edit
              </button>
              )}
              {employee.id !== currentUserId && (viewerIsAdmin || employee.role !== "admin") && (
                <button
                  onClick={() => remove(employee)}
                  disabled={savingId === employee.id}
                  className="ef-btn ef-btn-text ef-btn-sm"
                  style={{ color: "var(--danger)" }}
                  aria-label={`Delete ${employee.name}`}
                >
                  Delete
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}
