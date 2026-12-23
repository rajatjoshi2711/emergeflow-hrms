import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseCalendarDate } from "@/lib/leave-rules";
import { ASSET_TYPES, MAX_ASSET_TEXT, MAX_NOTE_LENGTH, MAX_SPECS_LENGTH } from "@/lib/assets";
import { Prisma } from "@/generated/prisma/client";

const text = z.string().trim().min(1).max(MAX_ASSET_TEXT);
const note = z.string().trim().max(MAX_NOTE_LENGTH).optional().default("");

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("laptop"),
    employeeId: z.string().min(1),
    company: text,
    assetCode: text,
    note,
    modelSpecs: z.string().trim().min(1).max(MAX_SPECS_LENGTH),
    issuedOn: z.string(),
    vendorName: text,
    cost: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
    costPlusGst: z.boolean(),
  }),
  z.object({ type: z.literal("monitor"), employeeId: z.string().min(1), company: text, assetCode: text, note }),
  z.object({ type: z.literal("mouse"), employeeId: z.string().min(1), company: text, assetCode: text, note }),
]);

/** Checks an add or edit form. Returns the fields to save, or an error. */
export async function parseAssetInput(body: unknown) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { error: "Fill in every field" } as const;
  const input = parsed.data;
  if (!ASSET_TYPES.includes(input.type)) return { error: "Invalid asset type" } as const;

  const employee = await prisma.employee.findUnique({ where: { id: input.employeeId }, select: { status: true } });
  if (!employee || employee.status !== "active") return { error: "Choose an active employee" } as const;

  let laptop = {};
  if (input.type === "laptop") {
    const issuedOn = parseCalendarDate(input.issuedOn);
    if (!issuedOn) return { error: "Enter the date issued" } as const;
    laptop = {
      modelSpecs: input.modelSpecs,
      issuedOn,
      vendorName: input.vendorName,
      cost: new Prisma.Decimal(input.cost),
      costPlusGst: input.costPlusGst,
    };
  }
  return {
    input,
    data: { type: input.type, employeeId: input.employeeId, company: input.company, assetCode: input.assetCode, note: input.note || null, ...laptop },
  } as const;
}

