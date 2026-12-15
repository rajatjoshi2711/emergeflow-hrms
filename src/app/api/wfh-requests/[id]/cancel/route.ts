import { after, NextResponse } from "next/server";
import { notifyWfhCancelled } from "@/lib/notifications";
import { prisma, withEmployeeLock } from "@/lib/db";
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

  const existing = await prisma.wfhRequest.findUnique({ where: { id } });
  if (!existing || existing.employeeId !== session.employeeId) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  if (existing.kind === "menstrual") {
    // Menstrual days are approved on booking, so "pending" never applies. An
    // upcoming one can still be cancelled, and the day goes back to the balance.
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (existing.status !== "approved" || existing.wfhDate.getTime() < today.getTime()) {
      return NextResponse.json({ error: "Only upcoming menstrual WFH days can be cancelled" }, { status: 400 });
    }

    const updated = await withEmployeeLock(existing.employeeId, async (tx) => {
      // Conditional, so a double-clicked cancel can't credit the day back twice.
      const claimed = await tx.wfhRequest.updateMany({
        where: { id, status: "approved" },
        data: { status: "cancelled", decidedAt: now },
      });
      if (claimed.count === 0) return null;
      await tx.wfhLedgerEntry.create({
        data: {
          employeeId: existing.employeeId,
          kind: "menstrual",
          entryType: "adjustment",
          amount: 1,
          // Same date as the debit, so it lands in the same quarter's balance.
          effectiveDate: existing.wfhDate,
          reason: "Menstrual WFH cancelled",
        },
      });
      return tx.wfhRequest.findUnique({ where: { id } });
    });
    if (!updated) {
      return NextResponse.json({ error: "This day is already cancelled" }, { status: 409 });
    }
    return NextResponse.json({ request: updated });
  }

  if (existing.status !== "pending") {
    return NextResponse.json({ error: "Only pending requests can be cancelled" }, { status: 400 });
  }

  // Conditional, so a cancel racing an approval can't overwrite it and strand the debit.
  const claimed = await prisma.wfhRequest.updateMany({
    where: { id, status: "pending" },
    data: { status: "cancelled", decidedAt: new Date() },
  });
  if (claimed.count === 0) {
    return NextResponse.json({ error: "Only pending requests can be cancelled" }, { status: 409 });
  }
  const updated = await prisma.wfhRequest.findUnique({ where: { id } });

  after(() => notifyWfhCancelled(id));
  return NextResponse.json({ request: updated });
}
