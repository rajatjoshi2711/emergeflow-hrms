"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const REASON_MAX_LENGTH = 500;

type MenstrualOption = { available: number; minDate: string; maxDate: string; period: "month" | "quarter" };

export function WfhRequestForm({
  menstrual,
  quarterlyWfh,
}: {
  menstrual: MenstrualOption | null;
  /** From 2027 regular WFH lapses at the end of each quarter. */
  quarterlyWfh: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"regular" | "menstrual">("regular");
  const [wfhDate, setWfhDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isMenstrual = kind === "menstrual";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitted(null);

    if (!isMenstrual && !reason.trim()) {
      setError("Give a reason for working from home.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/wfh-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isMenstrual ? { kind, wfhDate } : { kind, wfhDate, reason: reason.trim() }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Could not submit the request.");
        return;
      }

      setWfhDate("");
      setReason("");
      setSubmitted(isMenstrual ? "Menstrual WFH booked. No approval needed." : "Request sent to your approver.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {menstrual && (
        <label className="ef-label">
          Type
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as typeof kind);
              setWfhDate("");
              setError(null);
            }}
            className="ef-input"
          >
            <option value="regular">Work from home</option>
            <option value="menstrual">Menstrual WFH ({menstrual.available} left this {menstrual.period})</option>
          </select>
        </label>
      )}

      <label className="ef-label">
        Date
        <input
          type="date"
          required
          value={wfhDate}
          min={isMenstrual ? menstrual?.minDate : undefined}
          max={isMenstrual ? menstrual?.maxDate : undefined}
          onChange={(e) => setWfhDate(e.target.value)}
          className="ef-input"
        />
      </label>

      {isMenstrual && (
        <p
          className="ef-small rounded-[var(--radius-button)] border p-3"
          style={{ background: "var(--info-soft)", borderColor: "var(--blue-100)", color: "var(--neutral-800)" }}
          role="note"
        >
          Menstrual WFH is a benefit EmergeFlow provides to support you. Please use it responsibly, and only for its
          intended purpose.
        </p>
      )}

      {!isMenstrual && (
        <label className="ef-label">
          Reason
          <textarea
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={REASON_MAX_LENGTH}
            placeholder="For example: waiting in for a delivery, or a focused writing day"
            className="ef-input"
          />
          <span className="ef-caption">Required. Your approver sees this.</span>
        </label>
      )}

      <p className="ef-caption">
        {isMenstrual
          ? `Booked straight away, with no reason and no approval. Any day this ${menstrual?.period ?? "month"}, including past days. Unused days lapse at the end of the ${menstrual?.period ?? "month"}. Your approver and the attendance view only see that you are working from home.`
          : quarterlyWfh
            ? "One day per request, today or later. Unused days lapse at the end of each quarter."
            : "One day per request, today or later. Unused days carry over until 31 December."}
      </p>

      {error && (
        <p className="ef-small" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {submitted && (
        <p className="ef-small" style={{ color: "var(--green-700)" }}>
          {submitted}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || (isMenstrual && (menstrual?.available ?? 0) < 1)}
        className="ef-btn ef-btn-primary"
      >
        {submitting ? "Submitting..." : isMenstrual ? "Book menstrual WFH" : "Submit request"}
      </button>
    </form>
  );
}
