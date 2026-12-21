import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManageInterviews } from "@/lib/interview-access";
import { buildInterviewReport } from "@/lib/interview-report";

/** A PDF of every round for one candidate so far. HR and admins only. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManageInterviews(session.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await context.params;
  const candidate = await prisma.candidate.findUnique({
    where: { id },
    select: {
      name: true,
      position: true,
      createdAt: true,
      createdBy: { select: { name: true } },
      interviews: {
        orderBy: [{ round: "asc" }, { scheduledAt: "asc" }],
        select: {
          round: true,
          interviewerName: true,
          scheduledAt: true,
          submittedAt: true,
          codingQuestion: true,
          codingComments: true,
          communicationComments: true,
          attitude: true,
          generalComments: true,
          result: true,
        },
      },
    },
  });
  if (!candidate) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // The logo is a public file; fetch it from this same site so it works wherever we're deployed.
  const logo = await fetch(new URL("/brand/emergeflow-lockup.png", request.url))
    .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null))
    .catch(() => null);

  const pdf = await buildInterviewReport({ ...candidate, createdBy: candidate.createdBy?.name ?? null }, logo);
  const fileName = `Interview report - ${candidate.name}`.replace(/[^\w .-]/g, "").slice(0, 100) || "Interview report";

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
