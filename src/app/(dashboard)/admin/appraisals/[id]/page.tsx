import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { MONTH_NAMES } from "@/lib/appraisal-rules";
import type { AppraisalAnswers as Answers } from "@/lib/appraisal-questions";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { AppraisalAnswers, AppraisalFeedback } from "@/components/appraisal/AppraisalAnswers";
import { AppraisalFeedbackEditor } from "@/components/appraisal/AppraisalFeedbackEditor";

export default async function AdminAppraisalPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePageRole(["admin"]);
  const { id } = await params;
  const appraisal = await prisma.appraisal.findUnique({
    where: { id },
    include: {
      employee: { select: { id: true, name: true, employeeCode: true } },
      sentBy: { select: { name: true } },
    },
  });
  if (!appraisal) notFound();

  const history = await prisma.appraisal.findMany({
    where: { employeeId: appraisal.employeeId, NOT: { id } },
    select: { id: true, year: true, month: true },
    orderBy: { year: "desc" },
  });
  const period = `${MONTH_NAMES[appraisal.month - 1]} ${appraisal.year}`;
  const isOwn = appraisal.employeeId === session.employeeId;

  return (
    <>
      <Link href="/admin/appraisals" className="ef-btn ef-btn-text ef-btn-sm mb-2">
        <ArrowLeft size={16} aria-hidden /> All appraisals
      </Link>
      <PageHeader
        title={`${appraisal.employee.name}, ${period}`}
        description={`${appraisal.employee.employeeCode}. ${
          appraisal.submittedAt ? `Form submitted on ${formatDate(appraisal.submittedAt)}.` : "Form not submitted yet."
        }`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_420px]">
        <Panel title="Their answers">
          {appraisal.submittedAt ? (
            <AppraisalAnswers answers={appraisal.answers as Answers} />
          ) : (
            <p className="ef-empty">Answers appear here once the form is submitted. Drafts stay private to the employee.</p>
          )}
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Observations, goals and KPIs">
            {appraisal.feedbackSentAt ? (
              <>
                <p className="ef-caption mb-4">
                  Sent on {formatDate(appraisal.feedbackSentAt)}
                  {appraisal.sentBy ? ` by ${appraisal.sentBy.name}` : ""}.
                </p>
                <AppraisalFeedback observations={appraisal.observations} goals={appraisal.goals} kpis={appraisal.kpis} />
              </>
            ) : isOwn ? (
              <p className="ef-empty">Another admin writes this.</p>
            ) : (
              <AppraisalFeedbackEditor
                appraisalId={appraisal.id}
                initial={{
                  observations: appraisal.observations ?? "",
                  goals: appraisal.goals ?? "",
                  kpis: appraisal.kpis ?? "",
                }}
              />
            )}
          </Panel>
          {history.length > 0 && (
            <Panel title="Their earlier appraisals">
              <ul className="flex flex-col gap-2">
                {history.map((h) => (
                  <li key={h.id}>
                    <Link href={`/admin/appraisals/${h.id}`} className="ef-small underline">
                      {MONTH_NAMES[h.month - 1]} {h.year}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
