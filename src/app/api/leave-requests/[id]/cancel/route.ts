import { after, NextResponse } from "next/server";
import { notifyLeaveCancelled } from "@/lib/notifications";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await context.params;

  const existing = await prisma.leaveRequest.findUnique({ where: { id } });
  if (!existing || existing.employeeId !== session.employeeId) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  if (existing.status !== "pending") {
    return NextResponse.json({ error: "Only pending requests can be cancelled" }, { status: 400 });
  }

  // Conditional, so a cancel racing an approval can't overwrite it and strand the debit.
  const claimed = await prisma.leaveRequest.updateMany({
    where: { id, status: "pending" },
    data: { status: "cancelled", decidedAt: new Date() },
  });
  if (claimed.count === 0) {
    return NextResponse.json({ error: "Only pending requests can be cancelled" }, { status: 409 });
  }
  const updated = await prisma.leaveRequest.findUnique({ where: { id } });

  after(() => notifyLeaveCancelled(id));
  return NextResponse.json({ request: updated });
}
