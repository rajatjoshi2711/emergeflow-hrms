"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatAmount, formatDate } from "@/lib/format";
import { ProofCell, StatusCell, type ClaimRow } from "@/components/ReimbursementList";

/** Every claim in the company: live ones to settle, and past settled ones. */
export function AdminReimbursementDashboard({ live, past }: { live: ClaimRow[]; past: ClaimRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"live" | "past">("live");
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function settle(claim: ClaimRow) {
    const who = claim.employee ? `${claim.employee.name}'s` : "this";
    if (!window.confirm(`Mark ${who} claim of ${formatAmount(claim.amount)} as settled? Only do this once it has been paid.`)) {
      return;
    }
    setActingId(claim.id);
    setError(null);
    try {
      const response = await fetch(`/api/reimbursements/${claim.id}/settle`, { method: "POST" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "Could not settle the claim.");
        return;
      }
      router.refresh();
    } finally {
      setActingId(null);
    }
  }

  async function reject(claim: ClaimRow) {
    const who = claim.employee ? `${claim.employee.name}'s` : "this";
    const reason = window.prompt(`Reject ${who} claim of ${formatAmount(claim.amount)}? Give a reason; the employee will see it.`);
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A reason is needed to reject a claim.");
      return;
    }
    setActingId(claim.id);
    setError(null);
    try {
      const response = await fetch(`/api/reimbursements/${claim.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "Could not reject the claim.");
        return;
      }
      router.refresh();
    } finally {
      setActingId(null);
    }
  }

  const [exported, setExported] = useState(false);

  /** Copies every live claim to the clipboard as plain text. */
  async function exportLive() {
    setError(null);
    const total = live.reduce((sum, c) => sum + Number(c.amount.toString()), 0);
    const lines = [
      `Live reimbursement claims: ${live.length}, total ${formatAmount(total)}`,
      `Exported on ${formatDate(new Date())}`,
      "",
      ...live.flatMap((claim, index) => [
        `${index + 1}. ${claim.employee?.name ?? ""} (${claim.employee?.employeeCode ?? ""})`,
        `   Expense date: ${formatDate(claim.expenseDate)}`,
        `   Amount: ${formatAmount(claim.amount)}`,
        `   Details: ${claim.details.replace(/\s+/g, " ")}`,
        `   Proof: ${
          claim.proof
            ? `${window.location.origin}/api/reimbursements/${claim.id}/proof`
            : "Physical receipt submitted to accounts"
        }`,
        `   Submitted: ${formatDate(claim.submittedAt)}`,
        `   Expected settlement: ${formatDate(claim.estimatedSettlementDate)}`,
        "",
      ]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n").trimEnd());
      setExported(true);
      setTimeout(() => setExported(false), 4000);
    } catch {
      setError("Could not copy to the clipboard. Check your browser's clipboard permission.");
    }
  }

  const rows = tab === "live" ? live : past;

  return (
    <div>
      <div className="flex items-end justify-between gap-2 border-b px-5 pt-4" style={{ borderColor: "var(--border)" }}>
      <div className="flex gap-2" role="tablist">
        {(["live", "past"] as const).map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className="ef-small -mb-px whitespace-nowrap border-b-2 px-3 pb-3 font-semibold"
            style={{
              borderColor: tab === key ? "var(--blue-500)" : "transparent",
              color: tab === key ? "var(--blue-500)" : "var(--text-secondary)",
            }}
          >
            {key === "live" ? `Live (${live.length})` : `Past (${past.length})`}
          </button>
        ))}
      </div>
        <button
          onClick={exportLive}
          disabled={live.length === 0}
          className="ef-btn ef-btn-secondary ef-btn-sm mb-2"
          title="Copy all live claims to the clipboard as plain text"
        >
          {exported ? `Copied ${live.length} claim${live.length === 1 ? "" : "s"}` : "Export live claims"}
        </button>
      </div>

      {error && (
        <p className="ef-small px-5 pt-4" style={{ color: "var(--danger)" }} role="alert">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="ef-empty">{tab === "live" ? "No claims waiting to be settled." : "No settled or rejected claims yet."}</p>
      ) : (
        <table className="ef-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Expense date</th>
              <th>Amount</th>
              <th>Details</th>
              <th>Proof</th>
              <th>Submitted</th>
              <th>Status</th>
              {tab === "live" && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((claim) => (
              <tr key={claim.id}>
                <td>
                  <div className="font-medium">{claim.employee?.name}</div>
                  <div className="ef-caption">{claim.employee?.employeeCode}</div>
                </td>
                <td className="whitespace-nowrap">{formatDate(claim.expenseDate)}</td>
                <td className="whitespace-nowrap font-medium">{formatAmount(claim.amount)}</td>
                <td className="max-w-[240px] truncate" title={claim.details}>
                  {claim.details}
                </td>
                <td className="whitespace-nowrap">
                  <ProofCell claim={claim} />
                </td>
                <td className="ef-caption whitespace-nowrap">{formatDate(claim.submittedAt)}</td>
                <td className="whitespace-nowrap">
                  <StatusCell claim={claim} />
                  {claim.decidedBy && <div className="ef-caption">by {claim.decidedBy.name}</div>}
                </td>
                {tab === "live" && (
                  <td className="whitespace-nowrap text-right">
                    <button
                      onClick={() => reject(claim)}
                      disabled={actingId === claim.id}
                      className="ef-btn ef-btn-secondary ef-btn-sm mr-2"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => settle(claim)}
                      disabled={actingId === claim.id}
                      className="ef-btn ef-btn-primary ef-btn-sm"
                    >
                      {actingId === claim.id ? "Saving..." : "Settle"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
