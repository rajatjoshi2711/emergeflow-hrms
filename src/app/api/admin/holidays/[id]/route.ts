import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { prisma } from "@/lib/db";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  await prisma.floatingHolidaySelection.deleteMany({ where: { holidayId: id } });
  await prisma.holiday.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}

const editHolidaySchema = z.object({
  name: z.string().trim().min(1),
  holidayDate: z.string(),
  holidayType: z.enum(["fixed", "floating"]),
});

/** Edits a holiday's name, date or type. The date must stay in the holiday's year. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = editHolidaySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the form and try again" }, { status: 400 });
  }

  const holiday = await prisma.holiday.findUnique({ where: { id } });
  if (!holiday) {
    return NextResponse.json({ error: "Holiday not found" }, { status: 404 });
  }

  const holidayDate = new Date(`${parsed.data.holidayDate}T00:00:00.000Z`);
  if (Number.isNaN(holidayDate.getTime()) || holidayDate.getUTCFullYear() !== holiday.applicableYear) {
    return NextResponse.json(
      { error: `The date must be in ${holiday.applicableYear}. Add a new holiday for another year.` },
      { status: 400 }
    );
  }

  await prisma.$transaction([
    // A floating holiday turned fixed applies to everyone, so personal requests for it end.
    ...(holiday.holidayType === "floating" && parsed.data.holidayType === "fixed"
      ? [
          prisma.floatingHolidaySelection.updateMany({
            where: { holidayId: id, status: { in: ["pending", "approved"] } },
            data: { status: "cancelled" },
          }),
        ]
      : []),
    prisma.holiday.update({
      where: { id },
      data: { name: parsed.data.name, holidayDate, holidayType: parsed.data.holidayType },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
