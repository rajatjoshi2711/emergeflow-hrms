/**
 * Reimbursements are settled twice a month: on the 15th and on the last day of the
 * month. A 15th that falls on a weekend or fixed holiday moves forward to the next
 * working day; a month end that does moves back to the last working day.
 * All dates are UTC calendar days; fixed holidays are YYYY-MM-DD strings.
 */

export const MAX_PROOF_BYTES = 4 * 1024 * 1024;
export const ALLOWED_PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

function key(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isWorkingDay(date: Date, fixedHolidays: Set<string>): boolean {
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !fixedHolidays.has(key(date));
}

/** The settlement date for the 15th of a month, moved forward past non-working days. */
export function midMonthSettlement(year: number, month: number, fixedHolidays: Set<string>): Date {
  const date = new Date(Date.UTC(year, month, 15));
  while (!isWorkingDay(date, fixedHolidays)) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

/** The settlement date for the end of a month, moved back past non-working days. */
export function monthEndSettlement(year: number, month: number, fixedHolidays: Set<string>): Date {
  const date = new Date(Date.UTC(year, month + 1, 0));
  while (!isWorkingDay(date, fixedHolidays)) date.setUTCDate(date.getUTCDate() - 1);
  return date;
}

/** The first settlement date on or after the day a claim is submitted. */
export function nextSettlementDate(submitted: Date, fixedHolidays: Set<string>): Date {
  const day = new Date(Date.UTC(submitted.getUTCFullYear(), submitted.getUTCMonth(), submitted.getUTCDate()));
  for (let offset = 0; offset < 3; offset++) {
    const year = day.getUTCFullYear();
    const month = day.getUTCMonth() + offset;
    for (const candidate of [midMonthSettlement(year, month, fixedHolidays), monthEndSettlement(year, month, fixedHolidays)]) {
      if (candidate.getTime() >= day.getTime()) return candidate;
    }
  }
  throw new Error("No settlement date found");
}
