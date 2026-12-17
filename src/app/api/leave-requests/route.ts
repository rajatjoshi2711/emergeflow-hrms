import { todayInIndia } from "@/lib/today";
import { after, NextResponse } from "next/server";
import { notifyLeaveSubmitted } from "@/lib/notifications";
import { z } from "zod";
import { prisma, withEmployeeLock, type Db } from "@/lib/db";
import { getSession } from "@/lib/auth";

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
import { LEAVE_LABEL } from "@/lib/format";
import {
  MAX_PAST_LEAVE_DAYS,
  clashingLeaveDays,
  earliestLeaveDate,
  parseCalendarDate,
  workingLeaveDates,
} from "@/lib/leave-rules";
import { formatDate } from "@/lib/format";
import { consecutiveAwayError } from "@/lib/away-days";
import { LEAVE_TYPE_ID, dayAmount, enumerateDates, getLeaveBalance } from "@/lib/leave";

const createRequestSchema = z.object({
  leaveCode: z.enum(["planned", "unplanned", "unpaid", "carried_forward"]),
  startDate: z.string(),
  endDate: z.string(),
  dayPart: z.enum(["full", "first_half", "second_half"]).default("full"),
  reason: z.string().trim().min(1),
});

function startOfToday(): Date {
  return todayInIndia();
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const requests = await prisma.leaveRequest.findMany({
    where: { employeeId: session.employeeId },
    include: { days: true, leaveType: true },
    orderBy: { requestedAt: "desc" },
  });

  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  // Every check and the insert run under one per-employee lock, so two submissions at
  // once can't both pass the clash and balance checks. `prisma` below is the transaction.
  return withEmployeeLock(session.employeeId, (tx) => createRequest(request, session, tx));
}

async function createRequest(request: Request, session: Session, prisma: Db) {

  const body = await request.json().catch(() => null);
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    const missingReason = parsed.error.issues.some((issue) => issue.path[0] === "reason");
    return NextResponse.json({ error: missingReason ? "Give a reason for the leave" : "Invalid request" }, { status: 400 });
  }

  const { leaveCode, dayPart, reason } = parsed.data;
  const startDate = parseCalendarDate(parsed.data.startDate);
  const endDate = parseCalendarDate(parsed.data.endDate);

  if (!startDate || !endDate || startDate > endDate) {
    return NextResponse.json({ error: "Invalid date range" }, { status: 400 });
  }

  const year = startDate.getUTCFullYear();
  if (endDate.getUTCFullYear() !== year) {
    return NextResponse.json(
      { error: "Requests can't span across two calendar years" },
      { status: 400 }
    );
  }

  // Only working days count: weekends and fixed holidays inside the range are skipped.
  const fixedHolidays = await prisma.holiday.findMany({
    where: { applicableYear: year, holidayType: "fixed" },
    select: { holidayDate: true },
  });
  const dates = workingLeaveDates(
    enumerateDates(startDate, endDate),
    fixedHolidays.map((h) => h.holidayDate)
  );
  if (dates.length === 0) {
    return NextResponse.json(
      { error: "Those dates are all weekends or holidays, so there is no leave to apply for" },
      { status: 400 }
    );
  }

  if (dates.length > 1 && dayPart !== "full") {
    return NextResponse.json(
      { error: "Half-day requests must be a single day" },
      { status: 400 }
    );
  }

  // No overlapping leave: pending and approved requests both hold their days.
  const booked = await prisma.leaveRequestDay.findMany({
    where: {
      leaveDate: { in: dates },
      leaveRequest: { employeeId: session.employeeId, status: { in: ["pending", "approved"] } },
    },
    select: { leaveDate: true, dayPart: true },
  });
  const clashes = clashingLeaveDays(dates, dayPart, booked);
  if (clashes.length > 0) {
    return NextResponse.json(
      {
        error: `You already have leave applied on ${clashes.map((c) => formatDate(c)).join(", ")}. Cancel that request first, or pick other dates.`,
      },
      { status: 409 }
    );
  }

  // A floating holiday already requested or approved for a day also holds that day.
  const floatingTaken = await prisma.floatingHolidaySelection.findMany({
    where: {
      employeeId: session.employeeId,
      status: { in: ["pending", "approved"] },
      holiday: { holidayDate: { in: dates } },
    },
    include: { holiday: true },
  });
  if (floatingTaken.length > 0) {
    return NextResponse.json(
      {
        error: `You already have a floating holiday on ${floatingTaken
          .map((f) => `${formatDate(f.holiday.holidayDate)} (${f.holiday.name})`)
          .join(", ")}. Withdraw it first, or pick other dates.`,
      },
      { status: 409 }
    );
  }

  const today = startOfToday();
  const earliest = earliestLeaveDate(today);
  if (startDate.getTime() < earliest.getTime()) {
    return NextResponse.json(
      {
        error: `Leave can only be applied up to ${MAX_PAST_LEAVE_DAYS} days in the past. The earliest date you can pick is ${formatDate(earliest)}.`,
      },
      { status: 400 }
    );
  }
  const isRetroactive = dates.some((date) => date.getTime() < today.getTime());

  // Carried-forward leave is planned leave too, so the same no-past-dates rule applies.
  if ((leaveCode === "planned" || leaveCode === "carried_forward") && isRetroactive) {
    return NextResponse.json(
      { error: `${LEAVE_LABEL[leaveCode]} leave can't be requested for past dates` },
      { status: 400 }
    );
  }

  const leaveTypeId = LEAVE_TYPE_ID[leaveCode];
  const requestedAmount = dates.reduce((sum) => sum + dayAmount(dayPart), 0);

  // Leave without pay has no balance and no limit, so there is nothing to check.
  const balance =
    leaveCode === "unpaid" ? null : await getLeaveBalance(session.employeeId, leaveTypeId, year, prisma);
  if (balance && requestedAmount > balance.available) {
    return NextResponse.json(
      { error: `Only ${balance.available} ${LEAVE_LABEL[leaveCode].toLowerCase()} leave day(s) available this year` },
      { status: 400 }
    );
  }

  const awayError = await consecutiveAwayError(prisma, session.employeeId, dates, today);
  if (awayError) {
    return NextResponse.json({ error: awayError }, { status: 400 });
  }

  const leaveRequest = await prisma.leaveRequest.create({
    data: {
      employeeId: session.employeeId,
      leaveTypeId,
      reason,
      isRetroactive,
      days: {
        create: dates.map((date) => ({ leaveDate: date, dayPart })),
      },
    },
    include: { days: true, leaveType: true },
  });

  after(() => notifyLeaveSubmitted(leaveRequest.id));
  return NextResponse.json({ request: leaveRequest }, { status: 201 });
}
