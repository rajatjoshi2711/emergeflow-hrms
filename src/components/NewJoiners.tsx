"use client";

import { useEffect, useState } from "react";
import { Check, Circle, X } from "lucide-react";
import { formatDate } from "@/lib/format";
import { JOINING_CHECKLIST } from "@/lib/joining-checklist";
import { Panel } from "@/components/shell/PageHeader";

export type JoinerRow = {
  id: string;
  name: string;
  employeeCode: string;
  joinDate: string;
  onboarded: boolean;
  completedAt: string | null;
  /** Step key to when it was ticked. */
  done: Record<string, string>;
};

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function doneCount(joiner: JoinerRow) {
  return JOINING_CHECKLIST.filter((s) => joiner.done[s.key]).length;
}

function statusOf(joiner: JoinerRow) {
  if (joiner.completedAt) return { label: "Completed", badge: "ef-badge-success" };
  if (!joiner.onboarded) return { label: "Onboarding form due", badge: "ef-badge-neutral" };
  if (doneCount(joiner) === 0) return { label: "Not started", badge: "ef-badge-warning" };
  return { label: "In progress", badge: "ef-badge-info" };
}

function JoinerPanel({ joiner, onClose }: { joiner: JoinerRow; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="joiner-title">
      <div className="absolute inset-0" style={{ background: "rgba(15, 23, 42, 0.35)" }} onClick={onClose} />
      <div className="relative flex h-full w-full max-w-xl flex-col bg-white" style={{ boxShadow: "var(--shadow-lg)" }}>
        <div className="flex items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--border)" }}>
          <div>
            <h2 id="joiner-title" className="ef-panel-title">
              {joiner.name}
            </h2>
            <p className="ef-caption">
              {doneCount(joiner)} of {JOINING_CHECKLIST.length} done
              {joiner.completedAt ? `. Finished ${formatWhen(joiner.completedAt)}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="ef-btn ef-btn-text ef-btn-sm" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <ol className="flex-1 overflow-y-auto px-5">
          {JOINING_CHECKLIST.map((step, i) => {
            const at = joiner.done[step.key];
            return (
              <li key={step.key} className="flex items-start gap-3 border-b py-3" style={{ borderColor: "var(--border)" }}>
                {at ? (
                  <Check size={18} className="mt-0.5 shrink-0" style={{ color: "var(--green-600)" }} aria-label="Done" />
                ) : (
                  <Circle size={18} className="mt-0.5 shrink-0" style={{ color: "var(--neutral-300)" }} aria-label="Not done" />
                )}
                <div>
                  <p className="ef-small">
                    {i + 1}. {step.text}
                    {step.optional && <span className="ef-badge ef-badge-neutral ml-2">Optional</span>}
                  </p>
                  <p className="ef-caption" style={{ color: "var(--text-secondary)" }}>
                    {at ? formatWhen(at) : step.optional && joiner.completedAt ? "Skipped" : "Not done yet"}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function NewJoiners({ joiners }: { joiners: JoinerRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = joiners.find((j) => j.id === openId);

  return (
    <>
      <Panel title="Checklist progress" flush>
        {joiners.length === 0 ? (
          <p className="ef-empty">Nobody has been added as a new employee yet. Tick the box when you create their account on People.</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Joining date</th>
                <th>Progress</th>
                <th>Status</th>
                <th>Finished</th>
              </tr>
            </thead>
            <tbody>
              {joiners.map((j) => {
                const status = statusOf(j);
                return (
                  <tr key={j.id} className="cursor-pointer" onClick={() => setOpenId(j.id)}>
                    <td>
                      <button type="button" className="text-left font-semibold" style={{ color: "var(--blue-500)" }}>
                        {j.name}
                      </button>{" "}
                      <span className="ef-caption">{j.employeeCode}</span>
                    </td>
                    <td className="whitespace-nowrap">{formatDate(j.joinDate)}</td>
                    <td className="whitespace-nowrap">
                      {doneCount(j)} of {JOINING_CHECKLIST.length}
                    </td>
                    <td>
                      <span className={`ef-badge ${status.badge}`}>{status.label}</span>
                    </td>
                    <td className="whitespace-nowrap">{j.completedAt ? formatWhen(j.completedAt) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>
      {open && <JoinerPanel joiner={open} onClose={() => setOpenId(null)} />}
    </>
  );
}
