"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatDate, LEAVE_LABEL } from "@/lib/format";

export type EntryKind = "planned" | "unplanned" | "unpaid" | "carried_forward" | "wfh" | "wfh_menstrual" | "floating_holiday";

export type CalendarEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  kind: EntryKind;
  status: "pending" | "approved";
  dayPart: "full" | "first_half" | "second_half";
  name: string;
  employeeCode: string;
  reason: string;
};

/** One colour per type, from the EmergeFlow palette. */
const KIND_STYLE: Record<EntryKind, { label: string; color: string; soft: string }> = {
  planned: { label: LEAVE_LABEL.planned, color: "var(--blue-500)", soft: "var(--info-soft)" },
  unplanned: { label: LEAVE_LABEL.unplanned, color: "var(--danger)", soft: "var(--danger-soft)" },
  unpaid: { label: LEAVE_LABEL.unpaid, color: "var(--neutral-600)", soft: "var(--neutral-100)" },
  carried_forward: { label: LEAVE_LABEL.carried_forward, color: "var(--blue-800)", soft: "var(--info-soft)" },
  wfh: { label: "WFH", color: "var(--green-600)", soft: "var(--success-soft)" },
  wfh_menstrual: { label: "Menstrual WFH", color: "var(--warning)", soft: "var(--warning-soft)" },
  floating_holiday: { label: "Floating holiday", color: "var(--green-800)", soft: "var(--green-100)" },
};
const KIND_ORDER: EntryKind[] = ["planned", "carried_forward", "unplanned", "unpaid", "floating_holiday", "wfh", "wfh_menstrual"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PART_LABEL = { full: "Full day", first_half: "First half", second_half: "Second half" };

function monthParam(year: number, month: number) {
  const d = new Date(Date.UTC(year, month - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function TeamCalendar({
  year,
  month,
  entries: allEntries,
  employees,
  holidays,
}: {
  year: number;
  month: number;
  entries: CalendarEntry[];
  employees: { name: string; employeeCode: string }[];
  holidays: { date: string; name: string; floating: boolean }[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  // Employee ID of the one person to show, or "" for everyone. Kept in the address so it
  // survives changing month and refreshing.
  const requested = useSearchParams().get("employee") ?? "";
  const person = employees.some((e) => e.employeeCode === requested) ? requested : "";
  const calendarHref = (forMonth: string | null, employee = person) => {
    const params = new URLSearchParams();
    if (forMonth) params.set("month", forMonth);
    if (employee) params.set("employee", employee);
    return `?${params}`;
  };
  const entries = useMemo(
    () => (person ? allEntries.filter((e) => e.employeeCode === person) : allEntries),
    [allEntries, person]
  );
  const personName = employees.find((e) => e.employeeCode === person)?.name;

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const e of entries) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    for (const list of map.values()) {
      list.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));
    }
    return map;
  }, [entries]);
  // Fixed holidays close the office; floating ones are ordinary working days unless someone picks them.
  const { fixedDates, holidayByDate } = useMemo(() => {
    const names = new Map<string, string>();
    for (const h of holidays) {
      const name = h.floating ? `${h.name} (floating)` : h.name;
      names.set(h.date, names.has(h.date) ? `${names.get(h.date)}, ${name}` : name);
    }
    return { fixedDates: new Set(holidays.filter((h) => !h.floating).map((h) => h.date)), holidayByDate: names };
  }, [holidays]);

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadingBlanks = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const today = new Date().toISOString().slice(0, 10);
  const monthTitle = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const cells: (string | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${monthParam(year, month)}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const selectedEntries = selected ? byDate.get(selected) ?? [] : [];

  return (
    <div className="flex flex-col gap-4">
    <label className="ef-label w-full sm:max-w-xs">
      Employee
      <select className="ef-input" value={person} onChange={(e) => window.history.replaceState(null, "", calendarHref(monthParam(year, month), e.target.value))}>
        <option value="">All employees</option>
        {employees.map((e) => (
          <option key={e.employeeCode} value={e.employeeCode}>
            {e.name} ({e.employeeCode})
          </option>
        ))}
      </select>
    </label>
    <section className="ef-panel overflow-hidden">
      <header className="ef-panel-header flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={calendarHref(monthParam(year, month - 1))} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Previous month">
            <ChevronLeft size={18} />
          </Link>
          <h2 className="ef-panel-title min-w-40 text-center">{monthTitle}</h2>
          <Link href={calendarHref(monthParam(year, month + 1))} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Next month">
            <ChevronRight size={18} />
          </Link>
          <Link href={calendarHref(null)} className="ef-btn ef-btn-secondary ef-btn-sm">
            Today
          </Link>
        </div>
        <ul className="ef-caption flex flex-wrap items-center gap-x-4 gap-y-1">
          {KIND_ORDER.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: KIND_STYLE[k].color }} />
              {KIND_STYLE[k].label}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed" style={{ borderColor: "var(--neutral-500)" }} />
            Pending
          </li>
        </ul>
      </header>

      <div className="grid grid-cols-7 border-b" style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="ef-caption px-1 py-2 text-center font-semibold sm:px-2">
            <span className="sm:hidden">{d.slice(0, 1)}</span>
            <span className="hidden sm:inline">{d}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((date, i) => {
          if (!date) {
            return <div key={`blank-${i}`} className="min-h-16 border-b border-r sm:min-h-24" style={{ borderColor: "var(--border-subtle)", background: "var(--bg-subtle)" }} />;
          }
          const list = byDate.get(date) ?? [];
          const people = new Set(list.map((e) => e.employeeCode)).size;
          const weekend = i % 7 >= 5;
          const holiday = holidayByDate.get(date);
          const dayOff = weekend || fixedDates.has(date);
          const counts = KIND_ORDER.map((k) => ({ k, n: list.filter((e) => e.kind === k).length })).filter((c) => c.n);
          return (
            <button
              key={date}
              type="button"
              onClick={() => setSelected(date)}
              className="flex min-h-16 min-w-0 flex-col gap-1 overflow-hidden border-b border-r p-1 text-left transition-colors hover:bg-[var(--blue-50)] sm:min-h-24 sm:p-2"
              style={{
                borderColor: "var(--border-subtle)",
                background: selected === date ? "var(--blue-50)" : dayOff ? "var(--bg-subtle)" : undefined,
              }}
              aria-label={`${formatDate(date)}: ${people} ${people === 1 ? "person" : "people"} on leave, WFH or floating holiday`}
            >
              <div className="flex flex-wrap items-start justify-between gap-1">
                <span
                  className="ef-small flex h-6 w-6 items-center justify-center rounded-full font-semibold"
                  style={
                    date === today
                      ? { background: "var(--blue-500)", color: "white" }
                      : { color: dayOff ? "var(--text-secondary)" : "var(--text-primary)" }
                  }
                >
                  {Number(date.slice(8))}
                </span>
                {people > 0 && (
                  <span
                    className="flex h-5 min-w-5 items-center justify-center rounded-[4px] px-1 text-[11px] font-semibold sm:h-6 sm:min-w-6 sm:text-xs"
                    style={{ background: "var(--neutral-700)", color: "white" }}
                    title={`${people} ${people === 1 ? "person" : "people"} on leave, WFH or floating holiday`}
                  >
                    {people}
                  </span>
                )}
              </div>
              {holiday && (
                <span className="ef-caption hidden truncate sm:block" style={{ color: "var(--text-secondary)" }} title={holiday}>
                  {holiday}
                </span>
              )}
              {/* Phones: a dot per kind. Wider screens: a labelled count per kind. */}
              <div className="mt-auto flex flex-wrap gap-1 sm:hidden" aria-hidden>
                {counts.map(({ k }) => (
                  <span key={k} className="inline-block h-2 w-2 rounded-full" style={{ background: KIND_STYLE[k].color }} />
                ))}
              </div>
              <div className="mt-auto hidden flex-wrap gap-1 sm:flex">
                {counts.map(({ k, n }) => (
                  <span
                    key={k}
                    className="rounded px-1.5 text-[11px] font-medium leading-5"
                    style={{ background: KIND_STYLE[k].soft, color: KIND_STYLE[k].color }}
                    title={`${n} ${KIND_STYLE[k].label}`}
                  >
                    {n} {KIND_STYLE[k].label}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="team-day-title">
          <div className="absolute inset-0" style={{ background: "rgba(15, 23, 42, 0.35)" }} onClick={() => setSelected(null)} />
          <aside className="relative flex h-full w-full max-w-md flex-col bg-white" style={{ boxShadow: "var(--shadow-lg)" }}>
            <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--border)" }}>
              <div>
                <h2 id="team-day-title" className="ef-panel-title">
                  {formatDate(selected)}
                </h2>
                <p className="ef-caption">
                  {holidayByDate.get(selected) ? `${holidayByDate.get(selected)}. ` : ""}
                  {new Set(selectedEntries.map((e) => e.employeeCode)).size} on leave, WFH or floating holiday
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {selectedEntries.length === 0 ? (
                <p className="ef-small" style={{ color: "var(--text-secondary)" }}>
                  {personName ?? "Nobody"} is {personName ? "not " : ""}on leave, WFH or floating holiday on this day.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {selectedEntries.map((e) => {
                    const style = KIND_STYLE[e.kind];
                    return (
                      <li
                        key={e.id}
                        className="rounded-[var(--radius-card)] border p-3"
                        style={{
                          borderColor: "var(--border)",
                          borderLeft: `4px ${e.status === "pending" ? "dashed" : "solid"} ${style.color}`,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="ef-small font-semibold">{e.name}</p>
                            <p className="ef-caption">{e.employeeCode}</p>
                          </div>
                          <span className={`ef-badge ${e.status === "approved" ? "ef-badge-success" : "ef-badge-warning"}`}>
                            {e.status === "approved" ? "Approved" : "Pending"}
                          </span>
                        </div>
                        <p className="ef-small mt-2">
                          <span className="font-medium" style={{ color: style.color }}>
                            {style.label}
                          </span>
                          {e.kind !== "wfh" && e.kind !== "wfh_menstrual" && e.kind !== "floating_holiday" && ` · ${PART_LABEL[e.dayPart]}`}
                        </p>
                        {e.reason && (
                          <p className="ef-caption mt-1" style={{ color: "var(--text-secondary)" }}>
                            {e.reason}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </section>
    </div>
  );
}
