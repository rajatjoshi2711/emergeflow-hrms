// Shared interview rules. No IO, so it can be used by server routes and client forms.

export const MAX_ROUND = 5;
/** Resumes are deleted this many days after the candidate's first round. */
export const RESUME_RETENTION_DAYS = 60;
export const MAX_RESUME_BYTES = 4 * 1024 * 1024;
export const RESUME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const MAX_NAME_LENGTH = 150;
export const MAX_FEEDBACK_LENGTH = 5000;

export const RESULT_LABEL = { select: "Select", reject: "Reject", backup: "Backup" } as const;
export type InterviewResultCode = keyof typeof RESULT_LABEL;

const INDIA_OFFSET_MINUTES = 330;

/** "2027-01-15T14:30" typed in India time (a datetime-local input) to the instant it means. */
export function parseIndiaDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [y, mo, d, h, mi] = match.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi) - INDIA_OFFSET_MINUTES * 60_000);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** An interview time as people in India read it, for example "15 January 2027, 2:30 pm IST". */
export function formatInterviewTime(date: Date | string): string {
  const d = new Date(date);
  const day = d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
  return `${day}, ${time} IST`;
}

export function interviewLink(interviewId: string): string {
  return `/interview/${interviewId}`;
}

/** Where a candidate stands, from their interviews. */
export function candidateStatus(
  interviews: { round: number; submittedAt: Date | string | null; result: InterviewResultCode | null; scheduledAt: Date | string }[]
): { label: string; tone: "info" | "warning" | "success" | "danger" | "neutral" } {
  if (interviews.length === 0) return { label: "No interviews", tone: "neutral" };
  const pending = interviews.filter((i) => !i.submittedAt);
  if (pending.length > 0) {
    const next = pending.reduce((a, b) => (a.round <= b.round ? a : b));
    return { label: `Round ${next.round} awaiting feedback`, tone: "warning" };
  }
  const latest = interviews.reduce((a, b) =>
    new Date(a.submittedAt!).getTime() >= new Date(b.submittedAt!).getTime() ? a : b
  );
  const result = latest.result ?? "backup";
  return {
    label: `Round ${latest.round}: ${RESULT_LABEL[result]}`,
    tone: result === "select" ? "success" : result === "reject" ? "danger" : "info",
  };
}
