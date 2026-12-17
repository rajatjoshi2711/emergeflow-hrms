"use client";

import { todayInIndia } from "@/lib/today";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LEAVE_LABEL, formatDate } from "@/lib/format";
import { MAX_PAST_LEAVE_DAYS, earliestLeaveDate } from "@/lib/leave-rules";

const DAY_PART_LABEL: Record<string, string> = {
  full: "Full day",
  first_half: "First half",
  second_half: "Second half",
};

type FixedHoliday = { name: string; date: string };

/** Every date from start to end (YYYY-MM-DD strings), inclusive. */
function datesInRange(start: string, end: string): string[] {
  if (!start || !end || start > end) return [];
  const dates: string[] = [];
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor <= last && dates.length < 400) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function shortDate(iso: string): string {
  return formatDate(`${iso}T00:00:00.000Z`);
}

export function LeaveRequestForm({
  fixedHolidays,
  carriedForwardAvailable,
}: {
  fixedHolidays: FixedHoliday[];
  /** Days of carried-forward leave left. The option only shows when there are some. */
  carriedForwardAvailable: number;
}) {
  const router = useRouter();
  const [leaveCode, setLeaveCode] = useState<"planned" | "unplanned" | "unpaid" | "carried_forward">("planned");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dayPart, setDayPart] = useState<"full" | "first_half" | "second_half">("full");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isSingleDay = startDate !== "" && startDate === endDate;

  // Same as the server: today is India's calendar day. Casual leave can't be in the
  // past at all; sick leave and leave without pay go back at most 15 days.
  const todayIso = todayInIndia().toISOString().slice(0, 10);
  const earliestIso = earliestLeaveDate(new Date(`${todayIso}T00:00:00.000Z`)).toISOString().slice(0, 10);
  const minDate = leaveCode === "planned" || leaveCode === "carried_forward" ? todayIso : earliestIso;
  const tooEarly = startDate !== "" && startDate < minDate;

  // Same rule as the server: weekends and fixed holidays are not counted.
  const holidayByDate = new Map(fixedHolidays.map((h) => [h.date, h.name]));
  const pickedDates = datesInRange(startDate, endDate);
  const skipped = pickedDates
    .map((date) => {
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      if (weekday === 0 || weekday === 6) return { date, why: "weekend" };
      const holiday = holidayByDate.get(date);
      return holiday ? { date, why: holiday } : null;
    })
    .filter((x): x is { date: string; why: string } => x !== null);
  const workingDays = pickedDates.length - skipped.length;
  const allSkipped = pickedDates.length > 0 && workingDays === 0;
  // A half day only applies to a single day, and counts as 0.5.
  const leaveDays = isSingleDay && dayPart !== "full" ? workingDays * 0.5 : workingDays;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitted(false);

    if (!reason.trim()) {
      setError("Give a reason for the leave.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/leave-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leaveCode,
          startDate,
          endDate,
          dayPart: isSingleDay ? dayPart : "full",
          reason: reason.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Could not submit the request.");
        return;
      }

      setStartDate("");
      setEndDate("");
      setDayPart("full");
      setReason("");
      setSubmitted(true);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="ef-label">
        Leave type
        <select
          value={leaveCode}
          onChange={(e) => setLeaveCode(e.target.value as typeof leaveCode)}
          className="ef-input"
        >
          <option value="planned">Casual</option>
          <option value="unplanned">Sick</option>
          {carriedForwardAvailable > 0 && (
            <option value="carried_forward">Carried forward ({carriedForwardAvailable} left)</option>
          )}
          <option value="unpaid">Leave without pay</option>
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="ef-label">
          From
          <input
            type="date"
            required
            value={startDate}
            min={minDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (!endDate || e.target.value > endDate) setEndDate(e.target.value);
            }}
            className="ef-input"
          />
        </label>
        <label className="ef-label">
          To
          <input
            type="date"
            required
            value={endDate}
            min={startDate && startDate > minDate ? startDate : minDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="ef-input"
          />
        </label>
      </div>
      {tooEarly && (
        <div
          className="ef-small rounded-[var(--radius-card)] border p-3"
          style={{ background: "var(--danger-soft)", borderColor: "var(--danger)" }}
          role="alert"
        >
          {leaveCode === "planned" || leaveCode === "carried_forward"
            ? `${LEAVE_LABEL[leaveCode]} leave can't be applied for past dates.`
            : `Leave can only be applied up to ${MAX_PAST_LEAVE_DAYS} days in the past. The earliest date you can pick is ${formatDate(`${earliestIso}T00:00:00.000Z`)}.`}
        </div>
      )}
      {skipped.length > 0 ? (
        <div
          className="ef-small rounded-[var(--radius-card)] border p-3"
          style={{
            background: allSkipped ? "var(--danger-soft)" : "var(--warning-soft)",
            borderColor: allSkipped ? "var(--danger)" : "var(--warning)",
          }}
          role="alert"
        >
          <p className="font-semibold">
            {allSkipped
              ? "You can't apply for leave on a weekend or fixed holiday."
              : `Only ${workingDays} working day${workingDays === 1 ? "" : "s"} will be counted as leave.`}
          </p>
          <p>
            Not counted:{" "}
            {skipped.map((s) => `${shortDate(s.date)} (${s.why === "weekend" ? "weekend" : s.why})`).join(", ")}.
          </p>
        </div>
      ) : (
        <p className="ef-caption -mt-2">Weekends and fixed holidays in the range are not counted as leave.</p>
      )}

      {startDate && endDate && !tooEarly && !allSkipped && (
        <div
          className="ef-small flex items-baseline justify-between rounded-[var(--radius-card)] border p-3"
          style={{ background: "var(--info-soft)", borderColor: "var(--blue-500)" }}
          aria-live="polite"
        >
          <span>You are applying for</span>
          <strong>
            {leaveDays} {leaveDays === 1 ? "day" : "days"} of {leaveCode === "unpaid" ? "leave without pay" : `${LEAVE_LABEL[leaveCode].toLowerCase()} leave`}
          </strong>
        </div>
      )}

      {isSingleDay && (
        <label className="ef-label">
          Day part
          <select
            value={dayPart}
            onChange={(e) => setDayPart(e.target.value as typeof dayPart)}
            className="ef-input"
          >
            {Object.entries(DAY_PART_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}

      {leaveCode === "unpaid" && (
        <p
          className="ef-small rounded-[var(--radius-button)] border p-3"
          style={{ background: "var(--warning-soft)", borderColor: "var(--warning)", color: "var(--neutral-800)" }}
          role="note"
        >
          Salary will be deducted for each day of leave without pay, including half days.
        </p>
      )}

      <label className="ef-label">
        Reason
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="ef-input" required />
      </label>

      <p className="ef-caption">
        {leaveCode === "unplanned"
          ? `Sick leave can be filed for past dates, up to ${MAX_PAST_LEAVE_DAYS} days back.`
          : leaveCode === "unpaid"
            ? `Unpaid, with no limit and no balance to draw from. Still needs your approver's sign-off, and can be filed up to ${MAX_PAST_LEAVE_DAYS} days in the past.`
            : leaveCode === "carried_forward"
              ? "Last year's carried-forward leave. Must be for today or later, and lapses on 31 December."
              : "Casual leave must be for today or later."}
      </p>

      {error && (
        <p className="ef-small" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {submitted && (
        <p className="ef-small" style={{ color: "var(--green-700)" }}>
          Request sent to your approver.
        </p>
      )}

      <button type="submit" disabled={submitting || allSkipped || tooEarly} className="ef-btn ef-btn-primary">
        {submitting ? "Submitting..." : "Submit request"}
      </button>
    </form>
  );
}
