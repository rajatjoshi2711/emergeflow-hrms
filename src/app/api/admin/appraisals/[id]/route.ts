import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

const MAX_FEEDBACK_LENGTH = 10000;

const feedbackSchema = z.object({
  observations: z.string().max(MAX_FEEDBACK_LENGTH),
  goals: z.string().max(MAX_FEEDBACK_LENGTH),
  kpis: z.string().max(MAX_FEEDBACK_LENGTH),
});

/** Saves an admin's observations, goals and KPIs as a draft. The person can't see them until sent. */
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const { id } = await context.params;
  const parsed = feedbackSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Keep each field under ${MAX_FEEDBACK_LENGTH} characters` }, { status: 400 });
  }

  const appraisal = await prisma.appraisal.findUnique({ where: { id }, select: { employeeId: true } });
  if (!appraisal) return NextResponse.json({ error: "Appraisal not found" }, { status: 404 });
  if (appraisal.employeeId === session.employeeId) {
    return NextResponse.json({ error: "You can't write your own appraisal feedback" }, { status: 403 });
  }

  const { observations, goals, kpis } = parsed.data;
  // Once sent, the feedback is the record of the meeting and stays as it was.
  const saved = await prisma.appraisal.updateMany({
    where: { id, feedbackSentAt: null },
    data: { observations: observations.trim(), goals: goals.trim(), kpis: kpis.trim() },
  });
  if (saved.count === 0) return NextResponse.json({ error: "This feedback was already sent" }, { status: 409 });
  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
}
