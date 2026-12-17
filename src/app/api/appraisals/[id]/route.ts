import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cleanAnswers } from "@/lib/appraisal-questions";
import { isAppraisalOpen } from "@/lib/appraisals";
import { todayInIndia } from "@/lib/today";

/** Saves a draft of the person's own answers. Allowed only while their appraisal is open. */
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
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
  const { answers } = cleanAnswers(body?.answers);
  // Conditional, so a draft save racing the submit can't overwrite submitted answers.
  const saved = await prisma.appraisal.updateMany({ where: { id, submittedAt: null }, data: { answers } });
  if (saved.count === 0) return NextResponse.json({ error: "This appraisal is already submitted" }, { status: 409 });
  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
}
