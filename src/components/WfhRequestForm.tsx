"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const REASON_MAX_LENGTH = 500;

export function WfhRequestForm() {
  const router = useRouter();
  const [wfhDate, setWfhDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitted(false);

    if (!reason.trim()) {
      setError("Give a reason for working from home.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/wfh-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wfhDate, reason: reason.trim() }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Could not submit the request.");
        return;
      }

      setWfhDate("");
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
        Date
        <input type="date" required value={wfhDate} onChange={(e) => setWfhDate(e.target.value)} className="ef-input" />
      </label>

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

      <p className="ef-caption">One day per request, today or later. Unused days carry over until 31 December.</p>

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
