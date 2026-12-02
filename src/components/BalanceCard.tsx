import type { LeaveBalanceSummary } from "@/lib/leave";

export function BalanceCard({
  label,
  balance,
  cadence,
}: {
  label: string;
  balance: LeaveBalanceSummary;
  /** How this balance is topped up, e.g. "2 every quarter". */
  cadence?: string;
}) {
  return (
    <div className="ef-panel p-5">
      <p className="ef-small font-medium" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p className="mt-2 flex items-baseline gap-2">
        <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 36, lineHeight: 1 }}>
          {balance.available}
        </span>
        <span className="ef-small" style={{ color: "var(--text-secondary)" }}>
          days available
        </span>
      </p>
      <dl className="ef-caption mt-4 grid grid-cols-3 gap-2 border-t pt-3" style={{ borderColor: "var(--border-subtle)" }}>
        <div>
          <dt>Credited</dt>
          <dd className="ef-small font-semibold" style={{ color: "var(--text-primary)" }}>{balance.creditedTotal}</dd>
        </div>
        <div>
          <dt>Used</dt>
          <dd className="ef-small font-semibold" style={{ color: "var(--text-primary)" }}>{balance.used}</dd>
        </div>
        <div>
          <dt>Pending</dt>
          <dd className="ef-small font-semibold" style={{ color: "var(--text-primary)" }}>{balance.pending}</dd>
        </div>
      </dl>
      {cadence && <p className="ef-caption mt-3">{cadence}</p>}
    </div>
  );
}
