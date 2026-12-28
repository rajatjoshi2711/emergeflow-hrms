"use client";

import { todayInIndia } from "@/lib/today";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HolidayModel } from "@/generated/prisma/models/Holiday";
import { Panel } from "@/components/shell/PageHeader";
import { formatDate } from "@/lib/format";
import { FLOATING_MIN_NOTICE_DAYS, floatingLateRequestUntil, hasFloatingNotice } from "@/lib/leave-rules";

type Selection = { holidayId: string; status: string };

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  pending: { label: "Pending approval", className: "ef-badge-warning" },
  approved: { label: "Approved", className: "ef-badge-success" },
  rejected: { label: "Rejected", className: "ef-badge-danger" },
};

function weekday(date: Date) {
  return new Date(date).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

export function HolidayCalendar({
  fixedHolidays,
  floatingHolidays,
  selections,
  cap,
}: {
  fixedHolidays: HolidayModel[];
  floatingHolidays: HolidayModel[];
  selections: Selection[];
  cap: number;
}) {
  const router = useRouter();
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const statusById = new Map(selections.map((s) => [s.holidayId, s.status]));
  const activeCount = selections.filter((s) => s.status === "pending" || s.status === "approved").length;
  const today = todayInIndia();

  async function toggle(holidayId: string, selected: boolean) {
    const holiday = floatingHolidays.find((h) => h.id === holidayId);
    const label = holiday ? `${holiday.name} on ${formatDate(holiday.holidayDate)}` : "this floating holiday";
    const upcoming = !holiday || new Date(holiday.holidayDate).getTime() > today.getTime();
    const withdrawal = upcoming
      ? "You can withdraw it any time before the day."
      : "You can't withdraw it afterwards, because the day has already started or passed.";
    const message = selected
      ? `Withdraw ${label}? It frees up one of your floating holidays.`
      : `Apply for ${label}? It goes to your approver, and counts towards your ${cap} floating holiday${cap === 1 ? "" : "s"} this year. ${withdrawal}`;
    if (!window.confirm(message)) return;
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
          <span className={`ef-badge ${activeCount >= cap && cap > 0 ? "ef-badge-success" : "ef-badge-neutral"}`}>
            {activeCount} of {cap} requested
          </span>
        }
        flush
      >
        {error && (
          <p className="ef-small px-5 pt-4" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
        {cap > 0 && activeCount >= cap && (
          <p className="ef-small px-5 pt-4" style={{ color: "var(--text-secondary)" }}>
            You have used all {cap} of your floating holidays this year. Withdraw one before its date to choose another.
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
                const status = statusById.get(holiday.id);
                const selected = status === "pending" || status === "approved";
                const badge = status ? STATUS_BADGE[status] : undefined;
                const holidayDate = new Date(holiday.holidayDate);
                const passed = holidayDate.getTime() < today.getTime();
                // Withdrawal is only allowed before the holiday date itself.
                const canWithdraw = holidayDate.getTime() > today.getTime();
                const lateUntil = floatingLateRequestUntil(holidayDate);
                const tooSoon = !hasFloatingNotice(holidayDate, today);
                return (
                  <tr key={holiday.id}>
                    <td className="whitespace-nowrap">{formatDate(holiday.holidayDate)}</td>
                    <td className="ef-caption">{weekday(holiday.holidayDate)}</td>
                    <td className="font-medium">
                      {holiday.name}
                      {badge && <span className={`ef-badge ${badge.className} ml-2`}>{badge.label}</span>}
                      {lateUntil && !tooSoon && !selected && (
                        <span className="ef-caption block">Can be requested until {formatDate(lateUntil)}</span>
                      )}
                    </td>
                    <td className="text-right">
                      {selected ? (
                        canWithdraw && (
                          <button
                            onClick={() => toggle(holiday.id, true)}
                            disabled={actingId === holiday.id}
                            className="ef-btn ef-btn-sm ef-btn-secondary"
                          >
                            {actingId === holiday.id ? "Saving..." : "Withdraw"}
                          </button>
                        )
                      ) : tooSoon ? (
                        <span className="ef-caption">
                          {passed ? "Passed" : `Needs ${FLOATING_MIN_NOTICE_DAYS} days' notice`}
                        </span>
                      ) : activeCount >= cap ? (
                        <button className="ef-btn ef-btn-sm ef-btn-primary" disabled title="You have used all your floating holidays">
                          {status === "rejected" ? "Request again" : "Request"}
                        </button>
                      ) : (
                        <button
                          onClick={() => toggle(holiday.id, false)}
                          disabled={actingId === holiday.id || activeCount >= cap}
                          className="ef-btn ef-btn-sm ef-btn-primary"
                        >
                          {actingId === holiday.id ? "Saving..." : status === "rejected" ? "Request again" : "Request"}
                        </button>
                      )}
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
