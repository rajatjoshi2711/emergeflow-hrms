"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ALLOWED_PROOF_TYPES, MAX_PROOF_BYTES } from "@/lib/reimbursement-rules";

export function ReimbursementForm() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [expenseDate, setExpenseDate] = useState("");
  const [amount, setAmount] = useState("");
  const [details, setDetails] = useState("");
  const [physicalReceipt, setPhysicalReceipt] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const now = new Date();
  const todayIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);

  function pickFile(picked: File | null) {
    setError(null);
    if (picked && !ALLOWED_PROOF_TYPES.includes(picked.type)) {
      setError("The proof must be a PDF or an image (JPG, PNG, WebP or HEIC).");
      picked = null;
    } else if (picked && picked.size > MAX_PROOF_BYTES) {
      setError("The proof must be 4 MB or smaller.");
      picked = null;
    }
    setFile(picked);
    if (!picked && fileInput.current) fileInput.current.value = "";
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setEstimate(null);

    if (!expenseDate || !amount.trim() || !details.trim()) {
      setError("Fill in the date, amount and transaction details.");
      return;
    }
    if (!file && !physicalReceipt) {
      setError("Upload a proof of purchase, or tick that the physical receipt went to accounts.");
      return;
    }

    const form = new FormData();
    form.set("expenseDate", expenseDate);
    form.set("amount", amount.trim());
    form.set("details", details.trim());
    form.set("physicalReceipt", String(physicalReceipt));
    if (file) form.set("proof", file);

    setSubmitting(true);
    try {
      const response = await fetch("/api/reimbursements", { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Could not submit the claim.");
        return;
      }
      setEstimate(data.estimatedSettlementDate);
      setExpenseDate("");
      setAmount("");
      setDetails("");
      setPhysicalReceipt(false);
      pickFile(null);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {estimate && (
        <div
          className="ef-small rounded-[var(--radius-card)] border p-3"
          style={{ background: "var(--success-soft)", borderColor: "var(--green-200)" }}
          role="status"
        >
          <p className="font-semibold">Claim submitted.</p>
          <p>Estimated reimbursement date: {estimate}</p>
        </div>
      )}

      <label className="ef-label">
        Date of expense
        <input
          type="date"
          required
          max={todayIso}
          value={expenseDate}
          onChange={(e) => setExpenseDate(e.target.value)}
          className="ef-input"
        />
      </label>

      <label className="ef-label">
        Amount spent (₹)
        <input
          type="number"
          required
          min="0.01"
          step="0.01"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="ef-input"
        />
      </label>

      <label className="ef-label">
        Transaction details
        <textarea
          required
          rows={3}
          maxLength={1000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          className="ef-input"
          placeholder="What it was for, the vendor, and any reference or UPI ID"
        />
      </label>

      <label className="ef-label">
        Proof of purchase {physicalReceipt && <span className="ef-caption">Optional</span>}
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,image/*"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          className="ef-input"
        />
        <span className="ef-caption">PDF or image, up to 4 MB.</span>
      </label>

      <label className="ef-small flex items-start gap-2">
        <input
          type="checkbox"
          checked={physicalReceipt}
          onChange={(e) => setPhysicalReceipt(e.target.checked)}
          className="mt-1"
        />
        <span>I have submitted the physical receipt to the accounts department.</span>
      </label>

      {error && (
        <p className="ef-small" style={{ color: "var(--danger)" }} role="alert">
          {error}
        </p>
      )}

      <button type="submit" disabled={submitting} className="ef-btn ef-btn-primary self-start">
        {submitting ? "Submitting..." : "Submit claim"}
      </button>

      <p className="ef-caption">
        Claims are settled on the 15th and the last day of each month. If that day is a weekend or fixed holiday,
        the 15th moves to the next working day and the month end moves to the last working day.
      </p>
    </form>
  );
}
