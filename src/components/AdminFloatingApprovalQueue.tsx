"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDate } from "@/lib/format";

export type PendingFloatingRequest = {
  employeeId: string;
  holidayId: string;
  requestedAt: Date;
  employee: { name: string; employeeCode: string };
  holiday: { name: string; holidayDate: Date };
};

export function AdminFloatingApprovalQueue({ pendingRequests }: { pendingRequests: PendingFloatingRequest[] }) {
  const router = useRouter();
  const [actingKey, setActingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(request: PendingFloatingRequest, decision: "approved" | "rejected") {
    const key = `${request.employeeId}:${request.holidayId}`;
    setActingKey(key);
    setError(null);
    try {
      const response = await fetch("/api/floating-holidays/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: request.employeeId, holidayId: request.holidayId, decision }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error ?? "Could not save the decision.");
        return;
      }
      router.refresh();
    } finally {
      setActingKey(null);
    }
  }

  if (pendingRequests.length === 0) {
    return <p className="ef-empty">No floating holiday requests waiting on you.</p>;
  }

  return (
    <>
      {error && (
        <p className="ef-small px-5 pt-4" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      <table className="ef-table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>Holiday</th>
            <th>Date</th>
            <th>Requested</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {pendingRequests.map((request) => {
            const key = `${request.employeeId}:${request.holidayId}`;
            return (
              <tr key={key}>
                <td>
                  <div className="font-medium">{request.employee.name}</div>
                  <div className="ef-caption">{request.employee.employeeCode}</div>
                </td>
                <td>{request.holiday.name}</td>
                <td className="whitespace-nowrap">{formatDate(request.holiday.holidayDate)}</td>
                <td className="ef-caption whitespace-nowrap">{formatDate(request.requestedAt)}</td>
                <td>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => decide(request, "rejected")}
                      disabled={actingKey === key}
                      className="ef-btn ef-btn-secondary ef-btn-sm"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => decide(request, "approved")}
                      disabled={actingKey === key}
                      className="ef-btn ef-btn-primary ef-btn-sm"
                    >
                      {actingKey === key ? "Saving..." : "Approve"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
