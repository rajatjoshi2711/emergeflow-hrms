"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HolidayModel } from "@/generated/prisma/models/Holiday";
import { Panel } from "@/components/shell/PageHeader";
import { formatDate } from "@/lib/format";

export function AdminHolidayManager({
  year,
  holidays,
  maxFloatingHolidaysPerEmp,
}: {
  year: number;
  holidays: HolidayModel[];
  maxFloatingHolidaysPerEmp: number;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState<"fixed" | "floating">("fixed");
  const [cap, setCap] = useState(String(maxFloatingHolidaysPerEmp));
  const [error, setError] = useState<string | null>(null);
  const [capSaved, setCapSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleAddHoliday(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, holidayDate: date, holidayType: type, applicableYear: year }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not add holiday.");
        return;
      }
      setName("");
      setDate("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(holiday: HolidayModel) {
    if (!window.confirm(`Delete ${holiday.name}? Anyone who chose it loses that selection.`)) return;
    await fetch(`/api/admin/holidays/${holiday.id}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleSaveCap(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setCapSaved(false);
    const parsedCap = Number(cap);
    if (!Number.isInteger(parsedCap) || parsedCap < 0) {
      setError("Cap must be a non-negative whole number.");
      return;
    }
    const response = await fetch("/api/admin/holiday-policy", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicableYear: year, maxFloatingHolidaysPerEmp: parsedCap }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error ?? "Could not save policy.");
      return;
    }
    setCapSaved(true);
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
      <div className="flex flex-col gap-6">
        <Panel title="Add holiday">
          <form onSubmit={handleAddHoliday} className="flex flex-col gap-4">
            <label className="ef-label">
              Name
              <input required value={name} onChange={(e) => setName(e.target.value)} className="ef-input" />
            </label>
            <label className="ef-label">
              Date
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="ef-input" />
            </label>
            <label className="ef-label">
              Type
              <select value={type} onChange={(e) => setType(e.target.value as "fixed" | "floating")} className="ef-input">
                <option value="fixed">Fixed - everyone is off</option>
                <option value="floating">Floating - employees choose</option>
              </select>
            </label>
            <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary">
              {submitting ? "Adding..." : "Add holiday"}
            </button>
          </form>
        </Panel>

        <Panel title={`Floating holiday cap, ${year}`}>
          <form onSubmit={handleSaveCap} className="flex flex-col gap-3">
            <label className="ef-label">
              Floating holidays each employee may choose
              <input type="number" min={0} value={cap} onChange={(e) => setCap(e.target.value)} className="ef-input" />
            </label>
            {capSaved && (
              <p className="ef-small" style={{ color: "var(--green-700)" }}>
                Saved.
              </p>
            )}
            <button type="submit" className="ef-btn ef-btn-secondary">
              Save cap
            </button>
          </form>
        </Panel>

        {error && (
          <p className="ef-small" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </div>

      <Panel title={`Holidays in ${year}`} flush>
        {holidays.length === 0 ? (
          <p className="ef-empty">No holidays added for {year} yet.</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Holiday</th>
                <th>Type</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {holidays.map((holiday) => (
                <tr key={holiday.id}>
                  <td className="whitespace-nowrap">{formatDate(holiday.holidayDate)}</td>
                  <td className="font-medium">{holiday.name}</td>
                  <td>
                    <span className={`ef-badge capitalize ${holiday.holidayType === "fixed" ? "ef-badge-info" : "ef-badge-neutral"}`}>
                      {holiday.holidayType}
                    </span>
                  </td>
                  <td className="text-right">
                    <button onClick={() => handleDelete(holiday)} className="ef-btn ef-btn-text ef-btn-sm" style={{ color: "var(--danger)" }}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
