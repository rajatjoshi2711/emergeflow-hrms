import { ROLE_LABEL } from "@/lib/roles";
import type { RosterEntry } from "@/lib/roster";

const STATUS_LABEL: Record<string, string> = {
  present: "Present",
  on_leave: "On leave",
  wfh: "Working from home",
};

const STATUS_BADGE: Record<string, string> = {
  present: "ef-badge-success",
  on_leave: "ef-badge-warning",
  wfh: "ef-badge-info",
};

export function TodayRoster({ roster }: { roster: RosterEntry[] }) {
  if (roster.length === 0) {
    return <p className="ef-empty">No active employees.</p>;
  }

  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Employee</th>
          <th>ID</th>
          <th>Role</th>
          <th>Type</th>
          <th>Status today</th>
        </tr>
      </thead>
      <tbody>
        {roster.map(({ employee, status }) => (
          <tr key={employee.id}>
            <td className="font-medium">{employee.name}</td>
            <td style={{ fontFamily: "var(--font-mono-token)", fontSize: 13 }}>{employee.employeeCode}</td>
            <td>{ROLE_LABEL[employee.role]}</td>
            <td>{employee.employmentType === "intern" ? "Intern" : "Full time"}</td>
            <td>
              <span className={`ef-badge ${STATUS_BADGE[status]}`}>{STATUS_LABEL[status]}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
