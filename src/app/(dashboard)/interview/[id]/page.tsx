import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatInterviewTime } from "@/lib/interviews";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { InterviewFeedbackForm } from "@/components/interviews/InterviewFeedbackForm";

/**
 * The interviewer's feedback form. Only the assigned interviewer can open it, and only
 * until they submit; anyone else gets a plain "not found", so the module stays hidden.
 */
export default async function InterviewFeedbackPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const { id } = await params;
  const interview = await prisma.interview.findUnique({
    where: { id },
    select: {
      interviewerId: true,
      round: true,
      scheduledAt: true,
      submittedAt: true,
      candidate: { select: { id: true, name: true, position: true } },
    },
  });
  if (!session || !interview || interview.interviewerId !== session.employeeId) notFound();

  if (interview.submittedAt) {
    return (
      <>
        <PageHeader title="Interview feedback" />
        <Panel>
          <p className="ef-body font-semibold">This form is closed.</p>
          <p className="ef-small mt-1" style={{ color: "var(--text-secondary)" }}>
            Your feedback has been submitted. Thank you.
          </p>
        </Panel>
      </>
    );
  }

  // Earlier rounds' submitted feedback, readable only while this form is still open.
  const previousRounds =
    interview.round > 1
      ? await prisma.interview.findMany({
          where: { candidateId: interview.candidate.id, round: { lt: interview.round }, submittedAt: { not: null } },
          orderBy: [{ round: "asc" }, { submittedAt: "asc" }],
          select: {
            id: true,
            round: true,
            interviewerName: true,
            scheduledAt: true,
            codingQuestion: true,
            codingComments: true,
            communicationComments: true,
            attitude: true,
            generalComments: true,
            result: true,
          },
        })
      : [];

  return (
    <>
      <PageHeader
        title="Interview feedback"
        description="Fill this in after the interview. Once you submit, the form closes and you won't be able to see it again."
      />
      <InterviewFeedbackForm
        interviewId={id}
        candidateId={interview.candidate.id}
        candidateName={interview.candidate.name}
        position={interview.candidate.position}
        round={interview.round}
        time={formatInterviewTime(interview.scheduledAt)}
        previousRounds={previousRounds.map((p) => ({ ...p, time: formatInterviewTime(p.scheduledAt), scheduledAt: undefined }))}
      />
    </>
  );
}
