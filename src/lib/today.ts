/**
 * Everyone using the app works in India (UTC+5:30), and every date is stored as a UTC
 * calendar day. "Today" must be India's calendar day: between 00:00 and 05:30 IST the
 * UTC date is still yesterday, which used to put the 1st of the month in the previous one.
 */
const INDIA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** Today's date in India, as UTC midnight (the stored date format). */
export function todayInIndia(now: Date = new Date()): Date {
  const india = new Date(now.getTime() + INDIA_OFFSET_MS);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), india.getUTCDate()));
}

/** The current calendar year in India. */
export function currentYearInIndia(now: Date = new Date()): number {
  return todayInIndia(now).getUTCFullYear();
}
