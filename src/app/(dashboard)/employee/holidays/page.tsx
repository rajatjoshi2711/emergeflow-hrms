import { getSession } from "@/lib/auth";
import { getFloatingSelections, getHolidayPolicy, getHolidaysForYear } from "@/lib/holidays";
import { PageHeader } from "@/components/shell/PageHeader";
import { HolidayCalendar } from "@/components/HolidayCalendar";

export default async function HolidaysPage() {
  const session = await getSession();
  if (!session) return null;

  const year = new Date().getFullYear();
  const [holidays, policy, selections] = await Promise.all([
    getHolidaysForYear(year),
    getHolidayPolicy(year),
    getFloatingSelections(session.employeeId, year),
  ]);
  const cap = policy?.maxFloatingHolidaysPerEmp ?? 0;

  return (
    <>
      <PageHeader
        title={`Holidays ${year}`}
        description={`Fixed holidays apply to everyone. Request up to ${cap} floating holiday${cap === 1 ? "" : "s"}, at least a week ahead. Your approver signs off on each one.`}
      />
      <HolidayCalendar
        fixedHolidays={holidays.filter((h) => h.holidayType === "fixed")}
        floatingHolidays={holidays.filter((h) => h.holidayType === "floating")}
        selections={selections.map((s) => ({ holidayId: s.holidayId, status: s.status }))}
        cap={cap}
      />
    </>
  );
}
