import { after, NextResponse } from "next/server";
import { notifyFloatingDecided } from "@/lib/notifications";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { decideFloatingHoliday } from "@/lib/holidays";

const decideSchema = z.object({
  employeeId: z.string(),
  holidayId: z.string(),
  decision: z.enum(["approved", "rejected"]),
});

/** An admin approves or rejects a floating holiday request. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const parsed = decideSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { employeeId, holidayId, decision } = parsed.data;
  const result = await decideFloatingHoliday(employeeId, holidayId, session.employeeId, decision);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  after(() => notifyFloatingDecided(employeeId, holidayId));
  return NextResponse.json({ ok: true });
}
