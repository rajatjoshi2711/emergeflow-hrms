"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, History, X } from "lucide-react";
import { MAX_FEEDBACK_LENGTH, RESULT_LABEL, type InterviewResultCode } from "@/lib/interviews";

export type PreviousRound = {
  id: string;
  round: number;
  interviewerName: string;
  time: string;
  codingQuestion: string | null;
  codingComments: string | null;
  communicationComments: string | null;
  attitude: string | null;
  generalComments: string | null;
  result: InterviewResultCode | null;
};

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="ef-caption font-semibold" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p className="ef-small whitespace-pre-wrap">{value || "None"}</p>
    </div>
  );
}

function PreviousRoundsPanel({ rounds, onClose }: { rounds: PreviousRound[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="previous-rounds-title">
      <div className="absolute inset-0" style={{ background: "rgba(15, 23, 42, 0.35)" }} onClick={onClose} />
      <div className="relative flex h-full w-full max-w-xl flex-col bg-white" style={{ boxShadow: "var(--shadow-lg)" }}>
        <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--border)" }}>
          <h2 id="previous-rounds-title" className="ef-panel-title">
            Previous rounds
          </h2>
          <button type="button" onClick={onClose} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {rounds.length === 0 && <p className="ef-small">No feedback from earlier rounds has been submitted yet.</p>}
          {rounds.map((r) => (
            <div key={r.id} className="rounded-[var(--radius-card)] border p-4" style={{ borderColor: "var(--border)" }}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="ef-body font-semibold">
                    Round {r.round}: {r.interviewerName}
                  </p>
                  <p className="ef-caption">{r.time}</p>
                </div>
                {r.result && (
                  <span
                    className={`ef-badge ${
                      r.result === "select" ? "ef-badge-success" : r.result === "reject" ? "ef-badge-danger" : "ef-badge-info"
                    }`}
                  >
                    {RESULT_LABEL[r.result]}
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-col gap-3">
                <Field label="Coding question asked" value={r.codingQuestion} />
                <Field label="Coding knowledge" value={r.codingComments} />
                <Field label="Communication" value={r.communicationComments} />
                <Field label="Attitude" value={r.attitude} />
                <Field label="General comments" value={r.generalComments} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function InterviewFeedbackForm({
  interviewId,
  candidateId,
  candidateName,
  position,
  round,
  time,
  previousRounds,
}: {
  interviewId: string;
  candidateId: string;
  candidateName: string;
  position: string;
  round: number;
  time: string;
  previousRounds: PreviousRound[];
}) {
  const [showPrevious, setShowPrevious] = useState(false);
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
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/interviews/candidates/${candidateId}/resume`}
            target="_blank"
            rel="noopener"
            className="ef-btn ef-btn-secondary ef-btn-sm"
          >
            <FileText size={16} /> View resume
          </a>
          <button
            type="button"
            className="ef-btn ef-btn-secondary ef-btn-sm"
            onClick={() => setShowPrevious(true)}
            disabled={round === 1}
            title={round === 1 ? "This is the first round" : undefined}
          >
            <History size={16} /> View previous rounds
          </button>
        </div>
        {showPrevious && <PreviousRoundsPanel rounds={previousRounds} onClose={() => setShowPrevious(false)} />}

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
