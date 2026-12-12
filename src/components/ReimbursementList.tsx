import { formatAmount, formatDate } from "@/lib/format";

export type ClaimRow = {
  id: string;
  expenseDate: Date;
  amount: { toString(): string };
  details: string;
  physicalReceipt: boolean;
  status: string;
  estimatedSettlementDate: Date;
  submittedAt: Date;
  decidedAt: Date | null;
  rejectionReason?: string | null;
  proof: { fileName: string } | null;
  employee?: { name: string; employeeCode: string };
  decidedBy?: { name: string } | null;
};

export function ProofCell({ claim }: { claim: ClaimRow }) {
  if (claim.proof) {
    return (
      <a href={`/api/reimbursements/${claim.id}/proof`} target="_blank" rel="noopener noreferrer" className="font-medium underline" style={{ color: "var(--blue-500)" }}>
        View proof
      </a>
    );
  }
  return <span className="ef-caption">Physical receipt</span>;
}

export function StatusCell({ claim }: { claim: ClaimRow }) {
  if (claim.status === "rejected") {
    return (
      <div className="max-w-[260px] whitespace-normal">
        <span className="ef-badge ef-badge-danger">Rejected</span>
        {claim.decidedAt && <div className="ef-caption mt-1">{formatDate(claim.decidedAt)}</div>}
        {claim.rejectionReason && <div className="ef-caption mt-1">Reason: {claim.rejectionReason}</div>}
      </div>
    );
  }
  return claim.status === "settled" ? (
    <div>
      <span className="ef-badge ef-badge-success">Settled</span>
      {claim.decidedAt && <div className="ef-caption mt-1">{formatDate(claim.decidedAt)}</div>}
    </div>
  ) : (
    <div>
      <span className="ef-badge ef-badge-warning">Awaiting settlement</span>
      <div className="ef-caption mt-1">Expected {formatDate(claim.estimatedSettlementDate)}</div>
    </div>
  );
}

/** A person's own claims. */
export function ReimbursementList({ claims }: { claims: ClaimRow[] }) {
  if (claims.length === 0) {
    return <p className="ef-empty">No reimbursement claims yet.</p>;
  }
  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Expense date</th>
          <th>Amount</th>
          <th>Details</th>
          <th>Proof</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {claims.map((claim) => (
          <tr key={claim.id}>
            <td className="whitespace-nowrap">{formatDate(claim.expenseDate)}</td>
            <td className="whitespace-nowrap font-medium">{formatAmount(claim.amount)}</td>
            <td className="max-w-[280px] truncate" title={claim.details}>
              {claim.details}
            </td>
            <td className="whitespace-nowrap">
              <ProofCell claim={claim} />
            </td>
            <td className="whitespace-nowrap">
              <StatusCell claim={claim} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
