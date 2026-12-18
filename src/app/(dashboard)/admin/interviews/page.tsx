import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { InterviewDashboard, type CandidateRow } from "@/components/interviews/InterviewDashboard";

export default async function InterviewsPage({ searchParams }: { searchParams: Promise<{ candidate?: string }> }) {
  await requirePageRole(["admin", "hr"]);
  const { candidate: openId } = await searchParams;

  const [candidates, team] = await Promise.all([
    prisma.candidate.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        position: true,
        resumeFileName: true,
        resumeDeletedAt: true,
        createdAt: true,
        createdBy: { select: { name: true } },
        interviews: {
          orderBy: [{ round: "asc" }, { scheduledAt: "asc" }],
          select: {
            id: true,
            round: true,
            scheduledAt: true,
            interviewerName: true,
            submittedAt: true,
            codingQuestion: true,
            codingComments: true,
            communicationComments: true,
            attitude: true,
            generalComments: true,
            result: true,
          },
        },
      },
    }),
    prisma.employee.findMany({
      where: { status: "active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
  ]);

  const rows: CandidateRow[] = candidates.map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    resumeDeletedAt: c.resumeDeletedAt?.toISOString() ?? null,
    createdBy: c.createdBy?.name ?? null,
    interviews: c.interviews.map((i) => ({
      ...i,
      scheduledAt: i.scheduledAt.toISOString(),
      submittedAt: i.submittedAt?.toISOString() ?? null,
    })),
  }));

  return (
    <>
      <PageHeader
        title="Interviews"
        description="Candidates in the pipeline and every interviewer's feedback. Only HR and admins can see this page."
      />
      <InterviewDashboard candidates={rows} team={team} initialOpenId={openId ?? null} />
    </>
  );
}
