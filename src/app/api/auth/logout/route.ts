import { NextResponse } from "next/server";
import { clearSessionCookie, getSession, revokeAllSessions } from "@/lib/auth";

/** Signs out on every device, so a copied session cookie stops working too. */
export async function POST() {
  const session = await getSession();
  if (session) await revokeAllSessions(session.employeeId);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
