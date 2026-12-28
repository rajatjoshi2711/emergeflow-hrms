// Pure accrual math - no Prisma/IO here, so this stays easy to unit test.

export const FULL_TIME_QUARTERLY_LEAVE_PER_TYPE = 2; // planned, and separately unplanned
export const INTERN_MONTHLY_LEAVE_PER_TYPE = 1; // planned, and separately unplanned
export const MONTHLY_WFH_CREDIT = 2; // every employee, regardless of employment type
export const MONTHLY_MENSTRUAL_WFH_CREDIT = 2; // female employees and interns; see menstrualWindow for lapsing

const QUARTER_START_MONTHS = [0, 3, 6, 9]; // Jan, Apr, Jul, Oct

/** Full-time employees accrue leave quarterly; interns monthly. WFH is monthly for everyone. */
export type Cadence = "quarterly" | "monthly";

export function toUtcDateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function isMonthStart(date: Date): boolean {
  return date.getUTCDate() === 1;
}

export function isQuarterStart(date: Date): boolean {
  return isMonthStart(date) && QUARTER_START_MONTHS.includes(date.getUTCMonth());
}

/** Start of the accrual period that contains `date`. */
export function periodStartFor(date: Date, cadence: Cadence): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return cadence === "monthly"
    ? new Date(Date.UTC(year, month, 1))
    : new Date(Date.UTC(year, month - (month % 3), 1));
}

export function nextPeriodStart(periodStart: Date, cadence: Cadence): Date {
  const step = cadence === "monthly" ? 1 : 3;
  return new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + step, 1));
}

/**
 * Every period start from the employee's join period through the period
 * containing `today`, bounded to `today`'s calendar year (everything lapses on
 * 31 December, so there is nothing to backfill from an earlier year).
 *
 * Returning the whole list rather than just today's period means a missed cron
 * run self-heals on the next one.
 */
export function accrualPeriodStarts(joinDate: Date, today: Date, cadence: Cadence): Date[] {
  const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const joinPeriod = periodStartFor(joinDate, cadence);
  const currentPeriod = periodStartFor(today, cadence);

  let cursor = joinPeriod.getTime() > yearStart.getTime() ? joinPeriod : yearStart;
  const periods: Date[] = [];
  while (cursor.getTime() <= currentPeriod.getTime()) {
    periods.push(cursor);
    cursor = nextPeriodStart(cursor, cadence);
  }
  return periods;
}

function daysBetween(start: Date, end: Date): number {
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

export function roundToHalf(amount: number): number {
  return Math.round(amount * 2) / 2;
}

/**
 * Credit for the period starting at `periodStart`.
 *
 * Anyone already employed when the period opens gets the full amount - the
 * credit is for the period ahead, not the one that just closed. Someone who
 * joins partway through gets the fraction of that period they will actually
 * be employed for.
 */
export function creditForPeriod(
  standardAmount: number,
  periodStart: Date,
  cadence: Cadence,
  joinDate: Date
): number {
  const periodEnd = nextPeriodStart(periodStart, cadence);
  if (joinDate.getTime() <= periodStart.getTime()) return standardAmount;
  if (joinDate.getTime() >= periodEnd.getTime()) return 0;

  const totalDays = daysBetween(periodStart, periodEnd);
  const employedDays = daysBetween(joinDate, periodEnd);
  return roundToHalf(standardAmount * (employedDays / totalDays));
}

/** [start, end) of the calendar month containing `date`. */
export function monthBounds(date: Date): { start: Date; end: Date } {
  const start = periodStartFor(date, "monthly");
  return { start, end: nextPeriodStart(start, "monthly") };
}

/** [start, end) of the calendar quarter containing `date`. */
export function quarterBounds(date: Date): { start: Date; end: Date } {
  const start = periodStartFor(date, "quarterly");
  return { start, end: nextPeriodStart(start, "quarterly") };
}

/**
 * The leave and WFH policy revised for 2027 takes effect on this day: carried-forward
 * leave, WFH lapsing quarterly, and the 5-day limit on consecutive days away.
 */
export const POLICY_2027_START = new Date(Date.UTC(2027, 0, 1));

export function isPolicy2027(date: Date): boolean {
  return date.getTime() >= POLICY_2027_START.getTime();
}

/**
 * The period menstrual WFH days can be used in before they lapse: the calendar month
 * until 2026, the calendar quarter from 2027.
 */
export function menstrualWindow(date: Date): { start: Date; end: Date } {
  return isPolicy2027(date) ? quarterBounds(date) : monthBounds(date);
}

/**
 * Menstrual WFH is credited monthly and lapses at the end of its window (see
 * menstrualWindow), so only months inside the current window are worth crediting.
 * Anything owed for earlier would have lapsed already. Empty if not joined yet.
 */
export function menstrualAccrualPeriodStarts(joinDate: Date, today: Date): Date[] {
  const { start } = menstrualWindow(today);
  return accrualPeriodStarts(joinDate, today, "monthly").filter((p) => p.getTime() >= start.getTime());
}

/**
 * The days in a leave range that actually count as leave: weekends (Saturday and
 * Sunday) and fixed holidays are dropped. Dates are UTC date-only values.
 */
/**
 * Parses a YYYY-MM-DD calendar day as UTC midnight, the way every date is stored.
 * Anything else (a timestamp, a timezone offset, 31 February) is rejected, so a stray
 * time of day can't slip past exact-date checks or land on the wrong day.
 */
export function parseCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

export function workingLeaveDates(dates: Date[], fixedHolidays: Date[]): Date[] {
  const holidayKeys = new Set(fixedHolidays.map((d) => d.toISOString().slice(0, 10)));
  return dates.filter((date) => {
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) return false;
    return !holidayKeys.has(date.toISOString().slice(0, 10));
  });
}

