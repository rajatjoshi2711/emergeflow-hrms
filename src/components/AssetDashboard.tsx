"use client";

import { useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ASSET_LABEL,
  ASSET_TYPES,
  MAX_ASSET_TEXT,
  MAX_NOTE_LENGTH,
  MAX_SPECS_LENGTH,
  type AssetTypeCode,
} from "@/lib/assets";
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
  note: string | null;
  employee: { id: string; name: string; employeeCode: string };
};

type EmployeeOption = { id: string; name: string; employeeCode: string };

/** Add form, or with `asset` the edit form for that asset. */
function AssetForm({
  type,
  employees,
  asset,
  onDone,
}: {
  type: AssetTypeCode;
  employees: EmployeeOption[];
  asset?: AssetRow;
  onDone?: () => void;
}) {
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
      const response = await fetch(
        asset ? `/api/assets/${asset.id}` : "/api/assets",
        {
          method: asset ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? "Something went wrong. Try again.");
        return;
      }
      router.refresh();
      if (asset) {
        onDone?.();
        return;
      }
      form.reset();
      setSaved(true);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // The edit drawer is narrow, so its fields stack.
  const grid = asset ? "grid gap-3" : "grid gap-3 sm:grid-cols-3";

  const form = (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className={grid}>
        <label className="ef-label">
          Employee
          <select
            name="employeeId"
            className="ef-input"
            defaultValue={asset?.employee.id ?? ""}
            required
          >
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
          <input
            name="company"
            className="ef-input"
            defaultValue={asset?.company}
            maxLength={MAX_ASSET_TEXT}
            placeholder={
              type === "laptop"
                ? "For example, Lenovo"
                : type === "monitor"
                  ? "For example, Dell"
                  : "For example, Logitech"
            }
            required
          />
        </label>
        <label className="ef-label">
          {label} ID
          <input
            name="assetCode"
            className="ef-input"
            defaultValue={asset?.assetCode}
            maxLength={MAX_ASSET_TEXT}
            placeholder={`For example, ${type === "laptop" ? "LAP" : type === "monitor" ? "MON" : "MOU"}-001`}
            required
          />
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
              defaultValue={asset?.modelSpecs ?? undefined}
              maxLength={MAX_SPECS_LENGTH}
              placeholder="For example, ThinkPad E14 Gen 5, i5-1335U, 16 GB RAM, 512 GB SSD"
              required
            />
          </label>
          <div className={grid}>
            <label className="ef-label">
              Date issued
              <input
                name="issuedOn"
                type="date"
                className="ef-input"
                defaultValue={asset?.issuedOn ?? undefined}
                required
              />
            </label>
            <label className="ef-label">
              Vendor name
              <input
                name="vendorName"
                className="ef-input"
                defaultValue={asset?.vendorName ?? undefined}
                maxLength={MAX_ASSET_TEXT}
                required
              />
            </label>
            <div className="flex flex-col gap-2">
              <label className="ef-label">
                Cost (₹)
                <input
                  name="cost"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className="ef-input"
                  defaultValue={asset?.cost ?? undefined}
                  required
                />
              </label>
              <label className="ef-small flex items-center gap-2">
                <input
                  name="costPlusGst"
                  type="checkbox"
                  defaultChecked={asset?.costPlusGst}
                />{" "}
                + GST
              </label>
            </div>
          </div>
        </>
      )}

      <label className="ef-label">
        <span>
          Note<span className="ef-caption"> (optional)</span>
        </span>
        <textarea
          name="note"
          className="ef-input"
          rows={2}
          defaultValue={asset?.note ?? undefined}
          maxLength={MAX_NOTE_LENGTH}
          placeholder="For example, charger and bag included"
        />
      </label>

      {error && (
        <p className="ef-small" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {saved && (
        <p
          className="ef-small"
          role="status"
          style={{ color: "var(--green-700)" }}
        >
          {label} added.
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          className="ef-btn ef-btn-primary"
          disabled={submitting}
        >
          {asset
            ? submitting
              ? "Saving..."
              : "Save changes"
            : submitting
              ? "Adding..."
              : `Add ${label.toLowerCase()}`}
        </button>
        {asset && (
          <button
            type="button"
            className="ef-btn ef-btn-secondary"
            onClick={onDone}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );

  return asset ? (
    form
  ) : (
    <Panel title={`Add a ${label.toLowerCase()}`}>{form}</Panel>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="border-b py-3" style={{ borderColor: "var(--border)" }}>
      <dt className="ef-caption" style={{ color: "var(--text-secondary)" }}>
        {label}
      </dt>
      <dd className="ef-small mt-0.5 whitespace-pre-wrap break-words">
        {value || "-"}
      </dd>
    </div>
  );
}

function costText(asset: AssetRow): string {
  if (!asset.cost) return "";
  return `${formatAmount(asset.cost)}${asset.costPlusGst ? " + GST" : ""}`;
}

/** "04 September 2026" as "04 Sep 2026", so it fits its column. */
function shortDate(date: string): string {
  return formatDate(date).replace(/([A-Za-z]{3})[a-z]+/, "$1");
}

/** Everything about one asset, with Edit and Return. */
function AssetDrawer({
  asset,
  employees,
  onClose,
}: {
  asset: AssetRow;
  employees: EmployeeOption[];
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const label = ASSET_LABEL[asset.type];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-title"
    >
      <div
        className="absolute inset-0"
        style={{ background: "rgba(15, 23, 42, 0.35)" }}
        onClick={onClose}
      />
      <div
        className="relative flex h-full w-full max-w-md flex-col bg-white"
        style={{ boxShadow: "var(--shadow-lg)" }}
      >
        <div
          className="flex items-start justify-between gap-4 border-b p-5"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="min-w-0">
            <h2 id="asset-title" className="ef-panel-title break-words">
              {editing ? "Edit " : ""}
              {editing ? label.toLowerCase() : label} {asset.assetCode}
            </h2>
            <p className="ef-caption">Issued to {asset.employee.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ef-btn ef-btn-text ef-btn-sm"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        {editing ? (
          <div className="flex-1 overflow-y-auto p-5">
            <AssetForm
              type={asset.type}
              employees={employees}
              asset={asset}
              onDone={() => setEditing(false)}
            />
          </div>
        ) : (
          <>
            <dl className="flex-1 overflow-y-auto px-5 py-2">
              <Detail
                label="Employee"
                value={`${asset.employee.name} (${asset.employee.employeeCode})`}
              />
              <Detail label="Company" value={asset.company} />
              <Detail label={`${label} ID`} value={asset.assetCode} />
              {asset.type === "laptop" && (
                <>
                  <Detail label="Model and specs" value={asset.modelSpecs} />
                  <Detail
                    label="Date issued"
                    value={asset.issuedOn && formatDate(asset.issuedOn)}
                  />
                  <Detail label="Vendor" value={asset.vendorName} />
                  <Detail label="Cost" value={costText(asset)} />
                </>
              )}
              <Detail label="Note" value={asset.note} />
            </dl>
            <div
              className="flex gap-2 border-t p-5"
              style={{ borderColor: "var(--border)" }}
            >
              <button
                type="button"
                className="ef-btn ef-btn-primary ef-btn-sm"
                onClick={() => setEditing(true)}
              >
                <Pencil size={14} /> Edit
              </button>
              <ReturnButton asset={asset} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** One line per cell (two on phones); the rest is in the side panel. */
function Cell({ children }: { children: React.ReactNode }) {
  return (
    <span className="line-clamp-2 sm:line-clamp-1 sm:break-all">
      {children}
    </span>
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
        if (
          !window.confirm(
            `Mark ${ASSET_LABEL[asset.type].toLowerCase()} ${asset.assetCode} as returned by ${asset.employee.name}?`,
          )
        )
          return;
        setBusy(true);
        const response = await fetch(`/api/assets/${asset.id}/return`, {
          method: "POST",
        });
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

export function AssetDashboard({
  assets,
  employees,
}: {
  assets: AssetRow[];
  employees: EmployeeOption[];
}) {
  const [tab, setTab] = useState<AssetTypeCode>("laptop");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // Looked up each time, so the panel shows saved edits and closes once returned.
  const open = assets.find((a) => a.id === openId);
  const q = query.trim().toLowerCase();
  const ofType = assets.filter((a) => a.type === tab);
  const shown = q
    ? ofType.filter((a) =>
        [
          a.employee.name,
          a.employee.employeeCode,
          a.company,
          a.assetCode,
          a.modelSpecs ?? "",
          a.vendorName ?? "",
          a.note ?? "",
        ].some((v) => v.toLowerCase().includes(q)),
      )
    : ofType;

  return (
    <div className="flex flex-col gap-6">
      <div
        className="flex gap-1 overflow-x-auto overflow-y-hidden border-b"
        style={{ borderColor: "var(--border)" }}
        role="tablist"
      >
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

      <AssetForm key={tab} type={tab} employees={employees} />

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
          <p className="ef-empty">
            {ofType.length === 0
              ? `No ${ASSET_LABEL[tab].toLowerCase()}s issued.`
              : "Nothing matches."}
          </p>
        ) : (
          <table className="ef-table ef-table-fit">
            <thead>
              <tr>
                <th className={tab === "laptop" ? "w-[18%]" : "w-[25%]"}>
                  Employee
                </th>
                <th className={tab === "laptop" ? "w-[11%]" : "w-[20%]"}>
                  Company
                </th>
                <th className={tab === "laptop" ? "w-[150px]" : "w-[20%]"}>
                  {ASSET_LABEL[tab]} ID
                </th>
                {tab === "laptop" ? (
                  <>
                    <th>Model and specs</th>
                    <th className="w-[120px] max-xl:hidden">Issued</th>
                    <th className="w-[12%] max-xl:hidden">Vendor</th>
                    <th className="w-[165px] max-md:hidden">Cost</th>
                  </>
                ) : (
                  <th>Note</th>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr
                  key={a.id}
                  className="cursor-pointer"
                  onClick={() => setOpenId(a.id)}
                >
                  <td>
                    <button
                      type="button"
                      className="block w-full truncate text-right font-semibold sm:text-left"
                      style={{ color: "var(--blue-500)" }}
                      title={a.employee.name}
                    >
                      {a.employee.name}
                    </button>
                  </td>
                  <td>
                    <Cell>{a.company}</Cell>
                  </td>
                  <td>
                    <Cell>{a.assetCode}</Cell>
                  </td>
                  {tab === "laptop" ? (
                    <>
                      <td>
                        <Cell>{a.modelSpecs}</Cell>
                      </td>
                      <td className="max-xl:hidden">
                        <Cell>{a.issuedOn && shortDate(a.issuedOn)}</Cell>
                      </td>
                      <td className="max-xl:hidden">
                        <Cell>{a.vendorName}</Cell>
                      </td>
                      <td className="max-md:hidden">
                        <Cell>{costText(a)}</Cell>
                      </td>
                    </>
                  ) : (
                    <td>
                      <Cell>{a.note || "-"}</Cell>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      {open && (
        <AssetDrawer
          key={open.id}
          asset={open}
          employees={employees}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
