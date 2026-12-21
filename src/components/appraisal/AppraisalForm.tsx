"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { APPRAISAL_QUESTIONS, APPRAISAL_SECTIONS, MAX_ANSWER_LENGTH, type AppraisalAnswers } from "@/lib/appraisal-questions";

const AUTOSAVE_MS = 20_000;

export function AppraisalForm({
  appraisalId,
  initialAnswers,
  name,
  employeeCode,
  closesOn,
}: {
  appraisalId: string;
  initialAnswers: AppraisalAnswers;
  name: string;
  employeeCode: string;
  /** Last day the form can be submitted, already formatted. */
  closesOn: string;
}) {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [confidentialityConfirmed, setConfidentialityConfirmed] = useState(false);
  const [answers, setAnswers] = useState<AppraisalAnswers>(initialAnswers);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const answered = APPRAISAL_QUESTIONS.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && String(v).trim() !== "";
  }).length;

  const saveDraft = useCallback(async () => {
    setSaving(true);
    try {
      const response = await fetch(`/api/appraisals/${appraisalId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "Could not save your draft");
        return;
      }
      setDirty(false);
      setSavedAt(new Date(data.savedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
    } finally {
      setSaving(false);
    }
  }, [appraisalId]);

  // Save quietly every so often while there are unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(saveDraft, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [dirty, answers, saveDraft]);

  function setAnswer(id: string, value: string | number) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setDirty(true);
    if (missing.has(id)) {
      const next = new Set(missing);
      next.delete(id);
      setMissing(next);
    }
  }

  async function submit() {
    setError(null);
    const empty = APPRAISAL_QUESTIONS.filter((q) => {
      const v = answers[q.id];
      return v === undefined || String(v).trim() === "";
    }).map((q) => q.id);
    if (empty.length > 0) {
      setMissing(new Set(empty));
      setError(`Every question is mandatory. ${empty.length} still need an answer; they're marked in red.`);
      document.getElementById(`q-${empty[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!confirmed || !confidentialityConfirmed) {
      setError("Tick both confirmations at the bottom before submitting.");
      return;
    }
    if (!window.confirm("Submit your appraisal form? You won't be able to change it afterwards.")) return;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/appraisals/${appraisalId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, noAiConfirmed: true, confidentialityConfirmed: true }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (Array.isArray(data?.missing)) setMissing(new Set(data.missing));
        setError(data?.error ?? "Could not submit your form");
        return;
      }
      setDirty(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  if (!accepted) {
    return (
      <div className="flex flex-col gap-4">
        <div
          className="flex gap-3 rounded-[var(--radius-card)] border p-4"
          style={{ background: "var(--warning-soft)", borderColor: "var(--warning)" }}
          role="note"
        >
          <ShieldAlert size={22} aria-hidden style={{ color: "var(--warning)", flexShrink: 0 }} />
          <div className="ef-small flex flex-col gap-2">
            <strong>Before you start: no AI tools</strong>
            <p>
              Your appraisal must be in your own words. Using ChatGPT, Copilot, Gemini or any other AI tool to write or
              polish your answers is not allowed. Answers that appear AI-written may be discussed in your appraisal meeting.
            </p>
            <p>
              All {APPRAISAL_QUESTIONS.length} questions are mandatory. Your answers save as you go, so you can come back
              to finish them. The form closes on {closesOn}.
            </p>
          </div>
        </div>
        <button type="button" className="ef-btn ef-btn-primary self-start" onClick={() => setAccepted(true)}>
          I understand, start the form
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="ef-label">
          Name
          <input className="ef-input" value={name} readOnly disabled />
        </label>
        <label className="ef-label">
          Employee ID
          <input className="ef-input" value={employeeCode} readOnly disabled />
        </label>
      </div>

      {APPRAISAL_SECTIONS.map((section) => (
        <fieldset key={section.title} className="flex flex-col gap-4">
          <legend className="ef-h3 mb-1">{section.title}</legend>
          {section.note && <p className="ef-caption -mt-2">{section.note}</p>}
          {section.questions.map((q) => {
            const isMissing = missing.has(q.id);
            const style = isMissing ? { borderColor: "var(--danger)" } : undefined;
            return (
              <div key={q.id} id={`q-${q.id}`} className="flex flex-col gap-2">
                <span className="ef-small font-semibold" style={isMissing ? { color: "var(--danger)" } : undefined}>
                  {q.text} <span aria-hidden>*</span>
                </span>
                {q.kind === "rating" ? (
                  <div className="flex gap-2" role="radiogroup" aria-label={q.text}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const selected = answers[q.id] === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setAnswer(q.id, n)}
                          className={`ef-btn ef-btn-sm ${selected ? "ef-btn-primary" : "ef-btn-secondary"}`}
                          style={!selected ? style : undefined}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    className="ef-input"
                    rows={3}
                    maxLength={MAX_ANSWER_LENGTH}
                    value={typeof answers[q.id] === "string" ? (answers[q.id] as string) : ""}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    style={style}
                    aria-required
                    aria-invalid={isMissing}
                  />
                )}
              </div>
            );
          })}
        </fieldset>
      ))}

      <label className="ef-small flex items-start gap-2">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
        <span>I confirm these answers are my own and I did not use any AI tool to write them.</span>
      </label>

      <label className="ef-small flex items-start gap-2">
        <input
          type="checkbox"
          checked={confidentialityConfirmed}
          onChange={(e) => setConfidentialityConfirmed(e.target.checked)}
          className="mt-1"
        />
        <span>
          I understand that the appraisal process is extremely confidential. I won&apos;t share any part of it anywhere,
          respecting everyone&apos;s right to privacy.
        </span>
      </label>

      {error && (
        <p className="ef-small" style={{ color: "var(--danger)" }} role="alert">
          {error}
        </p>
      )}

      <div
        className="flex flex-wrap items-center gap-3 border-t pt-4"
        style={{ borderColor: "var(--neutral-200)" }}
      >
        <button type="submit" className="ef-btn ef-btn-primary" disabled={submitting}>
          {submitting ? "Submitting..." : "Submit appraisal"}
        </button>
        <button type="button" className="ef-btn ef-btn-secondary" disabled={saving || !dirty} onClick={() => void saveDraft()}>
          {saving ? "Saving..." : "Save draft"}
        </button>
        <span className="ef-caption">
          {answered} of {APPRAISAL_QUESTIONS.length} answered
          {dirty ? " · unsaved changes" : savedAt ? ` · saved at ${savedAt}` : ""}
        </span>
      </div>
    </form>
  );
}
