"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DirectoryEmployee } from "@/lib/employees";

type Created = { name: string; email: string; employeeCode: string; role: string; password: string };

// Kept outside React state so the password survives re-renders and remounts after
// router.refresh(). It lives only in memory, so a full page reload clears it.
let lastCreated: Created | null = null;

export function AdminEmployeeCreate({ admins, canCreateAdmin }: { admins: DirectoryEmployee[]; canCreateAdmin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [role, setRole] = useState<"admin" | "hr" | "employee">("employee");
  const [employmentType, setEmploymentType] = useState<"full_time" | "intern">("full_time");
  // Deliberately starts empty: the admin has to choose, never inherits a default.
  const [gender, setGender] = useState<"" | "female" | "male">("");
  const [joinDate, setJoinDate] = useState(new Date().toISOString().slice(0, 10));
  const [assignedAdminId, setAssignedAdminId] = useState(admins[0]?.id ?? "");
  const [isNewJoiner, setIsNewJoiner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<Created | null>(() => lastCreated);
  const [copied, setCopied] = useState(false);

  const needsApprover = role !== "admin";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!gender) {
      setError("Choose a gender.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          employeeCode,
          role,
          employmentType,
          gender,
          joinDate,
          assignedAdminId: needsApprover ? assignedAdminId : null,
          isNewJoiner,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not create the account.");
        return;
      }

      lastCreated = { ...data.employee, password: data.password };
      setCreated(lastCreated);
      setCopied(false);
      setName("");
      setEmail("");
      setEmployeeCode("");
      setGender("");
      setIsNewJoiner(false);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyPassword() {
    if (!created) return;
    await navigator.clipboard.writeText(created.password);
    setCopied(true);
  }

  return (
    <div className="flex flex-col gap-5">
      {created && (
        <div
          className="rounded-[var(--radius-card)] border p-4"
          style={{ background: "var(--success-soft)", borderColor: "var(--green-200)" }}
          role="status"
        >
          <p className="ef-small font-semibold">
            Created {created.name} ({created.employeeCode}, {created.role})
          </p>
          <p className="ef-caption mb-3">
            {created.email}. This password stays here until you dismiss it or reload the page. Copy it before then, and ask them to change it from Account after signing in.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              className="rounded-[var(--radius-button)] border px-3 py-2 text-sm"
              style={{ background: "#fff", borderColor: "var(--border)", fontFamily: "var(--font-mono-token)" }}
            >
              {created.password}
            </code>
            <button onClick={copyPassword} className="ef-btn ef-btn-secondary ef-btn-sm">
              {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={() => {
                lastCreated = null;
                setCreated(null);
              }} className="ef-btn ef-btn-text ef-btn-sm">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="ef-label">
            Full name
            <input required value={name} onChange={(e) => setName(e.target.value)} className="ef-input" />
          </label>
          <label className="ef-label">
            Work email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="ef-input" />
          </label>
          <label className="ef-label">
            Employee ID
            <input
              required
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="EMP-0008"
              className="ef-input"
            />
          </label>
          <label className="ef-label">
            Role
            <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="ef-input">
              <option value="employee">Employee</option>
              <option value="hr">HR</option>
              {canCreateAdmin && <option value="admin">Admin</option>}
            </select>
          </label>
          <label className="ef-label">
            Employment type
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value as typeof employmentType)}
              className="ef-input"
            >
              <option value="full_time">Full time - leave credited quarterly</option>
              <option value="intern">Intern - leave credited monthly</option>
            </select>
          </label>
          <label className="ef-label">
            Gender
            <select
              required
              value={gender}
              onChange={(e) => setGender(e.target.value as typeof gender)}
              className="ef-input"
            >
              <option value="" disabled>
                Choose
              </option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </label>
          <label className="ef-label">
            Join date
            <input type="date" required value={joinDate} onChange={(e) => setJoinDate(e.target.value)} className="ef-input" />
          </label>
          {needsApprover && (
            <label className="ef-label">
              Approving admin
              <select
                required
                value={assignedAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                className="ef-input"
              >
                {admins.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="ef-small flex items-start gap-2">
          <input type="checkbox" checked={isNewJoiner} onChange={(e) => setIsNewJoiner(e.target.checked)} className="mt-1" />
          <span>
            <span className="font-semibold">This is a new employee</span>
            <span className="ef-caption block">
              They complete the first-day checklist after their onboarding form, before they can use the portal. Track it on New joiners.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="ef-caption">
            {needsApprover
              ? "Their leave and work-from-home requests go to the approving admin."
              : "Admins approve for the people assigned to them and have no approver of their own."}{" "}
            Female employees and interns also get 2 menstrual WFH days a month. A password is generated for them.
          </p>
          <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary">
            {submitting ? "Creating..." : "Create account"}
          </button>
        </div>

        {error && (
          <p className="ef-small" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
