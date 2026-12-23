import { todayInIndia } from "@/lib/today";
import { requirePageRole } from "@/lib/page-access";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shell/PageHeader";
import { TeamCalendar, type CalendarEntry } from "@/components/TeamCalendar";

function parseMonth(value: string | undefined): { year: number; month: number } {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) return { year: Number(match[1]), month };
  }
  const now = todayInIndia();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

export default async function TeamCalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requirePageRole(["admin", "hr"]);
  const { year, month } = parseMonth((await searchParams).month);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const active = ["pending", "approved"] as const;
  const person = { select: { name: true, employeeCode: true } };

  const [leaveDays, wfh, floating, holidays, employees] = await Promise.all([
    prisma.leaveRequestDay.findMany({
      where: {
        leaveDate: { gte: start, lt: end },
        leaveRequest: { status: { in: [...active] }, employee: { status: "active" } },
      },
      include: { leaveRequest: { select: { id: true, status: true, reason: true, leaveType: true, employee: person } } },
    }),
    prisma.wfhRequest.findMany({
      where: { wfhDate: { gte: start, lt: end }, status: { in: [...active] }, employee: { status: "active" } },
      include: { employee: person },
    }),
    prisma.floatingHolidaySelection.findMany({
      where: {
        holiday: { holidayDate: { gte: start, lt: end } },
        status: { in: [...active] },
        employee: { status: "active" },
      },
      include: { employee: person, holiday: { select: { name: true, holidayDate: true } } },
    }),
    prisma.holiday.findMany({ where: { holidayDate: { gte: start, lt: end } }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({
      where: { status: "active" },
      orderBy: { name: "asc" },
      select: { name: true, employeeCode: true },
    }),
  ]);

  const entries: CalendarEntry[] = [
    ...leaveDays.map((d) => ({
      id: `${d.leaveRequest.id}-${d.leaveDate.toISOString()}`,
      date: d.leaveDate.toISOString().slice(0, 10),
      kind: d.leaveRequest.leaveType.code,
      status: d.leaveRequest.status as "pending" | "approved",
      dayPart: d.dayPart,
      name: d.leaveRequest.employee.name,
      employeeCode: d.leaveRequest.employee.employeeCode,
      reason: d.leaveRequest.reason ?? "",
    })),
    ...wfh.map((w) => ({
      id: w.id,
      date: w.wfhDate.toISOString().slice(0, 10),
      kind: w.kind === "menstrual" ? ("wfh_menstrual" as const) : ("wfh" as const),
      status: w.status as "pending" | "approved",
      dayPart: "full" as const,
      name: w.employee.name,
      employeeCode: w.employee.employeeCode,
      reason: w.kind === "menstrual" ? "" : w.reason,
    })),
    ...floating.map((f) => ({
      id: `${f.employeeId}-${f.holidayId}`,
      date: f.holiday.holidayDate.toISOString().slice(0, 10),
      kind: "floating_holiday" as const,
      status: f.status as "pending" | "approved",
      dayPart: "full" as const,
      name: f.employee.name,
      employeeCode: f.employee.employeeCode,
      reason: f.holiday.name,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Team calendar"
        description="Everyone's leave, WFH and floating holidays for the month, approved and still waiting for approval."
      />
      <TeamCalendar
        year={year}
        month={month}
        entries={entries}
        employees={employees}
        holidays={holidays.map((h) => ({
          date: h.holidayDate.toISOString().slice(0, 10),
          name: h.name,
          floating: h.holidayType === "floating",
        }))}
      />
    </>
  );
}
