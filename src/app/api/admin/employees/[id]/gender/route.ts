import { todayInIndia } from "@/lib/today";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { creditMenstrualWfh } from "@/lib/accrual";

const genderSchema = z.object({ gender: z.enum(["female", "male"]) });

/** Records gender for someone onboarded before it was collected, or corrects it. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = genderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Gender must be female or male" }, { status: 400 });
  }

  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }
  // HR manages people but never admin accounts.
  if (session.role !== "admin" && existing.role === "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const employee = await prisma.employee.update({ where: { id }, data: { gender: parsed.data.gender } });

  // Someone just recorded as female gets this month's menstrual WFH straight away.
  const credited = await creditMenstrualWfh(employee, todayInIndia());

  return NextResponse.json({ employee: { id: employee.id, gender: employee.gender }, menstrualCreditsWritten: credited });
}
