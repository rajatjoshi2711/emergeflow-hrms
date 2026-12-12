import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Serves a claim's proof of purchase to its owner or to an admin. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await context.params;
  const proof = await prisma.reimbursementProof.findUnique({
    where: { claimId: id },
    include: { claim: { select: { employeeId: true } } },
  });
  if (!proof || (proof.claim.employeeId !== session.employeeId && session.role !== "admin")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const safeName = proof.fileName.replace(/[^\w.\- ]/g, "_");
  return new NextResponse(new Uint8Array(proof.data), {
    headers: {
      "Content-Type": proof.mimeType,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
