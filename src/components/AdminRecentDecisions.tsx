import type { LeaveRequestModel } from "@/generated/prisma/models/LeaveRequest";
import type { LeaveRequestDayModel } from "@/generated/prisma/models/LeaveRequestDay";
import type { LeaveTypeModel } from "@/generated/prisma/models/LeaveType";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";
import { LEAVE_LABEL, formatDate, formatDateRange } from "@/lib/format";

type DecidedRequest = LeaveRequestModel & {
  employee: EmployeeModel;
  leaveType: LeaveTypeModel;
  days: LeaveRequestDayModel[];
};

const STATUS_BADGE: Record<string, string> = {
  approved: "ef-badge-success",
  rejected: "ef-badge-danger",
};

export function AdminRecentDecisions({ decisions }: { decisions: DecidedRequest[] }) {
  if (decisions.length === 0) {
    return <p className="ef-empty">You have not decided any requests yet.</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Employee</th>
          <th>Type</th>
          <th>Dates</th>
          <th>Decision</th>
          <th>Decided</th>
        </tr>
      </thead>
      <tbody>
        {decisions.map((request) => (
          <tr key={request.id}>
            <td className="font-medium">{request.employee.name}</td>
            <td>{LEAVE_LABEL[request.leaveType.code]}</td>
            <td className="whitespace-nowrap">{formatDateRange(request.days)}</td>
            <td>
              <span className={`ef-badge capitalize ${STATUS_BADGE[request.status]}`}>{request.status}</span>
            </td>
            <td className="ef-caption whitespace-nowrap">{request.decidedAt ? formatDate(request.decidedAt) : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
