import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canViewProfile } from "@/lib/profile";

/** Serves a profile file to its owner, admins, and HR (for non-admins). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await context.params;
  const file = await prisma.profileFile.findUnique({
    where: { id },
    include: { employee: { select: { id: true, role: true } } },
  });
  if (!file || !canViewProfile(session, file.employee)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const safeName = file.fileName.replace(/[^\w.\- ]/g, "_");
  const inline = file.mimeType === "application/pdf" || file.mimeType.startsWith("image/");
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Lets a person remove one of their own training certifications. Nothing else can be deleted. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await context.params;
  const deleted = await prisma.profileFile.deleteMany({
    where: { id, employeeId: session.employeeId, kind: "certification" },
  });
  if (deleted.count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
