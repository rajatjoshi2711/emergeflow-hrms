import Link from "next/link";
import { currentYearInIndia, todayInIndia } from "@/lib/today";
import { getSession } from "@/lib/auth";
import { getFloatingSelections, getHolidayPolicy, getHolidaysForYear } from "@/lib/holidays";
import { PageHeader } from "@/components/shell/PageHeader";
import { HolidayCalendar } from "@/components/HolidayCalendar";

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const session = await getSession();
  if (!session) return null;

  // Next year's calendar opens in December, so early-January floating holidays can be
  // requested with their week's notice.
  const thisYear = currentYearInIndia();
  const nextYearOpen = todayInIndia().getUTCMonth() === 11;
  const year = nextYearOpen && Number((await searchParams).year) === thisYear + 1 ? thisYear + 1 : thisYear;
  const [holidays, policy, selections] = await Promise.all([
    getHolidaysForYear(year),
    getHolidayPolicy(year),
    getFloatingSelections(session.employeeId, year),
  ]);
  const cap = policy?.maxFloatingHolidaysPerEmp ?? 0;

  return (
    <>
      <PageHeader
        title="Holidays"
        description={`${year}. Fixed holidays apply to everyone. Request up to ${cap} floating holiday${cap === 1 ? "" : "s"}, at least a week ahead. Your approver signs off on each one.`}
      />
      {nextYearOpen && (
        <p className="ef-small mb-4">
          {year === thisYear ? (
            <Link href={`/employee/holidays?year=${thisYear + 1}`} className="ef-btn ef-btn-secondary ef-btn-sm">See {thisYear + 1} holidays</Link>
          ) : (
            <Link href="/employee/holidays" className="ef-btn ef-btn-secondary ef-btn-sm">Back to {thisYear}</Link>
          )}
        </p>
      )}
      <HolidayCalendar
        fixedHolidays={holidays.filter((h) => h.holidayType === "fixed")}
        floatingHolidays={holidays.filter((h) => h.holidayType === "floating")}
        selections={selections.map((s) => ({ holidayId: s.holidayId, status: s.status }))}
        cap={cap}
      />
    </>
  );
}
