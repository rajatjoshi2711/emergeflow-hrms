import { prisma, withEmployeeLock, type Db } from "@/lib/db";
import {
  FULL_TIME_QUARTERLY_LEAVE_PER_TYPE,
  INTERN_MONTHLY_LEAVE_PER_TYPE,
  MONTHLY_MENSTRUAL_WFH_CREDIT,
  MONTHLY_WFH_CREDIT,
  type Cadence,
  accrualPeriodStarts,
  creditForPeriod,
  menstrualAccrualPeriodStarts,
  toUtcDateOnly,
} from "@/lib/leave-rules";
import { LEAVE_TYPE_ID, getWfhBalance, pendingAmount } from "@/lib/leave";
import type { EmploymentType } from "@/generated/prisma/enums";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";

/** The one place the full-time vs intern difference lives. */
export const LEAVE_ACCRUAL: Record<EmploymentType, { cadence: Cadence; amountPerType: number }> = {
  full_time: { cadence: "quarterly", amountPerType: FULL_TIME_QUARTERLY_LEAVE_PER_TYPE },
  intern: { cadence: "monthly", amountPerType: INTERN_MONTHLY_LEAVE_PER_TYPE },
};

export type AccrualSummary = { employeesProcessed: number; creditsWritten: number };

async function creditLeave(
  tx: Db,
  employeeId: string,
  leaveTypeId: number,
  amount: number,
  periodStart: Date,
  reason: string,
) {
  await tx.leaveLedgerEntry.create({
    data: { employeeId, leaveTypeId, entryType: "credit", amount, effectiveDate: periodStart, reason },
  });
  await tx.leaveBalance.upsert({
    where: {
      employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year: periodStart.getUTCFullYear() },
    },
    update: { creditedTotal: { increment: amount } },
    create: {
      employeeId,
      leaveTypeId,
      year: periodStart.getUTCFullYear(),
      creditedTotal: amount,
    },
  });
}

async function creditWfh(tx: Db, employeeId: string, amount: number, periodStart: Date, reason: string) {
  await tx.wfhLedgerEntry.create({
    data: { employeeId, kind: "regular", entryType: "credit", amount, effectiveDate: periodStart, reason },
  });
  await tx.wfhBalance.upsert({
    where: { employeeId_year: { employeeId, year: periodStart.getUTCFullYear() } },
    update: { credited: { increment: amount } },
    create: { employeeId, year: periodStart.getUTCFullYear(), credited: amount },
  });
}

/**
 * Credits every leave period the employee is owed for the current year and has
 * not already been credited for. The ledger's (employee, type, effectiveDate)
 * row is the idempotency key, so re-running is a no-op and a missed cron run
 * is picked up by the next one.
 */
export async function runLeaveAccrual(today: Date): Promise<AccrualSummary> {
  const day = toUtcDateOnly(today);
  const employees = await prisma.employee.findMany({ where: { status: "active" } });

  let creditsWritten = 0;
  for (const employee of employees) {
    const { cadence, amountPerType } = LEAVE_ACCRUAL[employee.employmentType];
    const joinDate = toUtcDateOnly(employee.joinDate);
    const periods = accrualPeriodStarts(joinDate, day, cadence);

    // The check and the credit share a per-employee lock, so overlapping cron runs
    // (a retry, or a manual run) can't both credit the same period.
    creditsWritten += await withEmployeeLock(employee.id, async (tx) => {
      let written = 0;
      for (const leaveTypeId of [LEAVE_TYPE_ID.planned, LEAVE_TYPE_ID.unplanned]) {
        for (const periodStart of periods) {
          const existing = await tx.leaveLedgerEntry.findFirst({
            where: { employeeId: employee.id, leaveTypeId, entryType: "credit", effectiveDate: periodStart },
          });
          if (existing) continue;

          const amount = creditForPeriod(amountPerType, periodStart, cadence, joinDate);
          if (amount <= 0) continue;

          const prorated = amount !== amountPerType;
          await creditLeave(
            tx,
            employee.id,
            leaveTypeId,
            amount,
            periodStart,
            prorated
              ? "Prorated accrual (joined mid-period)"
              : `${cadence === "quarterly" ? "Quarterly" : "Monthly"} accrual`,
          );
          written++;
        }
      }
      return written;
    });
  }

  return { employeesProcessed: employees.length, creditsWritten };
}

