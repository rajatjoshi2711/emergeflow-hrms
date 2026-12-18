import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { parseCalendarDate } from "@/lib/leave-rules";

const createHolidaySchema = z.object({
  name: z.string().min(1),
  holidayDate: z.string(),
  holidayType: z.enum(["fixed", "floating"]),
  // Ignored: the year always comes from the date itself.
  applicableYear: z.number().int().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createHolidaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const holidayDate = parseCalendarDate(parsed.data.holidayDate);
  if (!holidayDate) {
    return NextResponse.json({ error: "Enter a valid date" }, { status: 400 });
  }

  const holiday = await prisma.holiday.create({
    data: {
      name: parsed.data.name.trim(),
      holidayDate,
      holidayType: parsed.data.holidayType,
      // A holiday belongs to the year of its date, whichever year's page it was added from.
      applicableYear: holidayDate.getUTCFullYear(),
    },
  });

  return NextResponse.json({ holiday }, { status: 201 });
}
