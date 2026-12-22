import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { withEmployeeLock } from "@/lib/db";
import { isChecklistKey, missingSteps } from "@/lib/joining-checklist";

/** The signed-in new joiner, if their checklist is still open. */
async function openChecklistSession() {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) } as const;
  if (session.mustChangePassword || session.needsOnboarding) {
    return { error: NextResponse.json({ error: "Finish your onboarding form first" }, { status: 403 }) } as const;
  }
  if (!session.needsChecklist) {
    return { error: NextResponse.json({ error: "Your checklist is already complete" }, { status: 409 }) } as const;
  }
  return { session } as const;
}

/** Ticks or unticks one step. */
export async function PUT(request: Request) {
  const open = await openChecklistSession();
  if ("error" in open) return open.error;
  const { employeeId } = open.session;

  const body = await request.json().catch(() => null);
  const itemKey = body?.key;
  if (!isChecklistKey(itemKey) || typeof body?.done !== "boolean") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Under the lock, so a late untick can't land after the checklist is finished.
  const saved = await withEmployeeLock(employeeId, async (tx) => {
    const employee = await tx.employee.findUnique({ where: { id: employeeId }, select: { checklistCompletedAt: true } });
    if (!employee || employee.checklistCompletedAt) return false;
    if (body.done) {
      await tx.checklistItem.upsert({
        where: { employeeId_itemKey: { employeeId, itemKey } },
        update: {},
        create: { employeeId, itemKey },
      });
    } else {
      await tx.checklistItem.deleteMany({ where: { employeeId, itemKey } });
    }
    return true;
  });
  if (!saved) return NextResponse.json({ error: "Your checklist is already complete" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

/** Finishes the checklist, which opens the rest of the portal. Every step but the optional one must be ticked. */
export async function POST() {
  const open = await openChecklistSession();
  if ("error" in open) return open.error;
  const { employeeId } = open.session;

  const missing = await withEmployeeLock(employeeId, async (tx) => {
    const items = await tx.checklistItem.findMany({ where: { employeeId }, select: { itemKey: true } });
    const left = missingSteps(items.map((i) => i.itemKey)).length;
    if (left === 0) {
      await tx.employee.updateMany({
        where: { id: employeeId, checklistCompletedAt: null },
        data: { checklistCompletedAt: new Date() },
      });
    }
    return left;
  });
  if (missing > 0) {
    return NextResponse.json({ error: `${missing} required ${missing === 1 ? "step is" : "steps are"} still open` }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
