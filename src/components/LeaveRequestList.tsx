"use client";

import { todayInIndia } from "@/lib/today";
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

  // Approved leave can be withdrawn until its first day (India time, like the server).
  const todayMs = todayInIndia().getTime();
  const canWithdraw = (request: LeaveRequestWithDetails) =>
    request.status === "pending" ||
    (request.status === "approved" &&
      Math.min(...request.days.map((d) => new Date(d.leaveDate).getTime())) > todayMs);

  async function handleCancel(request: LeaveRequestWithDetails) {
    if (
      request.status === "approved" &&
      !window.confirm("Withdraw this approved leave? The days go back to your balance.")
    ) {
      return;
    }
    const id = request.id;
    setCancellingId(id);
    try {
      const response = await fetch(`/api/leave-requests/${id}/cancel`, { method: "POST" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        window.alert(data?.error ?? "Could not withdraw this leave");
      }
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
              {canWithdraw(request) && (
                <button
                  onClick={() => handleCancel(request)}
                  disabled={cancellingId === request.id}
                  className="ef-btn ef-btn-secondary ef-btn-sm"
                >
                  {cancellingId === request.id
                    ? "Withdrawing..."
                    : request.status === "approved"
                      ? "Withdraw"
                      : "Cancel"}
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
