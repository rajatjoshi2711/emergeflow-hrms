import { after, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManageInterviews } from "@/lib/interview-access";
import { interviewLink } from "@/lib/interviews";
import { notifyInterviewCancelled } from "@/lib/notifications";

/** Cancels an interview that has no feedback yet. HR and admins only. Submitted ones stay forever. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const interview = await prisma.interview.findUnique({
    where: { id },
    select: { interviewerId: true, round: true, scheduledAt: true, candidate: { select: { name: true } } },
  });
  if (!interview) return NextResponse.json({ error: "Interview not found" }, { status: 404 });

  const removed = await prisma.interview.deleteMany({ where: { id, submittedAt: null } });
  if (removed.count === 0) {
    return NextResponse.json({ error: "Feedback is already in, so this interview can't be cancelled" }, { status: 409 });
  }
  if (interview.interviewerId) {
    await prisma.notification.deleteMany({ where: { recipientId: interview.interviewerId, link: interviewLink(id) } });
  }
  after(() => notifyInterviewCancelled(interview));
  return NextResponse.json({ ok: true });
}
