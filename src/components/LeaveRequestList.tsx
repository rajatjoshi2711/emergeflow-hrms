"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LeaveRequestModel } from "@/generated/prisma/models/LeaveRequest";
import type { LeaveRequestDayModel } from "@/generated/prisma/models/LeaveRequestDay";
import type { LeaveTypeModel } from "@/generated/prisma/models/LeaveType";
import { LEAVE_LABEL, dayCount, formatDate, formatDateRange } from "@/lib/format";

type LeaveRequestWithDetails = LeaveRequestModel & {
  days: LeaveRequestDayModel[];
  leaveType: LeaveTypeModel;
};

const STATUS_BADGE: Record<string, string> = {
  pending: "ef-badge-warning",
  approved: "ef-badge-success",
  rejected: "ef-badge-danger",
  cancelled: "ef-badge-neutral",
};

export function LeaveRequestList({
  requests,
  emptyText = "No leave requests yet.",
}: {
  requests: LeaveRequestWithDetails[];
  emptyText?: string;
}) {
  const router = useRouter();
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function handleCancel(id: string) {
    setCancellingId(id);
    try {
      await fetch(`/api/leave-requests/${id}/cancel`, { method: "POST" });
      router.refresh();
    } finally {
      setCancellingId(null);
    }
  }

  if (requests.length === 0) {
    return <p className="ef-empty">{emptyText}</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Type</th>
          <th>Dates</th>
          <th>Days</th>
          <th>Status</th>
          <th>Reason</th>
          <th>Requested</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {requests.map((request) => (
          <tr key={request.id}>
            <td>
              <span>{LEAVE_LABEL[request.leaveType.code]}</span>
              {request.isRetroactive && <span className="ef-badge ef-badge-info ml-2">Retroactive</span>}
            </td>
            <td className="whitespace-nowrap">{formatDateRange(request.days)}</td>
            <td>{dayCount(request.days)}</td>
            <td>
              <span className={`ef-badge capitalize ${STATUS_BADGE[request.status]}`}>{request.status}</span>
            </td>
            <td className="max-w-[220px] truncate" title={request.reason ?? undefined}>
              {request.reason ?? <span className="ef-caption">-</span>}
            </td>
            <td className="ef-caption whitespace-nowrap">{formatDate(request.requestedAt)}</td>
            <td className="text-right">
              {request.status === "pending" && (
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
