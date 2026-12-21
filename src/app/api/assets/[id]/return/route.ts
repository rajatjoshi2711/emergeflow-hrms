import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";

/** Marks an asset returned. It stays in the database, hidden from the dashboard. HR and admins only. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const { id } = await context.params;
  const updated = await prisma.asset.updateMany({ where: { id, returnedAt: null }, data: { returnedAt: new Date() } });
  if (updated.count === 0) return NextResponse.json({ error: "Asset not found or already returned" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
