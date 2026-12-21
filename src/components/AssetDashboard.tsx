"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ASSET_LABEL, ASSET_TYPES, MAX_ASSET_TEXT, MAX_SPECS_LENGTH, type AssetTypeCode } from "@/lib/assets";
import { formatAmount, formatDate } from "@/lib/format";
import { Panel } from "@/components/shell/PageHeader";

export type AssetRow = {
  id: string;
  type: AssetTypeCode;
  company: string;
  assetCode: string;
  modelSpecs: string | null;
  issuedOn: string | null;
  vendorName: string | null;
  cost: string | null;
  costPlusGst: boolean;
  employee: { name: string; employeeCode: string };
};

type EmployeeOption = { id: string; name: string; employeeCode: string };

function AddAssetForm({ type, employees }: { type: AssetTypeCode; employees: EmployeeOption[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const label = ASSET_LABEL[type];

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body: Record<string, unknown> = Object.fromEntries(data);
    body.type = type;
    if (type === "laptop") body.costPlusGst = data.get("costPlusGst") === "on";
    setError(null);
    setSaved(false);
    setSubmitting(true);
    try {
      const response = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? "Something went wrong. Try again.");
        return;
      }
      form.reset();
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel title={`Add a ${label.toLowerCase()}`}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="ef-label">
            Employee
            <select name="employeeId" className="ef-input" defaultValue="" required>
              <option value="" disabled>
                Choose someone
              </option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.employeeCode})
                </option>
              ))}
            </select>
          </label>
          <label className="ef-label">
            {label} company
            <input name="company" className="ef-input" maxLength={MAX_ASSET_TEXT} placeholder={type === "laptop" ? "For example, Lenovo" : type === "monitor" ? "For example, Dell" : "For example, Logitech"} required />
          </label>
          <label className="ef-label">
            {label} ID
            <input name="assetCode" className="ef-input" maxLength={MAX_ASSET_TEXT} placeholder={`For example, ${type === "laptop" ? "LAP" : type === "monitor" ? "MON" : "MOU"}-001`} required />
          </label>
        </div>

        {type === "laptop" && (
          <>
            <label className="ef-label">
              Model and specs
              <textarea
                name="modelSpecs"
                className="ef-input"
                rows={2}
                maxLength={MAX_SPECS_LENGTH}
                placeholder="For example, ThinkPad E14 Gen 5, i5-1335U, 16 GB RAM, 512 GB SSD"
                required
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="ef-label">
                Date issued
                <input name="issuedOn" type="date" className="ef-input" required />
              </label>
              <label className="ef-label">
                Vendor name
                <input name="vendorName" className="ef-input" maxLength={MAX_ASSET_TEXT} required />
              </label>
              <div className="flex flex-col gap-2">
                <label className="ef-label">
                  Cost (₹)
                  <input name="cost" type="number" min="0" step="0.01" inputMode="decimal" className="ef-input" required />
                </label>
                <label className="ef-small flex items-center gap-2">
                  <input name="costPlusGst" type="checkbox" /> + GST
                </label>
              </div>
            </div>
          </>
        )}

        {error && (
          <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
        {saved && (
          <p className="ef-small" role="status" style={{ color: "var(--green-700)" }}>
            {label} added.
          </p>
        )}
        <button type="submit" className="ef-btn ef-btn-primary self-start" disabled={submitting}>
          {submitting ? "Adding..." : `Add ${label.toLowerCase()}`}
        </button>
      </form>
    </Panel>
  );
}

function ReturnButton({ asset }: { asset: AssetRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="ef-btn ef-btn-secondary ef-btn-sm"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm(`Mark ${ASSET_LABEL[asset.type].toLowerCase()} ${asset.assetCode} as returned by ${asset.employee.name}?`)) return;
        setBusy(true);
        const response = await fetch(`/api/assets/${asset.id}/return`, { method: "POST" });
        setBusy(false);
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          window.alert(data.error ?? "Could not mark it returned.");
          return;
        }
        router.refresh();
      }}
    >
      Return
    </button>
  );
}

export function AssetDashboard({ assets, employees }: { assets: AssetRow[]; employees: EmployeeOption[] }) {
  const [tab, setTab] = useState<AssetTypeCode>("laptop");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const ofType = assets.filter((a) => a.type === tab);
  const shown = q
    ? ofType.filter((a) => [a.employee.name, a.employee.employeeCode, a.company, a.assetCode, a.modelSpecs ?? "", a.vendorName ?? ""].some((v) => v.toLowerCase().includes(q)))
    : ofType;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-1 overflow-x-auto border-b" style={{ borderColor: "var(--border)" }} role="tablist">
        {ASSET_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className="ef-small -mb-px whitespace-nowrap border-b-2 px-3 pb-3 font-semibold"
            style={{
              borderColor: tab === t ? "var(--blue-500)" : "transparent",
              color: tab === t ? "var(--blue-500)" : "var(--text-secondary)",
            }}
          >
            {ASSET_LABEL[t]}s ({assets.filter((a) => a.type === t).length})
          </button>
        ))}
      </div>

      <AddAssetForm key={tab} type={tab} employees={employees} />

      <Panel
        title={`${ASSET_LABEL[tab]}s issued`}
        flush
        actions={
          <input
            className="ef-input max-w-[220px]"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={`Search ${ASSET_LABEL[tab].toLowerCase()}s`}
          />
        }
      >
        {shown.length === 0 ? (
          <p className="ef-empty">{ofType.length === 0 ? `No ${ASSET_LABEL[tab].toLowerCase()}s issued.` : "Nothing matches."}</p>
        ) : (
          <table className="ef-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Company</th>
                <th>{ASSET_LABEL[tab]} ID</th>
                {tab === "laptop" && (
                  <>
                    <th>Model and specs</th>
                    <th>Issued</th>
                    <th>Vendor</th>
                    <th>Cost</th>
                  </>
                )}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span className="font-medium">{a.employee.name}</span>{" "}
                    <span className="ef-caption">{a.employee.employeeCode}</span>
                  </td>
                  <td>{a.company}</td>
                  <td className="whitespace-nowrap">{a.assetCode}</td>
                  {tab === "laptop" && (
                    <>
                      <td className="min-w-[200px] whitespace-pre-wrap">{a.modelSpecs}</td>
                      <td className="whitespace-nowrap">{a.issuedOn ? formatDate(a.issuedOn) : ""}</td>
                      <td>{a.vendorName}</td>
                      <td className="whitespace-nowrap">
                        {a.cost ? formatAmount(a.cost) : ""}
                        {a.costPlusGst && <span className="ef-caption"> + GST</span>}
                      </td>
                    </>
                  )}
                  <td>
                    <ReturnButton asset={a} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
