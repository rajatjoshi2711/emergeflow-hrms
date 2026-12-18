import Link from "next/link";
import { currentYearInIndia } from "@/lib/today";
import { requirePageRole } from "@/lib/page-access";
import { getHolidayPolicy, getHolidaysForYear } from "@/lib/holidays";
import { PageHeader } from "@/components/shell/PageHeader";
import { AdminHolidayManager } from "@/components/AdminHolidayManager";

export default async function HolidayAdminPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requirePageRole(["admin", "hr"]);
  // This year or next, so next year's calendar can be set up ahead of time.
  const thisYear = currentYearInIndia();
  const year = Number((await searchParams).year) === thisYear + 1 ? thisYear + 1 : thisYear;
  const [holidays, policy] = await Promise.all([getHolidaysForYear(year), getHolidayPolicy(year)]);

  return (
    <>
      <PageHeader
        title="Holiday calendar"
        description="Fixed holidays apply to everyone. Floating holidays are a pool each employee picks from, up to the cap."
        actions={
          <div className="flex gap-2">
            {[thisYear, thisYear + 1].map((y) => (
              <Link
                key={y}
                href={y === thisYear ? "/admin/holidays" : `/admin/holidays?year=${y}`}
                className={`ef-btn ef-btn-sm ${y === year ? "ef-btn-primary" : "ef-btn-secondary"}`}
                aria-current={y === year ? "page" : undefined}
              >
                {y}
              </Link>
            ))}
          </div>
        }
      />
      <AdminHolidayManager year={year} holidays={holidays} maxFloatingHolidaysPerEmp={policy?.maxFloatingHolidaysPerEmp ?? 0} />
    </>
  );
}
