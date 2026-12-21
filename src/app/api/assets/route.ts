import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import { parseAssetInput } from "@/lib/asset-input";
import { Prisma } from "@/generated/prisma/client";

/** Records an asset issued to an employee. HR and admins only. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const checked = await parseAssetInput(await request.json().catch(() => null));
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  const { input } = checked;

  try {
    const asset = await prisma.asset.create({
      data: { ...checked.data, recordedById: session.employeeId },
      select: { id: true },
    });
    return NextResponse.json({ id: asset.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: `${input.assetCode} is already issued to someone. Mark it returned first.` }, { status: 409 });
    }
    throw error;
  }
}
