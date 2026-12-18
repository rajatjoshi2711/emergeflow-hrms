import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { interviewLink, MAX_FEEDBACK_LENGTH } from "@/lib/interviews";
import { notifyInterviewFeedbackSubmitted } from "@/lib/notifications";

const required = z.string().trim().min(1).max(MAX_FEEDBACK_LENGTH);
const optional = z.string().trim().max(MAX_FEEDBACK_LENGTH).optional().default("");

const feedbackSchema = z.object({
  codingQuestion: required,
  codingComments: required,
  communicationComments: required,
  attitude: optional,
  generalComments: optional,
  result: z.enum(["select", "reject", "backup"]),
});

/**
 * The assigned interviewer submits their feedback, once. Anyone else, and the
 * interviewer after submitting, gets the same 404 as for an interview that doesn't exist.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const interview = await prisma.interview.findUnique({ where: { id }, select: { interviewerId: true } });
  if (!interview || interview.interviewerId !== session.employeeId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = feedbackSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Fill in the coding question, coding knowledge, communication and result" },
      { status: 400 }
    );
  }

  const { attitude, generalComments, ...rest } = parsed.data;
  // Conditional, so a double-click can't overwrite feedback already submitted.
  const saved = await prisma.interview.updateMany({
    where: { id, interviewerId: session.employeeId, submittedAt: null },
    data: { ...rest, attitude: attitude || null, generalComments: generalComments || null, submittedAt: new Date() },
  });
  if (saved.count === 0) return NextResponse.json({ error: "This form is closed" }, { status: 409 });

  // Nothing about the candidate stays in their portal once they're done.
  await prisma.notification.deleteMany({ where: { recipientId: session.employeeId, link: interviewLink(id) } });

  after(() => notifyInterviewFeedbackSubmitted(id));
  return NextResponse.json({ ok: true });
}
