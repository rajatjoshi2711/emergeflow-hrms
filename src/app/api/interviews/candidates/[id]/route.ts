import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { contentMatchesType } from "@/lib/file-sniff";
import { interviewLink, MAX_NAME_LENGTH, MAX_RESUME_BYTES, RESUME_TYPES } from "@/lib/interviews";
import { canManageInterviews } from "@/lib/interview-access";

/** Edits a candidate's name and position, and optionally replaces the resume. HR and admins only. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const existing = await prisma.candidate.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const name = String(form.get("name") ?? "").trim();
  const position = String(form.get("position") ?? "").trim();
  if (!name || name.length > MAX_NAME_LENGTH) return NextResponse.json({ error: "Enter the candidate's name" }, { status: 400 });
  if (!position || position.length > MAX_NAME_LENGTH) return NextResponse.json({ error: "Enter the position" }, { status: 400 });

  const data: {
    name: string;
    position: string;
    resumeFileName?: string;
    resumeMimeType?: string;
    resumeSize?: number;
    resumeData?: Uint8Array<ArrayBuffer>;
    resumeDeletedAt?: null;
  } = { name, position };

  const resume = form.get("resume");
  if (resume instanceof File && resume.size > 0) {
    if (!RESUME_TYPES.includes(resume.type)) return NextResponse.json({ error: "The resume must be a PDF or Word document" }, { status: 400 });
    if (resume.size > MAX_RESUME_BYTES) return NextResponse.json({ error: "The resume must be 4 MB or smaller" }, { status: 400 });
    const bytes = new Uint8Array(await resume.arrayBuffer());
    if (!contentMatchesType(bytes, resume.type)) {
      return NextResponse.json({ error: "The resume's contents don't match its file type" }, { status: 400 });
    }
    Object.assign(data, {
      resumeFileName: resume.name.slice(0, 200) || "resume",
      resumeMimeType: resume.type,
      resumeSize: resume.size,
      resumeData: bytes,
      resumeDeletedAt: null,
    });
  }

  await prisma.candidate.update({ where: { id }, data });
  return NextResponse.json({ ok: true });
}

/**
 * Deletes a candidate with their resume and every interview and its feedback. HR and
 * admins only. Interviewers still waiting to give feedback lose their link and notification.
 */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const interviews = await prisma.interview.findMany({ where: { candidateId: id }, select: { id: true } });

  const [, removed] = await prisma.$transaction([
    prisma.notification.deleteMany({ where: { link: { in: interviews.map((i) => interviewLink(i.id)) } } }),
    prisma.candidate.deleteMany({ where: { id } }),
  ]);
  if (removed.count === 0) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
