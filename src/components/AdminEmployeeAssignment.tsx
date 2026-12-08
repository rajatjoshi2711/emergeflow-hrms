"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";

export function AdminEmployeeAssignment({
  employees,
  admins,
}: {
  /** Everyone, admins included - gender applies to all of them. */
  employees: EmployeeModel[];
  admins: EmployeeModel[];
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

  if (employees.length === 0) {
    return <p className="ef-empty">No employees yet. Add someone above.</p>;
  }

  return (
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
            <td className="whitespace-nowrap">{formatDate(employee.joinDate, true)}</td>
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
          </tr>
        ))}
      </tbody>
    </table>
  );
}
