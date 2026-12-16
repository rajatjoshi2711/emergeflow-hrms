// Pure accrual math - no Prisma/IO here, so this stays easy to unit test.

export const FULL_TIME_QUARTERLY_LEAVE_PER_TYPE = 2; // planned, and separately unplanned
export const INTERN_MONTHLY_LEAVE_PER_TYPE = 1; // planned, and separately unplanned
export const MONTHLY_WFH_CREDIT = 2; // every employee, regardless of employment type
export const MONTHLY_MENSTRUAL_WFH_CREDIT = 2; // female employees and interns; lapses at month end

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

/**
 * Menstrual WFH is credited monthly and lapses at the end of the same month, so
 * only the current month is ever worth crediting. Anything owed for an earlier
 * month would have lapsed already. Empty if the employee has not joined yet.
 */
export function menstrualAccrualPeriodStarts(joinDate: Date, today: Date): Date[] {
  const { start } = monthBounds(today);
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

/** True when the holiday is at least a week away from today (both UTC calendar days). */
export function hasFloatingNotice(holidayDate: Date, today: Date): boolean {
  const latest = new Date(today);
  latest.setUTCDate(latest.getUTCDate() + FLOATING_MIN_NOTICE_DAYS);
  return holidayDate.getTime() >= latest.getTime();
}
