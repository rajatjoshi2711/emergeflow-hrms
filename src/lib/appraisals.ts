import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { isAppraisalDue } from "@/lib/appraisal-rules";
import { notifyAppraisalOpened } from "@/lib/notifications";

/** Admins run appraisals; everyone else (employees and HR) goes through one. */
export const APPRAISED_ROLES = ["employee", "hr"] as const;

/** The calendar year and month (1-12) of an India-time date. */
export function yearMonth(today: Date) {
  return { year: today.getUTCFullYear(), month: today.getUTCMonth() + 1 };
}

/** An appraisal can be filled in only during its own month, and only until submitted. */
export function isAppraisalOpen(appraisal: { year: number; month: number; submittedAt: Date | null }, today: Date) {
  const now = yearMonth(today);
  return appraisal.submittedAt === null && appraisal.year === now.year && appraisal.month === now.month;
}

/**
 * Opens this month's appraisal for one person if it is due and not open yet, and emails
 * them and the admins. Safe to call any number of times: the (person, year) unique index
 * means only the first call creates it, and only that call sends the emails.
 */
export async function openAppraisalIfDue(
  person: { id: string; joinDate: Date; appraisalMonth: number | null },
  today: Date
): Promise<boolean> {
  const { year, month } = yearMonth(today);
  if (!isAppraisalDue(person, year, month)) return false;
  try {
    const created = await prisma.appraisal.create({ data: { employeeId: person.id, year, month }, select: { id: true } });
    await notifyAppraisalOpened(created.id);
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

/** Daily job: opens every appraisal due this month. Runs from the 1st, and catches up if a run was missed. */
export async function openDueAppraisals(today: Date) {
  const { month } = yearMonth(today);
  const people = await prisma.employee.findMany({
    where: { status: "active", role: { in: [...APPRAISED_ROLES] }, appraisalMonth: month },
    select: { id: true, joinDate: true, appraisalMonth: true },
  });
  let opened = 0;
  for (const person of people) {
    if (await openAppraisalIfDue(person, today)) opened++;
  }
  return { checked: people.length, opened };
}
