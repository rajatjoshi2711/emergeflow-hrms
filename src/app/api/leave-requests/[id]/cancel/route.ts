import { after, NextResponse } from "next/server";
import { notifyLeaveCancelled } from "@/lib/notifications";
import { getSession } from "@/lib/auth";
import { withdrawLeaveRequest } from "@/lib/leave";
import { todayInIndia } from "@/lib/today";

/** Withdraws the caller's own leave: pending at any time, approved until its first day. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await withdrawLeaveRequest(id, session.employeeId, todayInIndia());
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  after(() => notifyLeaveCancelled(id, result.wasApproved === true));
  return NextResponse.json({ ok: true });
}
