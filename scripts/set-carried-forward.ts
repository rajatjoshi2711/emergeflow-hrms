/**
 * Sets each person's carried-forward leave for a year by hand. Used for 2026 into 2027,
 * which happened before the HRMS tracked it; from 2027 the year-end job does it.
 *
 *   npx tsx scripts/set-carried-forward.ts carried-forward.csv           (preview only)
 *   npx tsx scripts/set-carried-forward.ts carried-forward.csv --apply   (writes)
 *
 * The CSV has a header row and two columns: employee code, days. For example:
 *
 *   code,days
 *   EF-1001,3.5
 *   EF-1002,1
 *
 * Days must be whole or half days. Running it again replaces the earlier value, so a
 * typo can be fixed by editing the CSV and re-running. Options:
 *   --year 2027   the year the leave can be used in (default: 2027)
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { prisma, withEmployeeLock } from "../src/lib/db";
import { LEAVE_TYPE_ID } from "../src/lib/leave";

const REASON = "Carried forward, entered by hand";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const apply = args.includes("--apply");
  const yearIndex = args.indexOf("--year");
  const year = yearIndex >= 0 ? Number(args[yearIndex + 1]) : 2027;
  if (!file || !Number.isInteger(year)) {
    console.error("Usage: npx tsx scripts/set-carried-forward.ts <file.csv> [--year 2027] [--apply]");
    process.exit(1);
  }

  const rows = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [code, daysRaw] = line.split(",").map((part) => part.trim());
      const days = Number(daysRaw);
      if (!code || !Number.isFinite(days) || days < 0 || days > 50 || (days * 2) % 1 !== 0) {
        throw new Error(`Line ${i + 2}: "${line}" needs an employee code and whole or half days`);
      }
      return { code, days };
    });

  const leaveTypeId = LEAVE_TYPE_ID.carried_forward;
  const effectiveDate = new Date(Date.UTC(year, 0, 1));
  const problems: string[] = [];

  for (const { code, days } of rows) {
    const employee = await prisma.employee.findUnique({ where: { employeeCode: code }, select: { id: true, name: true, status: true } });
    if (!employee) {
      problems.push(`${code}: no such employee`);
      continue;
    }
    if (employee.status !== "active") problems.push(`${code}: ${employee.name} is not active (still set)`);

    const existing = await prisma.leaveLedgerEntry.findFirst({
      where: { employeeId: employee.id, leaveTypeId, entryType: "credit", effectiveDate, reason: REASON },
    });
    const before = Number(existing?.amount ?? 0);
    console.log(`${code.padEnd(12)} ${employee.name.padEnd(28)} ${before} -> ${days}`);
    if (!apply || before === days) continue;

    await withEmployeeLock(employee.id, async (tx) => {
      if (existing) {
        await tx.leaveLedgerEntry.update({ where: { id: existing.id }, data: { amount: days } });
      } else {
        await tx.leaveLedgerEntry.create({
          data: { employeeId: employee.id, leaveTypeId, entryType: "credit", amount: days, effectiveDate, reason: REASON },
        });
      }
      await tx.leaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: employee.id, leaveTypeId, year } },
        update: { creditedTotal: { increment: days - before } },
        create: { employeeId: employee.id, leaveTypeId, year, creditedTotal: days },
      });
    });
  }

  if (problems.length) console.log(`\nCheck these:\n${problems.join("\n")}`);
  console.log(apply ? `\nWritten for ${year}.` : `\nPreview only. Re-run with --apply to write.`);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
});
