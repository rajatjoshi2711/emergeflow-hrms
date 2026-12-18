import { after, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { contentMatchesType } from "@/lib/file-sniff";
import { MAX_NAME_LENGTH, MAX_RESUME_BYTES, RESUME_TYPES } from "@/lib/interviews";
import { canManageInterviews, validateInterviewInput } from "@/lib/interview-access";
import { notifyInterviewAssigned } from "@/lib/notifications";

/** Starts a candidate's pipeline: their details, resume and first interview. HR and admins only. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const name = String(form.get("name") ?? "").trim();
  const position = String(form.get("position") ?? "").trim();
  const resume = form.get("resume");
  if (!name || name.length > MAX_NAME_LENGTH) return NextResponse.json({ error: "Enter the candidate's name" }, { status: 400 });
  if (!position || position.length > MAX_NAME_LENGTH) return NextResponse.json({ error: "Enter the position" }, { status: 400 });
  if (!(resume instanceof File) || resume.size === 0) return NextResponse.json({ error: "Upload the candidate's resume" }, { status: 400 });
  if (!RESUME_TYPES.includes(resume.type)) return NextResponse.json({ error: "The resume must be a PDF or Word document" }, { status: 400 });
  if (resume.size > MAX_RESUME_BYTES) return NextResponse.json({ error: "The resume must be 4 MB or smaller" }, { status: 400 });

  const checked = await validateInterviewInput({
    round: form.get("round"),
    interviewerId: form.get("interviewerId"),
    scheduledAt: form.get("scheduledAt"),
  });
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

  const bytes = Buffer.from(await resume.arrayBuffer());
  if (!contentMatchesType(bytes, resume.type)) {
    return NextResponse.json({ error: "The resume's contents don't match its file type" }, { status: 400 });
  }

  const candidate = await prisma.candidate.create({
    data: {
      name,
      position,
      resumeFileName: resume.name.slice(0, 200) || "resume",
      resumeMimeType: resume.type,
      resumeSize: resume.size,
      resumeData: bytes,
      createdById: session.employeeId,
      interviews: {
        create: {
          round: checked.round,
          scheduledAt: checked.scheduledAt,
          interviewerId: checked.interviewer.id,
          interviewerName: checked.interviewer.name,
          createdById: session.employeeId,
        },
      },
    },
    select: { id: true, interviews: { select: { id: true } } },
  });

  const interviewId = candidate.interviews[0].id;
  after(() => notifyInterviewAssigned(interviewId));
  return NextResponse.json({ candidateId: candidate.id, interviewId }, { status: 201 });
}