type BookedDay = { leaveDate: Date; dayPart: string };

/**
 * Days of a new leave request that clash with leave already pending or approved.
 * A full day clashes with anything on that date. Half days clash only with the
 * same half, so a first half and a second half can sit on the same day.
 */
export function clashingLeaveDays(newDates: Date[], newDayPart: string, booked: BookedDay[]): Date[] {
  return newDates.filter((date) => {
    const key = date.toISOString().slice(0, 10);
    return booked.some(
      (b) =>
        b.leaveDate.toISOString().slice(0, 10) === key &&
        (newDayPart === "full" || b.dayPart === "full" || b.dayPart === newDayPart)
    );
  });
}

/** Leave can be applied for at most this many days in the past (sick and leave without pay). */
export const MAX_PAST_LEAVE_DAYS = 15;

/** The earliest date leave can be applied for, given today as a UTC calendar day. */
export function earliestLeaveDate(today: Date): Date {
  const earliest = new Date(today);
  earliest.setUTCDate(earliest.getUTCDate() - MAX_PAST_LEAVE_DAYS);
  return earliest;
}

/** A floating holiday must be requested at least this many days before it falls. */
export const FLOATING_MIN_NOTICE_DAYS = 7;

/**
 * One-off exceptions: the holiday, and the last day it can be requested. The app went live
 * on 31 December 2026, too late to give a week's notice for New Year 2027.
 */
const FLOATING_LATE_REQUESTS: Record<string, string> = { "2027-01-01": "2027-01-06" };

/** The last day a late request is accepted for this holiday, or null when the usual notice applies. */
export function floatingLateRequestUntil(holidayDate: Date): Date | null {
  const until = FLOATING_LATE_REQUESTS[dayKey(holidayDate)];
  return until ? new Date(`${until}T00:00:00.000Z`) : null;
}

/**
 * True when the holiday can still be requested today (both UTC calendar days): at least a
 * week ahead, or up to its late-request date when it has one.
 */
export function hasFloatingNotice(holidayDate: Date, today: Date): boolean {
  const lateUntil = floatingLateRequestUntil(holidayDate);
  if (lateUntil) return today.getTime() <= lateUntil.getTime();
  const latest = new Date(today);
  latest.setUTCDate(latest.getUTCDate() + FLOATING_MIN_NOTICE_DAYS);
  return holidayDate.getTime() >= latest.getTime();
}

/** Share of last year's unused Casual + Sick leave that carries into the new year. */
export const CARRY_FORWARD_SHARE = 0.5;

/** Half of the unused total, rounded down to a half day: 7 unused carries 3.5, 3 carries 1.5. */
export function carriedForwardAmount(unusedTotal: number): number {
  if (unusedTotal <= 0) return 0;
  return Math.floor(unusedTotal * CARRY_FORWARD_SHARE * 2) / 2;
}

/** Most working days in a row someone can be away (leave and WFH combined). */
export const MAX_CONSECUTIVE_DAYS_AWAY = 5;
/** Longer absences are allowed when requested at least this many months ahead. */
export const LONG_ABSENCE_NOTICE_MONTHS = 2;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

/** The earliest first day of a long absence that counts as requested far enough ahead. */
export function longAbsenceNoticeDate(today: Date): Date {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + LONG_ABSENCE_NOTICE_MONTHS, today.getUTCDate()));
}

/**
 * The longest run of consecutive working days away that the new days would be part
 * of, counting days already booked. Weekends and `daysOff` (holidays) neither count
 * nor break a run, so Friday leave plus Monday WFH is two days in a row.
 */
export function longestRunAway(newDays: Date[], bookedDays: Date[], daysOff: Date[]): number {
  const away = new Set([...newDays, ...bookedDays].map(dayKey));
  const off = new Set(daysOff.map(dayKey));
  const isWorkingDay = (d: Date) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !off.has(dayKey(d));

  let longest = 0;
  for (const day of newDays) {
    let run = 1;
    for (const step of [-1, 1]) {
      let cursor = addDays(day, step);
      // Bounded walk: a run longer than this is far over the limit anyway.
      for (let i = 0; i < 60; i++, cursor = addDays(cursor, step)) {
        if (!isWorkingDay(cursor)) continue;
        if (!away.has(dayKey(cursor))) break;
        run++;
      }
    }
    longest = Math.max(longest, run);
  }
  return longest;
}

/** Interns get at most this many floating holidays a year, whatever the yearly cap. */
export const INTERN_FLOATING_HOLIDAYS = 1;

/**
 * How many floating holidays someone gets in `year`. Interns get one, whenever they join.
 * Full-time staff get the yearly cap; one who joins during the year gets the share of it
 * they are employed for, rounded to the nearest whole day (floating holidays are whole days).
 */
export function floatingHolidayAllowance(
  yearlyCap: number,
  employee: { employmentType: "full_time" | "intern"; joinDate: Date },
  year: number
): number {
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
  const joined = new Date(Date.UTC(employee.joinDate.getUTCFullYear(), employee.joinDate.getUTCMonth(), employee.joinDate.getUTCDate()));
  if (joined.getTime() >= yearEnd.getTime()) return 0;
  if (employee.employmentType === "intern") return Math.min(yearlyCap, INTERN_FLOATING_HOLIDAYS);
  if (joined.getTime() <= yearStart.getTime()) return yearlyCap;
  return Math.round((yearlyCap * daysBetween(joined, yearEnd)) / daysBetween(yearStart, yearEnd));
}
