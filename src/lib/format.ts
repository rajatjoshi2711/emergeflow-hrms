/**
 * Display names for leave types. Stored codes are unchanged: planned is shown as
 * Casual, unplanned as Sick, unpaid as Leave without pay.
 */
export const LEAVE_LABEL: Record<string, string> = {
  planned: "Casual",
  unplanned: "Sick",
  unpaid: "Leave without pay",
};

type DayLike = { leaveDate: Date; dayPart: string };

/** Dates are stored as UTC calendar days, so always format in UTC. */
export function formatDate(date: Date, withYear = false): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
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
