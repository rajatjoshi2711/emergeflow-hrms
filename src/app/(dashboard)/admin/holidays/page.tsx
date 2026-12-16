import { currentYearInIndia } from "@/lib/today";
import { requirePageRole } from "@/lib/page-access";
import { getHolidayPolicy, getHolidaysForYear } from "@/lib/holidays";
import { PageHeader } from "@/components/shell/PageHeader";
import { AdminHolidayManager } from "@/components/AdminHolidayManager";

export default async function HolidayAdminPage() {
  await requirePageRole(["admin", "hr"]);
  const year = currentYearInIndia();
  const [holidays, policy] = await Promise.all([getHolidaysForYear(year), getHolidayPolicy(year)]);

  return (
    <>
      <PageHeader
        title="Holiday calendar"
        description="Fixed holidays apply to everyone. Floating holidays are a pool each employee picks from, up to the cap."
      />
      <AdminHolidayManager year={year} holidays={holidays} maxFloatingHolidaysPerEmp={policy?.maxFloatingHolidaysPerEmp ?? 0} />
    </>
  );
}
