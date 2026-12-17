import { todayInIndia } from "@/lib/today";
import { after, NextResponse } from "next/server";
import { notifyWfhSubmitted } from "@/lib/notifications";
import { z } from "zod";
import { withEmployeeLock, type Db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { consecutiveAwayError } from "@/lib/away-days";

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
import { getMenstrualWfhBalance, getWfhBalance } from "@/lib/leave";
import { isPolicy2027, menstrualWindow, parseCalendarDate, workingLeaveDates } from "@/lib/leave-rules";

const WFH_REASON_MAX_LENGTH = 500;
// Stored instead of asking: nobody should have to explain a menstrual day.
const MENSTRUAL_REASON = "Menstrual WFH";

const createRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("regular"),
    wfhDate: z.string(),
    reason: z.string().trim().min(1).max(WFH_REASON_MAX_LENGTH),
  }),
  z.object({
    kind: z.literal("menstrual"),
    wfhDate: z.string(),
  }),
]);

function startOfToday(): Date {
  return todayInIndia();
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
  // Requests from before menstrual WFH existed carry no kind; they are regular.
  const parsed = createRequestSchema.safeParse(body && typeof body === "object" ? { kind: "regular", ...body } : body);
  if (!parsed.success) {
    const reasonIssue = parsed.error.issues.find((issue) => issue.path[0] === "reason");
    return NextResponse.json(
      {
        error: reasonIssue
          ? `Give a reason for working from home (up to ${WFH_REASON_MAX_LENGTH} characters)`
          : "Invalid request",
      },
      { status: 400 },
    );
  }

  const wfhDate = parseCalendarDate(parsed.data.wfhDate);
  if (!wfhDate) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }

  // WFH only makes sense on a working day.
  const fixedHolidays = await prisma.holiday.findMany({
    where: { applicableYear: wfhDate.getUTCFullYear(), holidayType: "fixed" },
    select: { holidayDate: true },
  });
  if (workingLeaveDates([wfhDate], fixedHolidays.map((h) => h.holidayDate)).length === 0) {
    return NextResponse.json({ error: "That day is a weekend or a holiday, so there's no need to work from home" }, { status: 400 });
  }

  const alreadyBooked = await prisma.wfhRequest.findFirst({
    where: { employeeId: session.employeeId, wfhDate, status: { in: ["pending", "approved"] } },
  });
  if (alreadyBooked) {
    return NextResponse.json({ error: "You already have work from home booked for that day" }, { status: 400 });
  }

  const today = startOfToday();

  const awayError = await consecutiveAwayError(prisma, session.employeeId, [wfhDate], today);
  if (awayError) {
    return NextResponse.json({ error: awayError }, { status: 400 });
  }

  if (parsed.data.kind === "menstrual") {
    const employee = await prisma.employee.findUnique({ where: { id: session.employeeId } });
    if (employee?.status !== "active" || employee.gender !== "female") {
      return NextResponse.json({ error: "Menstrual WFH is not available on your account" }, { status: 403 });
    }

    // Days lapse at the end of their window (a month until 2026, a quarter from 2027),
    // so a day can only be taken inside the current window.
    const { start, end } = menstrualWindow(today);
    const windowName = isPolicy2027(today) ? "quarter" : "month";
    if (wfhDate.getTime() < start.getTime() || wfhDate.getTime() >= end.getTime()) {
      return NextResponse.json({ error: `Pick a day in the current ${windowName}` }, { status: 400 });
    }

    const balance = await getMenstrualWfhBalance(session.employeeId, today, prisma);
    if (balance.available < 1) {
      return NextResponse.json({ error: `No menstrual WFH days left this ${windowName}` }, { status: 400 });
    }

    // Auto-approved: recorded and debited in one step, with no approver.
    const wfhRequest = await prisma.wfhRequest.create({
      data: {
        employeeId: session.employeeId,
        kind: "menstrual",
        wfhDate,
        reason: MENSTRUAL_REASON,
        status: "approved",
        decidedAt: new Date(),
      },
    });
    await prisma.wfhLedgerEntry.create({
      data: {
        employeeId: session.employeeId,
        kind: "menstrual",
        entryType: "debit",
        amount: 1,
        effectiveDate: wfhDate,
        reason: "Menstrual WFH taken",
      },
    });
    return NextResponse.json({ request: wfhRequest }, { status: 201 });
  }

  if (wfhDate.getTime() < today.getTime()) {
    return NextResponse.json({ error: "WFH can't be requested for past dates" }, { status: 400 });
  }

  const balance = await getWfhBalance(session.employeeId, wfhDate.getUTCFullYear(), prisma);
  if (balance.available < 1) {
    return NextResponse.json({ error: "No WFH days available this year" }, { status: 400 });
  }

  const wfhRequest = await prisma.wfhRequest.create({
    data: { employeeId: session.employeeId, kind: "regular", wfhDate, reason: parsed.data.reason },
  });
  after(() => notifyWfhSubmitted(wfhRequest.id));

  return NextResponse.json({ request: wfhRequest }, { status: 201 });
}
