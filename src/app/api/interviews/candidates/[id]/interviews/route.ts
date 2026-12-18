import { after, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManageInterviews, validateInterviewInput } from "@/lib/interview-access";
import { notifyInterviewAssigned } from "@/lib/notifications";

/** Adds another interview for a candidate, whatever earlier rounds decided. HR and admins only. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const candidate = await prisma.candidate.findUnique({ where: { id }, select: { id: true } });
  if (!candidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

  const checked = await validateInterviewInput((await request.json().catch(() => null)) ?? {});
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

  const interview = await prisma.interview.create({
    data: {
      candidateId: id,
      round: checked.round,
      scheduledAt: checked.scheduledAt,
      interviewerId: checked.interviewer.id,
      interviewerName: checked.interviewer.name,
      createdById: session.employeeId,
    },
    select: { id: true },
  });
  after(() => notifyInterviewAssigned(interview.id));
  return NextResponse.json({ interviewId: interview.id }, { status: 201 });
}
