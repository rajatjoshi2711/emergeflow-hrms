"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LeaveRequestModel } from "@/generated/prisma/models/LeaveRequest";
import type { LeaveRequestDayModel } from "@/generated/prisma/models/LeaveRequestDay";
import type { LeaveTypeModel } from "@/generated/prisma/models/LeaveType";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";
import { LEAVE_LABEL, dayCount, formatDateRange } from "@/lib/format";

type PendingRequest = LeaveRequestModel & {
  employee: EmployeeModel;
  leaveType: LeaveTypeModel;
  days: LeaveRequestDayModel[];
  /** Null for leave without pay, which has no balance. */
  availableBalance: number | null;
};

export function AdminApprovalQueue({ pendingRequests }: { pendingRequests: PendingRequest[] }) {
  const router = useRouter();
  const [actingId, setActingId] = useState<string | null>(null);

  async function decide(id: string, action: "approve" | "reject") {
    setActingId(id);
    try {
      await fetch(`/api/leave-requests/${id}/${action}`, { method: "POST" });
      router.refresh();
    } finally {
      setActingId(null);
    }
  }

  if (pendingRequests.length === 0) {
    return <p className="ef-empty">No leave requests waiting on you.</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Employee</th>
          <th>Type</th>
          <th>Dates</th>
          <th>Days</th>
          <th>Balance after</th>
          <th>Reason</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {pendingRequests.map((request) => (
          <tr key={request.id}>
            <td>
              <div className="font-medium">{request.employee.name}</div>
              <div className="ef-caption">{request.employee.employeeCode}</div>
            </td>
            <td>
              <span>{LEAVE_LABEL[request.leaveType.code]}</span>
              {request.isRetroactive && <span className="ef-badge ef-badge-warning ml-2">Retroactive</span>}
            </td>
            <td className="whitespace-nowrap">{formatDateRange(request.days)}</td>
            <td>{dayCount(request.days)}</td>
            {/* availableBalance already nets out pending requests, this one included */}
            <td style={{ color: (request.availableBalance ?? 0) < 0 ? "var(--danger)" : undefined }}>
              {request.availableBalance ?? <span className="ef-caption">No limit</span>}
            </td>
            <td className="max-w-[240px] truncate" title={request.reason ?? undefined}>
              {request.reason ?? <span className="ef-caption">None given</span>}
            </td>
            <td>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => decide(request.id, "reject")}
                  disabled={actingId === request.id}
                  className="ef-btn ef-btn-secondary ef-btn-sm"
                >
                  Reject
                </button>
                <button
                  onClick={() => decide(request.id, "approve")}
                  disabled={actingId === request.id}
                  className="ef-btn ef-btn-primary ef-btn-sm"
                >
                  {actingId === request.id ? "Saving..." : "Approve"}
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
