import type { Db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import {
  LONG_ABSENCE_NOTICE_MONTHS,
  MAX_CONSECUTIVE_DAYS_AWAY,
  isPolicy2027,
  longAbsenceNoticeDate,
  longestRunAway,
} from "@/lib/leave-rules";

const ACTIVE = ["pending", "approved"] as const;

function shiftDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

/**
 * Enforces the 2027 policy limit: at most 5 working days in a row away from the office,
 * Casual, Sick, carried-forward leave, leave without pay and WFH all counting. A longer
 * absence is allowed only when its first day is at least 2 months away. Returns an error
 * message, or null when the request is fine. Call inside the employee's lock.
 */
export async function consecutiveAwayError(
  db: Db,
  employeeId: string,
  newDays: Date[],
  today: Date
): Promise<string | null> {
  if (newDays.length === 0) return null;
  const sorted = [...newDays].sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!isPolicy2027(last)) return null;
  if (first.getTime() >= longAbsenceNoticeDate(today).getTime()) return null;

  // Wide enough that any run touching the new days fits inside it.
  const from = shiftDays(first, -21);
  const to = shiftDays(last, 21);

  const [leaveDays, wfhDays, fixedHolidays, floating] = await Promise.all([
    db.leaveRequestDay.findMany({
      where: { leaveDate: { gte: from, lte: to }, leaveRequest: { employeeId, status: { in: [...ACTIVE] } } },
      select: { leaveDate: true },
    }),
    db.wfhRequest.findMany({
      where: { employeeId, wfhDate: { gte: from, lte: to }, status: { in: [...ACTIVE] } },
      select: { wfhDate: true },
    }),
    db.holiday.findMany({
      where: { holidayType: "fixed", holidayDate: { gte: from, lte: to } },
      select: { holidayDate: true },
    }),
    db.floatingHolidaySelection.findMany({
      where: { employeeId, status: { in: [...ACTIVE] }, holiday: { holidayDate: { gte: from, lte: to } } },
      select: { holiday: { select: { holidayDate: true } } },
    }),
  ]);

  const booked = [...leaveDays.map((d) => d.leaveDate), ...wfhDays.map((w) => w.wfhDate)];
  const daysOff = [...fixedHolidays.map((h) => h.holidayDate), ...floating.map((f) => f.holiday.holidayDate)];
  const run = longestRunAway(sorted, booked, daysOff);
  if (run <= MAX_CONSECUTIVE_DAYS_AWAY) return null;

  return (
    `This would make ${run} working days in a row away from the office, counting leave and WFH you already have. ` +
    `The limit is ${MAX_CONSECUTIVE_DAYS_AWAY}. Longer absences must be agreed with your manager and requested at least ` +
    `${LONG_ABSENCE_NOTICE_MONTHS} months ahead, so from ${formatDate(longAbsenceNoticeDate(today))} onwards.`
  );
}
