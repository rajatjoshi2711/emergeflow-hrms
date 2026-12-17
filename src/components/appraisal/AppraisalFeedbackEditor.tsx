"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Fields = { observations: string; goals: string; kpis: string };

const FIELDS: { key: keyof Fields; label: string; hint: string }[] = [
  { key: "observations", label: "Observations", hint: "What came out of the form and the appraisal meeting." },
  { key: "goals", label: "Goals", hint: "What they should aim for in the next cycle." },
  { key: "kpis", label: "KPIs", hint: "How progress on those goals will be measured." },
];

/**
 * Step 1: save observations, goals and KPIs (the person can't see them yet).
 * Step 2: after the appraisal meeting, send them, which emails the person.
 */
export function AppraisalFeedbackEditor({ appraisalId, initial }: { appraisalId: string; initial: Fields }) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(initial);
  const [saved, setSaved] = useState<Fields>(initial);
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const dirty = FIELDS.some((f) => fields[f.key] !== saved[f.key]);
  const complete = FIELDS.every((f) => saved[f.key].trim() !== "");

  async function save() {
    setBusy("save");
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/appraisals/${appraisalId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage({ kind: "error", text: data?.error ?? "Could not save" });
        return;
      }
      const trimmed = { observations: fields.observations.trim(), goals: fields.goals.trim(), kpis: fields.kpis.trim() };
      setFields(trimmed);
      setSaved(trimmed);
      setMessage({ kind: "ok", text: "Saved. Only admins can see this until you send it." });
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    if (!window.confirm("Send these observations, goals and KPIs to the employee? They'll get an email, and this can't be edited afterwards.")) {
      return;
    }
    setBusy("send");
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/appraisals/${appraisalId}/send`, { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage({ kind: "error", text: data?.error ?? "Could not send" });
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {FIELDS.map((f) => (
        <label key={f.key} className="ef-label">
          {f.label}
          <span className="ef-caption">{f.hint}</span>
          <textarea
            className="ef-input"
            rows={5}
            maxLength={10000}
            value={fields[f.key]}
            onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        </label>
      ))}
      {message && (
        <p className="ef-small" style={{ color: message.kind === "error" ? "var(--danger)" : "var(--green-600)" }} role="status">
          {message.text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="ef-btn ef-btn-secondary" disabled={busy !== null || !dirty} onClick={() => void save()}>
          {busy === "save" ? "Saving..." : "1. Save"}
        </button>
        <button
          type="button"
          className="ef-btn ef-btn-primary"
          disabled={busy !== null || dirty || !complete}
          onClick={() => void send()}
          title={dirty ? "Save your changes first" : !complete ? "Fill in and save all three first" : undefined}
        >
          {busy === "send" ? "Sending..." : "2. Send to employee"}
        </button>
        <span className="ef-caption">Send after the appraisal meeting. The employee gets an email.</span>
      </div>
    </div>
  );
}
