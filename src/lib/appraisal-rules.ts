// Pure appraisal date rules, no IO, so they stay easy to unit test.

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Appraisals open from this month on. Nothing opens for earlier months. */
export const APPRAISALS_START = { year: 2027, month: 1 };

/** Joined on the 1st to 15th: that month. Joined on the 16th or later: the next month. */
export function appraisalMonthFor(joinDate: Date): number {
  const month = joinDate.getUTCMonth() + 1;
  return joinDate.getUTCDate() <= 15 ? month : (month % 12) + 1;
}

/** The first appraisal, about a year after joining: 3 Dec 2026 gives Dec 2027, 23 Dec 2026 gives Jan 2028. */
export function firstAppraisal(joinDate: Date): { year: number; month: number } {
  const index =
    joinDate.getUTCFullYear() * 12 + joinDate.getUTCMonth() + (joinDate.getUTCDate() <= 15 ? 0 : 1) + 12;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Whether someone's appraisal opens in this year and month. */
export function isAppraisalDue(
  person: { joinDate: Date; appraisalMonth: number | null },
  year: number,
  month: number
): boolean {
  if (person.appraisalMonth !== month) return false;
  if (year * 12 + month < APPRAISALS_START.year * 12 + APPRAISALS_START.month) return false;
  const first = firstAppraisal(person.joinDate);
  return year * 12 + month >= first.year * 12 + first.month;
}
