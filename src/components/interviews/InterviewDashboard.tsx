"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, FileDown, FileText, Pencil, Trash2, X } from "lucide-react";
import { candidateStatus, formatInterviewTime, interviewLink, MAX_ROUND, RESULT_LABEL } from "@/lib/interviews";
import type { InterviewResult } from "@/generated/prisma/enums";
import { Panel } from "@/components/shell/PageHeader";

export type InterviewRow = {
  id: string;
  round: number;
  scheduledAt: string;
  interviewerName: string;
  submittedAt: string | null;
  codingQuestion: string | null;
  codingComments: string | null;
  communicationComments: string | null;
  attitude: string | null;
  generalComments: string | null;
  result: InterviewResult | null;
};

export type CandidateRow = {
  id: string;
  name: string;
  position: string;
  resumeFileName: string;
  resumeDeletedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  interviews: InterviewRow[];
};

type TeamMember = { id: string; name: string; role: string };

const TONE_CLASS = {
  info: "ef-badge-info",
  warning: "ef-badge-warning",
  success: "ef-badge-success",
  danger: "ef-badge-danger",
  neutral: "ef-badge-neutral",
} as const;

function fullLink(interviewId: string) {
  return `${window.location.origin}${interviewLink(interviewId)}`;
}

/** Round, interviewer and time: shared by the new-candidate form and "add interview". */
function InterviewFields({ team, defaultRound }: { team: TeamMember[]; defaultRound: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="ef-label">
        Round
        <select name="round" className="ef-input" defaultValue={String(Math.min(defaultRound, MAX_ROUND))} required>
          {Array.from({ length: MAX_ROUND }, (_, i) => i + 1).map((r) => (
            <option key={r} value={r}>
              Round {r}
            </option>
          ))}
        </select>
      </label>
      <label className="ef-label">
        Interviewer
        <select name="interviewerId" className="ef-input" defaultValue="" required>
          <option value="" disabled>
            Choose someone
          </option>
          {team.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {m.role !== "employee" ? ` (${m.role === "hr" ? "HR" : "Admin"})` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="ef-label">
        Date and time (IST)
        <input name="scheduledAt" type="datetime-local" className="ef-input" required />
      </label>
    </div>
  );
}

function LinkNotice({ interviewId, onDone }: { interviewId: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = fullLink(interviewId);
  return (
    <div
      className="flex flex-col gap-2 rounded-[var(--radius-card)] border p-4"
      style={{ borderColor: "var(--green-200)", background: "var(--green-50)" }}
      role="status"
    >
      <p className="ef-small font-semibold">Interview created. The interviewer has been emailed this link:</p>
      <code className="ef-caption break-all">{link}</code>
      <div className="flex gap-2">
        <button
          type="button"
          className="ef-btn ef-btn-secondary ef-btn-sm"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          <Copy size={14} /> {copied ? "Copied" : "Copy link"}
        </button>
        <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

function NewCandidateForm({ team }: { team: TeamMember[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/interviews/candidates", { method: "POST", body: new FormData(form) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      form.reset();
      setCreated(data.interviewId);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel title="New candidate">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="ef-label">
            Candidate name
            <input name="name" className="ef-input" maxLength={150} required />
          </label>
          <label className="ef-label">
            Position
            <input name="position" className="ef-input" maxLength={150} placeholder="For example, Frontend developer" required />
          </label>
          <label className="ef-label">
            Resume
            <input name="resume" type="file" className="ef-input" accept=".pdf,.doc,.docx" required />
            <span className="ef-caption">PDF or Word, up to 4 MB.</span>
          </label>
        </div>
        <InterviewFields team={team} defaultRound={1} />
        {error && (
          <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
        {created && <LinkNotice interviewId={created} onDone={() => setCreated(null)} />}
        <button type="submit" className="ef-btn ef-btn-primary self-start" disabled={submitting}>
          {submitting ? "Creating..." : "Create and assign interview"}
        </button>
      </form>
    </Panel>
  );
}

function Feedback({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="ef-caption font-semibold" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p className="ef-small whitespace-pre-wrap">{value || "None"}</p>
    </div>
  );
}

function InterviewCard({ interview }: { interview: InterviewRow }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = Boolean(interview.submittedAt);

  async function cancel() {
    if (!window.confirm(`Cancel round ${interview.round} with ${interview.interviewerName}? Their link stops working.`)) return;
    setBusy(true);
    const response = await fetch(`/api/interviews/${interview.id}`, { method: "DELETE" });
    setBusy(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      window.alert(data.error ?? "Could not cancel the interview.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="rounded-[var(--radius-card)] border p-4" style={{ borderColor: "var(--border)" }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="ef-body font-semibold">
            Round {interview.round}: {interview.interviewerName}
          </p>
          <p className="ef-caption">{formatInterviewTime(interview.scheduledAt)}</p>
        </div>
        {done && interview.result ? (
          <span
            className={`ef-badge ${
              interview.result === "select" ? "ef-badge-success" : interview.result === "reject" ? "ef-badge-danger" : "ef-badge-info"
            }`}
          >
            {RESULT_LABEL[interview.result]}
          </span>
        ) : (
          <span className="ef-badge ef-badge-warning">Awaiting feedback</span>
        )}
      </div>

      {done ? (
        <div className="mt-3 flex flex-col gap-3">
          <Feedback label="Coding question asked" value={interview.codingQuestion} />
          <Feedback label="Coding knowledge" value={interview.codingComments} />
          <Feedback label="Communication" value={interview.communicationComments} />
          <Feedback label="Attitude" value={interview.attitude} />
          <Feedback label="General comments" value={interview.generalComments} />
          <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
            Submitted {formatInterviewTime(interview.submittedAt!)}
          </p>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="ef-btn ef-btn-secondary ef-btn-sm"
            onClick={async () => {
              await navigator.clipboard.writeText(fullLink(interview.id));
              setCopied(true);
            }}
          >
            <Copy size={14} /> {copied ? "Copied" : "Copy feedback link"}
          </button>
          <button type="button" className="ef-btn ef-btn-text ef-btn-sm" style={{ color: "var(--danger)" }} onClick={cancel} disabled={busy}>
            Cancel interview
          </button>
        </div>
      )}
    </div>
  );
}

function AddInterview({ candidate, team }: { candidate: CandidateRow; team: TeamMember[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const nextRound = Math.max(0, ...candidate.interviews.map((i) => i.round)) + 1;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/interviews/candidates/${candidate.id}/interviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      form.reset();
      setCreated(data.interviewId);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
      <p className="ef-body font-semibold">Add an interview</p>
      <InterviewFields key={nextRound} team={team} defaultRound={nextRound} />
      {error && (
        <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {created && <LinkNotice interviewId={created} onDone={() => setCreated(null)} />}
      <button type="submit" className="ef-btn ef-btn-primary ef-btn-sm self-start" disabled={submitting}>
        {submitting ? "Assigning..." : "Assign interview"}
      </button>
    </form>
  );
}

function EditCandidate({ candidate, onDone }: { candidate: CandidateRow; onDone: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/interviews/candidates/${candidate.id}`, {
        method: "PATCH",
        body: new FormData(event.currentTarget),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      router.refresh();
      onDone();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-[var(--radius-card)] border p-4" style={{ borderColor: "var(--border)" }}>
      <p className="ef-body font-semibold">Edit candidate</p>
      <label className="ef-label">
        Candidate name
        <input name="name" className="ef-input" defaultValue={candidate.name} maxLength={150} required />
      </label>
      <label className="ef-label">
        Position
        <input name="position" className="ef-input" defaultValue={candidate.position} maxLength={150} required />
      </label>
      <label className="ef-label">
        Replace resume
        <input name="resume" type="file" className="ef-input" accept=".pdf,.doc,.docx" />
        <span className="ef-caption">Optional. Leave empty to keep the current one. PDF or Word, up to 4 MB.</span>
      </label>
      {error && (
        <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="ef-btn ef-btn-primary ef-btn-sm" disabled={submitting}>
          {submitting ? "Saving..." : "Save changes"}
        </button>
        <button type="button" className="ef-btn ef-btn-text ef-btn-sm" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function CandidatePanel({ candidate, team, onClose }: { candidate: CandidateRow; team: TeamMember[]; onClose: () => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    const pending = candidate.interviews.filter((i) => !i.submittedAt).length;
    const message =
      `Delete ${candidate.name}? Their resume, all ${candidate.interviews.length} interview(s) and all feedback are deleted for good.` +
      (pending ? ` ${pending} interviewer link(s) still waiting on feedback stop working.` : "");
    if (!window.confirm(message)) return;
    setDeleting(true);
    const response = await fetch(`/api/interviews/candidates/${candidate.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      window.alert(data.error ?? "Could not delete the candidate.");
      return;
    }
    onClose();
    router.refresh();
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="candidate-title">
      <div className="absolute inset-0" style={{ background: "rgba(15, 23, 42, 0.35)" }} onClick={onClose} />
      <div className="relative flex h-full w-full max-w-xl flex-col bg-white" style={{ boxShadow: "var(--shadow-lg)" }}>
        <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--border)" }}>
          <div>
            <h2 id="candidate-title" className="ef-panel-title">
              {candidate.name}
            </h2>
            <p className="ef-caption">
              {candidate.position}
              {candidate.createdBy ? `. Added by ${candidate.createdBy}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setEditing(true)} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Edit candidate" title="Edit">
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className="ef-btn ef-btn-text ef-btn-sm"
              style={{ color: "var(--danger)" }}
              aria-label="Delete candidate"
              title="Delete"
            >
              <Trash2 size={16} />
            </button>
            <button type="button" onClick={onClose} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {editing && <EditCandidate key={candidate.id} candidate={candidate} onDone={() => setEditing(false)} />}
          <a
            href={`/api/interviews/candidates/${candidate.id}/report`}
            className="ef-btn ef-btn-primary ef-btn-sm self-start"
          >
            <FileDown size={16} /> Download interview report (PDF)
          </a>
          {candidate.resumeDeletedAt ? (
            <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
              Resume ({candidate.resumeFileName}) deleted 60 days after the first round.
            </p>
          ) : (
            <a
              href={`/api/interviews/candidates/${candidate.id}/resume`}
              target="_blank"
              rel="noopener"
              className="ef-btn ef-btn-secondary ef-btn-sm self-start"
            >
              <FileText size={16} /> {candidate.resumeFileName}
            </a>
          )}
          {candidate.interviews.length === 0 && <p className="ef-small">No interviews yet.</p>}
          {candidate.interviews.map((interview) => (
            <InterviewCard key={interview.id} interview={interview} />
          ))}
          <AddInterview candidate={candidate} team={team} />
        </div>
      </div>
    </div>
  );
}

export function InterviewDashboard({
  candidates,
  team,
  initialOpenId,
}: {
  candidates: CandidateRow[];
  team: TeamMember[];
  initialOpenId: string | null;
}) {
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [query, setQuery] = useState("");
  const open = candidates.find((c) => c.id === openId) ?? null;
  const q = query.trim().toLowerCase();
  const shown = q
    ? candidates.filter((c) => c.name.toLowerCase().includes(q) || c.position.toLowerCase().includes(q))
    : candidates;

  return (
    <div className="flex flex-col gap-6">
      <NewCandidateForm team={team} />

      <Panel
        title="Candidates"
        flush
        actions={
          <input
            className="ef-input max-w-[220px]"
            placeholder="Search name or position"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search candidates"
          />
        }
      >
        {shown.length === 0 ? (
          <p className="ef-empty">{candidates.length === 0 ? "No candidates yet." : "No candidates match."}</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Position</th>
                <th>Interviews</th>
                <th>Status</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const status = candidateStatus(c.interviews);
                return (
                  <tr key={c.id} className="cursor-pointer" onClick={() => setOpenId(c.id)}>
                    <td>
                      <button type="button" className="font-semibold text-left" style={{ color: "var(--blue-500)" }} onClick={() => setOpenId(c.id)}>
                        {c.name}
                      </button>
                    </td>
                    <td>{c.position}</td>
                    <td>
                      {c.interviews.filter((i) => i.submittedAt).length} of {c.interviews.length} done
                    </td>
                    <td>
                      <span className={`ef-badge ${TONE_CLASS[status.tone]}`}>{status.label}</span>
                    </td>
                    <td className="whitespace-nowrap">
                      {new Date(c.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      {open && <CandidatePanel candidate={open} team={team} onClose={() => setOpenId(null)} />}
    </div>
  );
}
