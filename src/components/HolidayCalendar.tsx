"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HolidayModel } from "@/generated/prisma/models/Holiday";
import { Panel } from "@/components/shell/PageHeader";
import { formatDate } from "@/lib/format";

function weekday(date: Date) {
  return new Date(date).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

export function HolidayCalendar({
  fixedHolidays,
  floatingHolidays,
  selectedHolidayIds,
  cap,
}: {
  fixedHolidays: HolidayModel[];
  floatingHolidays: HolidayModel[];
  selectedHolidayIds: string[];
  cap: number;
}) {
  const router = useRouter();
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectedCount = selectedHolidayIds.length;

  async function toggle(holidayId: string, selected: boolean) {
    setActingId(holidayId);
    setError(null);
    try {
      const response = selected
        ? await fetch(`/api/floating-holidays/${holidayId}`, { method: "DELETE" })
        : await fetch("/api/floating-holidays", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ holidayId }),
          });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "Something went wrong.");
        return;
      }
      router.refresh();
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Panel title="Fixed holidays" flush>
        {fixedHolidays.length === 0 ? (
          <p className="ef-empty">No fixed holidays set for this year.</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Holiday</th>
              </tr>
            </thead>
            <tbody>
              {fixedHolidays.map((holiday) => (
                <tr key={holiday.id}>
                  <td className="whitespace-nowrap">{formatDate(holiday.holidayDate)}</td>
                  <td className="ef-caption">{weekday(holiday.holidayDate)}</td>
                  <td className="font-medium">{holiday.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel
        title="Floating holidays"
        actions={
          <span className={`ef-badge ${selectedCount >= cap && cap > 0 ? "ef-badge-success" : "ef-badge-neutral"}`}>
            {selectedCount} of {cap} chosen
          </span>
        }
        flush
      >
        {error && (
          <p className="ef-small px-5 pt-4" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
        {floatingHolidays.length === 0 ? (
          <p className="ef-empty">No floating holidays offered this year.</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Holiday</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {floatingHolidays.map((holiday) => {
                const selected = selectedHolidayIds.includes(holiday.id);
                return (
                  <tr key={holiday.id}>
                    <td className="whitespace-nowrap">{formatDate(holiday.holidayDate)}</td>
                    <td className="ef-caption">{weekday(holiday.holidayDate)}</td>
                    <td className="font-medium">
                      {holiday.name}
                      {selected && <span className="ef-badge ef-badge-success ml-2">Chosen</span>}
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => toggle(holiday.id, selected)}
                        disabled={actingId === holiday.id || (!selected && selectedCount >= cap)}
                        className={`ef-btn ef-btn-sm ${selected ? "ef-btn-secondary" : "ef-btn-primary"}`}
                      >
                        {actingId === holiday.id ? "Saving..." : selected ? "Remove" : "Choose"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
