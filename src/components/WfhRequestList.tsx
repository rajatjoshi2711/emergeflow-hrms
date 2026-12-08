"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { WfhRequestModel } from "@/generated/prisma/models/WfhRequest";
import { formatDate } from "@/lib/format";

const STATUS_BADGE: Record<string, string> = {
  pending: "ef-badge-warning",
  approved: "ef-badge-success",
  rejected: "ef-badge-danger",
  cancelled: "ef-badge-neutral",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/** Regular requests can be withdrawn while pending; menstrual ones while still upcoming. */
function canCancel(request: WfhRequestModel) {
  if (request.kind === "menstrual") {
    return request.status === "approved" && new Date(request.wfhDate).toISOString().slice(0, 10) >= todayIso();
  }
  return request.status === "pending";
}

/** The employee's own history. Only they see which days were menstrual WFH. */
export function WfhRequestList({ requests }: { requests: WfhRequestModel[] }) {
  const router = useRouter();
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function handleCancel(id: string) {
    setCancellingId(id);
    try {
      await fetch(`/api/wfh-requests/${id}/cancel`, { method: "POST" });
      router.refresh();
    } finally {
      setCancellingId(null);
    }
  }

  if (requests.length === 0) {
    return <p className="ef-empty">No work-from-home requests yet.</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Type</th>
          <th>Reason</th>
          <th>Status</th>
          <th>Requested</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {requests.map((request) => (
          <tr key={request.id}>
            <td className="whitespace-nowrap font-medium">{formatDate(request.wfhDate, true)}</td>
            <td className="whitespace-nowrap">
              {request.kind === "menstrual" ? <span className="ef-badge ef-badge-neutral">Menstrual</span> : "Regular"}
            </td>
            <td className="max-w-[280px] truncate" title={request.reason}>
              {request.kind === "menstrual" ? <span className="ef-caption">-</span> : request.reason}
            </td>
            <td>
              <span className={`ef-badge capitalize ${STATUS_BADGE[request.status]}`}>{request.status}</span>
            </td>
            <td className="ef-caption whitespace-nowrap">{formatDate(request.requestedAt)}</td>
            <td className="text-right">
              {canCancel(request) && (
                <button
                  onClick={() => handleCancel(request.id)}
                  disabled={cancellingId === request.id}
                  className="ef-btn ef-btn-secondary ef-btn-sm"
                >
                  {cancellingId === request.id ? "Cancelling..." : "Cancel"}
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
