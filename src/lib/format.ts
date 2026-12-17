/**
 * Display names for leave types. Stored codes are unchanged: planned is shown as
 * Casual, unplanned as Sick, unpaid as Leave without pay.
 */
export const LEAVE_LABEL: Record<string, string> = {
  planned: "Casual",
  unplanned: "Sick",
  unpaid: "Leave without pay",
  carried_forward: "Carried forward",
};

type DayLike = { leaveDate: Date; dayPart: string };

/**
 * Every date in the UI is shown as DD MMMM YYYY, for example 05 December 2026.
 * Dates are stored as UTC calendar days, so always format in UTC.
 */
export function formatDate(date: Date | string): string {
  const d = new Date(date);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = d.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return `${day} ${month} ${d.getUTCFullYear()}`;
}

export function formatDateRange(days: DayLike[]): string {
  const dates = days.map((d) => new Date(d.leaveDate)).sort((a, b) => a.getTime() - b.getTime());
  if (dates.length === 0) return "";
  if (dates.length === 1) {
    const label = formatDate(dates[0]);
    return days[0].dayPart === "full" ? label : `${label} (${days[0].dayPart.replace("_", " ")})`;
  }
  return `${formatDate(dates[0])} - ${formatDate(dates[dates.length - 1])}`;
}

export function dayCount(days: DayLike[]): number {
  return days.reduce((sum, day) => sum + (day.dayPart === "full" ? 1 : 0.5), 0);
}

/** Money in Indian rupees, for example ₹1,250.50. */
export function formatAmount(amount: number | string | { toString(): string }): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(
    Number(amount.toString())
  );
}
