"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const DAY_PART_LABEL: Record<string, string> = {
  full: "Full day",
  first_half: "First half",
  second_half: "Second half",
};

export function LeaveRequestForm() {
  const router = useRouter();
  const [leaveCode, setLeaveCode] = useState<"planned" | "unplanned" | "unpaid">("planned");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dayPart, setDayPart] = useState<"full" | "first_half" | "second_half">("full");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isSingleDay = startDate !== "" && startDate === endDate;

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
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            className="ef-input"
          />
        </label>
      </div>
      <p className="ef-caption -mt-2">Weekends and fixed holidays in the range are not counted as leave.</p>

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
          ? "Sick leave can be filed for past dates, for example a sick day yesterday."
          : leaveCode === "unpaid"
            ? "Unpaid, with no limit and no balance to draw from. Still needs your approver's sign-off, and can be filed for past dates."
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

      <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary">
        {submitting ? "Submitting..." : "Submit request"}
      </button>
    </form>
  );
}
