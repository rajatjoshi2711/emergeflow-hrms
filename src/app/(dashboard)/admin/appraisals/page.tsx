import Link from "next/link";
import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { todayInIndia } from "@/lib/today";
import { MONTH_NAMES, appraisalMonthFor, firstAppraisal } from "@/lib/appraisal-rules";
import { APPRAISED_ROLES, yearMonth } from "@/lib/appraisals";
import { PageHeader, Panel } from "@/components/shell/PageHeader";

type Row = {
  id: string;
  year: number;
  month: number;
  submittedAt: Date | null;
  feedbackSentAt: Date | null;
  observations: string | null;
  employee: { name: string; employeeCode: string };
};

function period(year: number, month: number) {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

function status(a: Row, isCurrent: boolean) {
  if (a.feedbackSentAt) return { label: "Feedback sent", badge: "ef-badge-success" };
  if (a.submittedAt) return { label: a.observations ? "Feedback drafted" : "Submitted", badge: "ef-badge-info" };
  return isCurrent ? { label: "Form open", badge: "ef-badge-warning" } : { label: "Not submitted", badge: "ef-badge-danger" };
}

function AppraisalTable({ rows, isCurrent, empty }: { rows: Row[]; isCurrent: boolean; empty: string }) {
  if (rows.length === 0) return <p className="ef-empty">{empty}</p>;
  return (
    <table className="ef-table">
      <thead>
        <tr>
          <th>Employee</th>
          <th>Appraisal</th>
          <th>Status</th>
          <th>Submitted</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => {
          const s = status(a, isCurrent);
          return (
            <tr key={a.id}>
              <td>
                <span className="font-medium">{a.employee.name}</span>
                <span className="ef-caption ml-2">{a.employee.employeeCode}</span>
              </td>
              <td className="whitespace-nowrap">{period(a.year, a.month)}</td>
              <td>
                <span className={`ef-badge ${s.badge}`}>{s.label}</span>
              </td>
              <td className="ef-caption whitespace-nowrap">{a.submittedAt ? formatDate(a.submittedAt) : "-"}</td>
              <td className="text-right">
                <Link href={`/admin/appraisals/${a.id}`} className="ef-btn ef-btn-secondary ef-btn-sm">
                  Open
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default async function AdminAppraisalsPage() {
  await requirePageRole(["admin"]);
  const now = yearMonth(todayInIndia());

  const include = { employee: { select: { name: true, employeeCode: true } } };
  const [people, current, past] = await Promise.all([
    prisma.employee.findMany({
      where: { status: "active", role: { in: [...APPRAISED_ROLES] } },
      select: { id: true, name: true, employeeCode: true, joinDate: true, appraisalMonth: true },
      orderBy: [{ appraisalMonth: "asc" }, { name: "asc" }],
    }),
    prisma.appraisal.findMany({
      where: { year: now.year, month: now.month },
      include,
      orderBy: { employee: { name: "asc" } },
    }),
    prisma.appraisal.findMany({
      where: { NOT: { year: now.year, month: now.month } },
      include,
      orderBy: [{ year: "desc" }, { month: "desc" }],
      take: 300,
    }),
  ]);

  const waiting = current.filter((a) => a.submittedAt && !a.feedbackSentAt).length;

  return (
    <>
      <PageHeader
        title="Appraisals"
        description={
          current.length === 0
            ? `No appraisals running in ${period(now.year, now.month)}.`
            : `${current.length} running in ${period(now.year, now.month)}, ${waiting} submitted and waiting for feedback.`
        }
      />
      <div className="flex flex-col gap-6">
        <Panel title={`Active appraisals, ${period(now.year, now.month)}`} flush>
          <AppraisalTable rows={current} isCurrent empty="Nobody has an appraisal this month." />
        </Panel>

        <Panel title="Everyone's appraisal month" flush>
          <p className="ef-caption px-5 pt-4">
            Worked out from each person&apos;s joining date. Fix a wrong joining date, or set a month by hand, from People.
          </p>
          <table className="ef-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Joined</th>
                <th>Appraisal month</th>
                <th>First appraisal</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const first = firstAppraisal(p.joinDate);
                return (
                  <tr key={p.id}>
                    <td>
                      <span className="font-medium">{p.name}</span>
                      <span className="ef-caption ml-2">{p.employeeCode}</span>
                    </td>
                    <td className="ef-caption whitespace-nowrap">{formatDate(p.joinDate)}</td>
                    <td>
                      {p.appraisalMonth ? MONTH_NAMES[p.appraisalMonth - 1] : "Not set"}
                      {p.appraisalMonth && p.appraisalMonth !== appraisalMonthFor(p.joinDate) && (
                        <span className="ef-caption ml-2">set by hand</span>
                      )}
                    </td>
                    <td className="ef-caption whitespace-nowrap">{period(first.year, first.month)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        <Panel title="Past appraisals" flush>
          <AppraisalTable rows={past} isCurrent={false} empty="No past appraisals yet." />
        </Panel>
      </div>
    </>
  );
}
