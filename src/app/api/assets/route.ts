import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import { parseCalendarDate } from "@/lib/leave-rules";
import { ASSET_TYPES, MAX_ASSET_TEXT, MAX_SPECS_LENGTH } from "@/lib/assets";
import { Prisma } from "@/generated/prisma/client";

const text = z.string().trim().min(1).max(MAX_ASSET_TEXT);

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("laptop"),
    employeeId: z.string().min(1),
    company: text,
    assetCode: text,
    modelSpecs: z.string().trim().min(1).max(MAX_SPECS_LENGTH),
    issuedOn: z.string(),
    vendorName: text,
    cost: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
    costPlusGst: z.boolean(),
  }),
  z.object({ type: z.literal("monitor"), employeeId: z.string().min(1), company: text, assetCode: text }),
  z.object({ type: z.literal("mouse"), employeeId: z.string().min(1), company: text, assetCode: text }),
]);

/** Records an asset issued to an employee. HR and admins only. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Fill in every field" }, { status: 400 });
  const input = parsed.data;
  if (!ASSET_TYPES.includes(input.type)) return NextResponse.json({ error: "Invalid asset type" }, { status: 400 });

  const employee = await prisma.employee.findUnique({ where: { id: input.employeeId }, select: { status: true } });
  if (!employee || employee.status !== "active") return NextResponse.json({ error: "Choose an active employee" }, { status: 400 });

  let laptop = {};
  if (input.type === "laptop") {
    const issuedOn = parseCalendarDate(input.issuedOn);
    if (!issuedOn) return NextResponse.json({ error: "Enter the date issued" }, { status: 400 });
    laptop = {
      modelSpecs: input.modelSpecs,
      issuedOn,
      vendorName: input.vendorName,
      cost: new Prisma.Decimal(input.cost),
      costPlusGst: input.costPlusGst,
    };
  }

  try {
    const asset = await prisma.asset.create({
      data: {
        type: input.type,
        employeeId: input.employeeId,
        company: input.company,
        assetCode: input.assetCode,
        recordedById: session.employeeId,
        ...laptop,
      },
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
