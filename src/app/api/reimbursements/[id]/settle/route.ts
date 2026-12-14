import { after, NextResponse } from "next/server";
import { notifyClaimDecided } from "@/lib/notifications";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** An admin marks a claim as paid. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  const result = await prisma.reimbursementClaim.updateMany({
    where: { id, status: "submitted" },
    data: { status: "settled", decidedAt: new Date(), decidedById: session.employeeId },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Claim not found or already settled" }, { status: 400 });
  }
  after(() => notifyClaimDecided(id));
  return NextResponse.json({ ok: true });
}
