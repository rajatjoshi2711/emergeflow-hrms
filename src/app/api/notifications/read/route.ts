import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Marks one notification ({ id }) or all of them ({ all: true }) as read. Only your own. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const where =
    body?.all === true
      ? { recipientId: session.employeeId, readAt: null }
      : typeof body?.id === "string"
        ? { id: body.id, recipientId: session.employeeId, readAt: null }
        : null;
  if (!where) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  await prisma.notification.updateMany({ where, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
