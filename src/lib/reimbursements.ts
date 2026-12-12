import { prisma } from "@/lib/db";
import { nextSettlementDate } from "@/lib/reimbursement-rules";

/** Fixed holidays for this year and next, as YYYY-MM-DD strings, for settlement dates. */
export async function fixedHolidaySet(year: number): Promise<Set<string>> {
  const holidays = await prisma.holiday.findMany({
    where: { holidayType: "fixed", applicableYear: { in: [year, year + 1] } },
    select: { holidayDate: true },
  });
  return new Set(holidays.map((h) => h.holidayDate.toISOString().slice(0, 10)));
}

/** When a claim submitted today should expect to be paid. */
export async function estimatedSettlementFor(submitted: Date): Promise<Date> {
  return nextSettlementDate(submitted, await fixedHolidaySet(submitted.getUTCFullYear()));
}
