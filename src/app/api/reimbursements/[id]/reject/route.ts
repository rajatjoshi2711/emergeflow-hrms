import { after, NextResponse } from "next/server";
import { notifyClaimDecided } from "@/lib/notifications";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

const rejectSchema = z.object({ reason: z.string().trim().min(1).max(500) });

/** An admin rejects a claim that hasn't been settled, saying why. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const parsed = rejectSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Give a reason for rejecting the claim" }, { status: 400 });
  }

  const { id } = await context.params;
  const result = await prisma.reimbursementClaim.updateMany({
    where: { id, status: "submitted" },
    data: {
      status: "rejected",
      decidedAt: new Date(),
      decidedById: session.employeeId,
      rejectionReason: parsed.data.reason,
    },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Claim not found or already decided" }, { status: 400 });
  }
  after(() => notifyClaimDecided(id));
  return NextResponse.json({ ok: true });
}