/** WFH is 2 days a month for everyone, regardless of employment type. */
export async function runWfhAccrual(today: Date): Promise<AccrualSummary> {
  const day = toUtcDateOnly(today);
  const employees = await prisma.employee.findMany({ where: { status: "active" } });

  let creditsWritten = 0;
  for (const employee of employees) {
    const joinDate = toUtcDateOnly(employee.joinDate);
    const periods = accrualPeriodStarts(joinDate, day, "monthly");

    creditsWritten += await withEmployeeLock(employee.id, async (tx) => {
      let written = 0;
      for (const periodStart of periods) {
        const existing = await tx.wfhLedgerEntry.findFirst({
          // kind matters: menstrual credits land on the same 1st-of-month date.
          where: { employeeId: employee.id, kind: "regular", entryType: "credit", effectiveDate: periodStart },
        });
        if (existing) continue;

        const amount = creditForPeriod(MONTHLY_WFH_CREDIT, periodStart, "monthly", joinDate);
        if (amount <= 0) continue;

        await creditWfh(
          tx,
          employee.id,
          amount,
          periodStart,
          amount !== MONTHLY_WFH_CREDIT ? "Prorated accrual (joined mid-month)" : "Monthly accrual",
        );
        written++;
      }
      return written;
    });
  }

  return { employeesProcessed: employees.length, creditsWritten };
}

/**
 * Credits the menstrual WFH one female employee is owed this month and has
 * not had yet. Safe to call any time: on the monthly cron, at onboarding, and
 * when an admin records someone's gender after the fact.
 */
export async function creditMenstrualWfh(employee: EmployeeModel, today: Date): Promise<number> {
  if (employee.gender !== "female" || employee.status !== "active") return 0;

  const joinDate = toUtcDateOnly(employee.joinDate);
  return withEmployeeLock(employee.id, async (tx) => {
    let creditsWritten = 0;
    for (const periodStart of menstrualAccrualPeriodStarts(joinDate, toUtcDateOnly(today))) {
      const existing = await tx.wfhLedgerEntry.findFirst({
        where: { employeeId: employee.id, kind: "menstrual", entryType: "credit", effectiveDate: periodStart },
      });
      if (existing) continue;

      const amount = creditForPeriod(MONTHLY_MENSTRUAL_WFH_CREDIT, periodStart, "monthly", joinDate);
      if (amount <= 0) continue;

      await tx.wfhLedgerEntry.create({
        data: {
          employeeId: employee.id,
          kind: "menstrual",
          entryType: "credit",
          amount,
          effectiveDate: periodStart,
          reason: amount !== MONTHLY_MENSTRUAL_WFH_CREDIT ? "Prorated accrual (joined mid-month)" : "Monthly accrual",
        },
      });
      creditsWritten++;
    }
    return creditsWritten;
  });
}

export async function runMenstrualWfhAccrual(today: Date): Promise<AccrualSummary> {
  const employees = await prisma.employee.findMany({ where: { status: "active", gender: "female" } });
  let creditsWritten = 0;
  for (const employee of employees) {
    creditsWritten += await creditMenstrualWfh(employee, today);
  }
  return { employeesProcessed: employees.length, creditsWritten };
}

export async function runYearEndLapse(today: Date) {
  const day = toUtcDateOnly(today);
  const year = day.getUTCFullYear();
  const employees = await prisma.employee.findMany({ where: { status: "active" }, select: { id: true } });

  let lapsed = 0;
  for (const employee of employees) {
    lapsed += await withEmployeeLock(employee.id, async (tx) => {
      let written = 0;
      for (const leaveTypeId of [LEAVE_TYPE_ID.planned, LEAVE_TYPE_ID.unplanned]) {
        const balance = await tx.leaveBalance.findUnique({
          where: { employeeId_leaveTypeId_year: { employeeId: employee.id, leaveTypeId, year } },
        });
        if (!balance) continue;
        // Days held by requests still waiting for a decision stay reserved, so approving
        // one after the lapse can't push the year past what was credited.
        const pending = await pendingAmount(employee.id, leaveTypeId, year, tx);
        const remaining = Number(balance.creditedTotal) - Number(balance.used) - Number(balance.lapsed) - pending;
        if (remaining <= 0) continue;
        await tx.leaveLedgerEntry.create({
          data: {
            employeeId: employee.id,
            leaveTypeId,
            entryType: "lapse",
            amount: remaining,
            effectiveDate: day,
            reason: "Year-end lapse",
          },
        });
        await tx.leaveBalance.update({
          where: { employeeId_leaveTypeId_year: { employeeId: employee.id, leaveTypeId, year } },
          data: { lapsed: { increment: remaining } },
        });
        written++;
      }

      // getWfhBalance's "available" already leaves out pending requests.
      const wfh = await getWfhBalance(employee.id, year, tx);
      if (wfh.available > 0) {
        await tx.wfhLedgerEntry.create({
          data: {
            employeeId: employee.id,
            entryType: "lapse",
            amount: wfh.available,
            effectiveDate: day,
            reason: "Year-end lapse",
          },
        });
        await tx.wfhBalance.update({
          where: { employeeId_year: { employeeId: employee.id, year } },
          data: { lapsed: { increment: wfh.available } },
        });
        written++;
      }
      return written;
    });
  }
  return { employeesProcessed: employees.length, lapseEntriesWritten: lapsed };
}
