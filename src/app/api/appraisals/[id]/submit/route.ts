import { after, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cleanAnswers } from "@/lib/appraisal-questions";
import { isAppraisalOpen } from "@/lib/appraisals";
import { notifyAppraisalSubmitted } from "@/lib/notifications";
import { todayInIndia } from "@/lib/today";

/** Submits the person's own appraisal form. Every question must be answered. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await context.params;
  const appraisal = await prisma.appraisal.findUnique({ where: { id } });
  if (!appraisal || appraisal.employeeId !== session.employeeId) {
    return NextResponse.json({ error: "Appraisal not found" }, { status: 404 });
  }
  if (!isAppraisalOpen(appraisal, todayInIndia())) {
    return NextResponse.json({ error: "This appraisal form is closed" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (body?.noAiConfirmed !== true) {
    return NextResponse.json({ error: "Confirm that you answered without using AI tools" }, { status: 400 });
  }
  if (body?.confidentialityConfirmed !== true) {
    return NextResponse.json({ error: "Confirm that you'll keep the appraisal process confidential" }, { status: 400 });
  }
  const { answers, missing } = cleanAnswers(body?.answers);
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Answer every question before submitting. ${missing.length} still empty.`, missing },
      { status: 400 }
    );
  }

  const submitted = await prisma.appraisal.updateMany({
    where: { id, submittedAt: null },
    data: { answers, submittedAt: new Date() },
  });
  if (submitted.count === 0) return NextResponse.json({ error: "This appraisal is already submitted" }, { status: 409 });

  after(() => notifyAppraisalSubmitted(id));
  return NextResponse.json({ ok: true });
}
