import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fileResponseHeaders } from "@/lib/file-sniff";
import { canManageInterviews } from "@/lib/interview-access";

/**
 * The candidate's resume: for HR and admins, and for an interviewer only while one of
 * their interviews with this candidate still needs feedback.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const allowed =
    canManageInterviews(session.role) ||
    (await prisma.interview.count({ where: { candidateId: id, interviewerId: session.employeeId, submittedAt: null } })) > 0;
  if (!allowed) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const candidate = await prisma.candidate.findUnique({
    where: { id },
    select: { resumeData: true, resumeMimeType: true, resumeFileName: true },
  });
  if (!candidate) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!candidate.resumeData) {
    return NextResponse.json({ error: "This resume was deleted 60 days after the first round" }, { status: 410 });
  }

  return new NextResponse(new Uint8Array(candidate.resumeData), {
    headers: fileResponseHeaders(candidate.resumeMimeType, candidate.resumeFileName, candidate.resumeMimeType === "application/pdf"),
  });
}
