import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import { parseAssetInput } from "@/lib/asset-input";
import { Prisma } from "@/generated/prisma/client";

/** Edits an asset that's still issued. The type stays as it is. HR and admins only. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const { id } = await context.params;
  const asset = await prisma.asset.findUnique({ where: { id }, select: { type: true, returnedAt: true } });
  if (!asset || asset.returnedAt) return NextResponse.json({ error: "Asset not found or already returned" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const checked = await parseAssetInput({ ...(body ?? {}), type: asset.type });
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

  try {
    await prisma.asset.update({ where: { id }, data: checked.data });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: `${checked.input.assetCode} is already issued to someone else.` }, { status: 409 });
    }
    throw error;
  }
}
