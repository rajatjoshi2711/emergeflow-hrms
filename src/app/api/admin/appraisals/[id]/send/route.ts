import { after, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyAppraisalFeedbackSent } from "@/lib/notifications";

/** Sends the saved observations, goals and KPIs to the person, after the appraisal meeting. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const { id } = await context.params;
  const appraisal = await prisma.appraisal.findUnique({ where: { id } });
  if (!appraisal) return NextResponse.json({ error: "Appraisal not found" }, { status: 404 });
  if (appraisal.employeeId === session.employeeId) {
    return NextResponse.json({ error: "You can't send your own appraisal feedback" }, { status: 403 });
  }
  if (!appraisal.observations || !appraisal.goals || !appraisal.kpis) {
    return NextResponse.json({ error: "Save observations, goals and KPIs before sending" }, { status: 400 });
  }

  const sent = await prisma.appraisal.updateMany({
    where: { id, feedbackSentAt: null },
    data: { feedbackSentAt: new Date(), sentById: session.employeeId },
  });
  if (sent.count === 0) return NextResponse.json({ error: "This feedback was already sent" }, { status: 409 });

  after(() => notifyAppraisalFeedbackSent(id));
  return NextResponse.json({ ok: true });
}
