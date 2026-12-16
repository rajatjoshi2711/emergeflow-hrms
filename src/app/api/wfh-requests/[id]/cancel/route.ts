import { todayInIndia } from "@/lib/today";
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
    const today = todayInIndia(now);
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

  // Regular WFH: pending at any time, approved until the day itself.
  const result = await withEmployeeLock(existing.employeeId, async (tx) => {
    // Conditional updates, so a withdrawal racing an approval can't strand the debit.
    const pending = await tx.wfhRequest.updateMany({
      where: { id, status: "pending" },
      data: { status: "cancelled", decidedAt: new Date() },
    });
    if (pending.count === 1) return { ok: true, wasApproved: false } as const;

    if (existing.wfhDate.getTime() <= todayInIndia().getTime()) {
      return { ok: false, error: "WFH can only be withdrawn before its day" } as const;
    }
    const approved = await tx.wfhRequest.updateMany({
      where: { id, status: "approved" },
      data: { status: "cancelled", decidedAt: new Date() },
    });
    if (approved.count === 0) {
      return { ok: false, error: "Only pending or upcoming approved WFH can be withdrawn" } as const;
    }

    // Undo exactly what approval did: an adjustment in the ledger, and "used" back down.
    await tx.wfhLedgerEntry.create({
      data: {
        employeeId: existing.employeeId,
        entryType: "adjustment",
        amount: 1,
        effectiveDate: new Date(),
        reason: `Withdrew approved WFH request ${id}`,
      },
    });
    await tx.wfhBalance.update({
      where: { employeeId_year: { employeeId: existing.employeeId, year: existing.wfhDate.getUTCFullYear() } },
      data: { used: { decrement: 1 } },
    });
    return { ok: true, wasApproved: true } as const;
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  after(() => notifyWfhCancelled(id, result.wasApproved));
  return NextResponse.json({ ok: true });
}
