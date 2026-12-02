"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { WfhRequestModel } from "@/generated/prisma/models/WfhRequest";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";
import { formatDate } from "@/lib/format";

type PendingWfhRequest = WfhRequestModel & { employee: EmployeeModel };

export function AdminWfhApprovalQueue({ pendingRequests }: { pendingRequests: PendingWfhRequest[] }) {
  const router = useRouter();
  const [actingId, setActingId] = useState<string | null>(null);

  async function decide(id: string, action: "approve" | "reject") {
    setActingId(id);
    try {
      await fetch(`/api/wfh-requests/${id}/${action}`, { method: "POST" });
      router.refresh();
    } finally {
      setActingId(null);
    }
  }

  if (pendingRequests.length === 0) {
    return <p className="ef-empty">No work-from-home requests waiting on you.</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Employee</th>
          <th>Date</th>
          <th>Reason</th>
          <th>Requested</th>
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
            <td className="whitespace-nowrap">{formatDate(request.wfhDate, true)}</td>
            <td className="max-w-[280px] truncate" title={request.reason}>
              {request.reason}
            </td>
            <td className="ef-caption whitespace-nowrap">{formatDate(request.requestedAt)}</td>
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
