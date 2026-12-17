import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { todayInIndia } from "@/lib/today";
import { MONTH_NAMES, firstAppraisal } from "@/lib/appraisal-rules";
import { APPRAISED_ROLES, isAppraisalOpen, openAppraisalIfDue, yearMonth } from "@/lib/appraisals";
import type { AppraisalAnswers as Answers } from "@/lib/appraisal-questions";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AppraisalForm } from "@/components/appraisal/AppraisalForm";
import { AppraisalAnswers, AppraisalFeedback } from "@/components/appraisal/AppraisalAnswers";

function period(year: number, month: number) {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export default async function AppraisalPage() {
  const session = await getSession();
  if (!session) return null;

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: session.employeeId },
    select: { id: true, name: true, employeeCode: true, role: true, joinDate: true, appraisalMonth: true },
  });

  if (!(APPRAISED_ROLES as readonly string[]).includes(employee.role)) {
    return (
      <>
        <PageHeader title="Appraisal" description="Admins don't go through appraisals. Manage everyone else's from Appraisals." />
      </>
    );
  }

  const today = todayInIndia();
  // Opens this month's form straight away if the daily job hasn't yet.
  await openAppraisalIfDue(employee, today);

  const appraisals = await prisma.appraisal.findMany({
    where: { employeeId: employee.id },
    orderBy: { year: "desc" },
  });
  const now = yearMonth(today);
  const current = appraisals.find((a) => a.year === now.year && a.month === now.month);
  const past = appraisals.filter((a) => a !== current);
  const monthName = employee.appraisalMonth ? MONTH_NAMES[employee.appraisalMonth - 1] : null;
  const first = firstAppraisal(employee.joinDate);
  const lastDayOfMonth = new Date(Date.UTC(now.year, now.month, 0));

  return (
    <>
      <PageHeader
        title="Appraisal"
        description={
          monthName
            ? `Your appraisal month is ${monthName}. The form opens on the 1st of ${monthName} each year and must be submitted within that month.`
            : "Your appraisal month hasn't been set. Ask HR."
        }
      />
      <div className="flex flex-col gap-6">
        {current && !current.submittedAt && isAppraisalOpen(current, today) && (
          <Panel title={`Appraisal form, ${period(current.year, current.month)}`}>
            <AppraisalForm
              appraisalId={current.id}
              initialAnswers={(current.answers ?? {}) as Answers}
              name={employee.name}
              employeeCode={employee.employeeCode}
              closesOn={formatDate(lastDayOfMonth)}
            />
          </Panel>
        )}

        {current?.submittedAt && (
          <Panel title={`Appraisal, ${period(current.year, current.month)}`}>
            <p className="ef-small mb-4">
              Submitted on {formatDate(current.submittedAt)}.{" "}
              {current.feedbackSentAt
                ? "Your observations, goals and KPIs are below."
                : "Your observations, goals and KPIs will appear here after your appraisal meeting."}
            </p>
            {current.feedbackSentAt && (
              <div className="mb-6">
                <AppraisalFeedback observations={current.observations} goals={current.goals} kpis={current.kpis} />
              </div>
            )}
            <details>
              <summary className="ef-small cursor-pointer font-semibold">Your answers</summary>
              <div className="mt-4">
                <AppraisalAnswers answers={current.answers as Answers} />
              </div>
            </details>
          </Panel>
        )}

        {!current && (
          <Panel>
            <p className="ef-empty">
              {monthName
                ? `Nothing to do right now. Your next appraisal form opens on 1 ${monthName}${
                    now.year * 12 + now.month < first.year * 12 + first.month ? ` ${first.year}` : ""
                  }, and you'll get an email when it does.`
                : "Nothing to do right now."}
            </p>
          </Panel>
        )}

        {past.length > 0 && (
          <Panel title="Past appraisals">
            <div className="flex flex-col gap-4">
              {past.map((a) => (
                <details key={a.id} className="border-b pb-4" style={{ borderColor: "var(--neutral-200)" }}>
                  <summary className="ef-small cursor-pointer font-semibold">
                    {period(a.year, a.month)}
                    <span className="ef-caption ml-2">
                      {a.submittedAt ? `Submitted ${formatDate(a.submittedAt)}` : "Not submitted"}
                    </span>
                  </summary>
                  <div className="mt-4 flex flex-col gap-6">
                    {a.feedbackSentAt && (
                      <AppraisalFeedback observations={a.observations} goals={a.goals} kpis={a.kpis} />
                    )}
                    {a.submittedAt && <AppraisalAnswers answers={a.answers as Answers} />}
                  </div>
                </details>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
