"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { MAX_FEEDBACK_LENGTH } from "@/lib/interviews";

export function InterviewFeedbackForm({
  interviewId,
  candidateId,
  candidateName,
  position,
  round,
  time,
}: {
  interviewId: string;
  candidateId: string;
  candidateName: string;
  position: string;
  round: number;
  time: string;
}) {
  const router = useRouter();
  const [codingQuestion, setCodingQuestion] = useState("");
  const [codingComments, setCodingComments] = useState("");
  const [communicationComments, setCommunicationComments] = useState("");
  const [attitude, setAttitude] = useState("");
  const [generalComments, setGeneralComments] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Submit your feedback? You won't be able to see or change it afterwards.")) return;
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/interviews/${interviewId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codingQuestion, codingComments, communicationComments, attitude, generalComments, result }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const area = (label: string, value: string, set: (v: string) => void, required: boolean) => (
    <label className="ef-label">
      <span>
        {label}
        {required ? <span style={{ color: "var(--danger)" }}> *</span> : <span className="ef-caption"> (optional)</span>}
      </span>
      <textarea
        className="ef-input"
        rows={4}
        required={required}
        maxLength={MAX_FEEDBACK_LENGTH}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <form onSubmit={handleSubmit} className="ef-panel">
      <div className="ef-panel-body flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="ef-label">
            Candidate
            <input className="ef-input" value={candidateName} readOnly disabled />
          </label>
          <label className="ef-label">
            Position
            <input className="ef-input" value={position} readOnly disabled />
          </label>
          <label className="ef-label">
            Interview time
            <input className="ef-input" value={time} readOnly disabled />
          </label>
          <label className="ef-label">
            Round
            <input className="ef-input" value={`Round ${round}`} readOnly disabled />
          </label>
        </div>
        <a
          href={`/api/interviews/candidates/${candidateId}/resume`}
          target="_blank"
          rel="noopener"
          className="ef-btn ef-btn-secondary ef-btn-sm self-start"
        >
          <FileText size={16} /> View resume
        </a>

        {area("Coding question asked", codingQuestion, setCodingQuestion, true)}
        {area("Coding knowledge", codingComments, setCodingComments, true)}
        {area("Communication", communicationComments, setCommunicationComments, true)}
        {area("Attitude", attitude, setAttitude, false)}
        {area("General comments", generalComments, setGeneralComments, false)}

        <label className="ef-label">
          <span>
            Result<span style={{ color: "var(--danger)" }}> *</span>
          </span>
          <select className="ef-input" required value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="" disabled>
              Choose a result
            </option>
            <option value="select">Select</option>
            <option value="reject">Reject</option>
            <option value="backup">Backup</option>
          </select>
        </label>

        {error && (
          <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
        <button type="submit" className="ef-btn ef-btn-primary self-start" disabled={submitting}>
          {submitting ? "Submitting..." : "Submit feedback"}
        </button>
      </div>
    </form>
  );
}
