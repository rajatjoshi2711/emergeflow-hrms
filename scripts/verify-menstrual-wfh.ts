/**
 * Exercises menstrual WFH accrual, balances, monthly lapse, and onboarding
 * against whatever DATABASE_URL points at. Wipes and reseeds, so it refuses to
 * run unless DATABASE_URL contains hrms_test.
 *
 *   DATABASE_URL="...hrms_test..." npx tsx scripts/verify-menstrual-wfh.ts
 */
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { creditMenstrualWfh, runMenstrualWfhAccrual, runWfhAccrual } from "../src/lib/accrual";
import { getMenstrualWfhBalance, getWfhBalance } from "../src/lib/leave";
import { createEmployee } from "../src/lib/employees";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

let failures = 0;
function assert(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

async function reset() {
  await prisma.wfhRequest.deleteMany();
  await prisma.wfhLedgerEntry.deleteMany();
  await prisma.wfhBalance.deleteMany();
  await prisma.employee.deleteMany();
}

async function make(code: string, employmentType: "full_time" | "intern", gender: "female" | "male" | null, joinDate: string) {
  return prisma.employee.create({
    data: {
      employeeCode: code,
      name: code,
      email: `${code.toLowerCase()}@test.local`,
      passwordHash: "x",
      employmentType,
      gender,
      joinDate: utc(joinDate),
    },
  });
}

const available = async (id: string, day: string) => (await getMenstrualWfhBalance(id, utc(day))).available;

async function main() {
  if (!(process.env.DATABASE_URL ?? "").includes("hrms_test")) {
    throw new Error("Refusing to run: DATABASE_URL must point at hrms_test");
  }
  await reset();

  const ftFemale = await make("F-FT", "full_time", "female", "2024-01-01");
  const internFemale = await make("F-IN", "intern", "female", "2026-06-01");
  const male = await make("M-FT", "full_time", "male", "2024-01-01");
  const unrecorded = await make("U-FT", "full_time", null, "2024-01-01");

  // Only the current month is ever owed: on 15 Nov, that is November.
  const day = utc("2026-11-15");
  const regular = await runWfhAccrual(day);
  const menstrual = await runMenstrualWfhAccrual(day);
  console.log("regular WFH run  ->", JSON.stringify(regular));
  console.log("menstrual run    ->", JSON.stringify(menstrual), "\n");

  assert("female full-time: November only", await available(ftFemale.id, "2026-11-15"), 2);
  assert("female intern: November only", await available(internFemale.id, "2026-11-15"), 2);
  assert("male gets none", await available(male.id, "2026-11-15"), 0);
  assert("gender not recorded gets none", await available(unrecorded.id, "2026-11-15"), 0);

  // The trap: menstrual credits share the 1st-of-month date with regular WFH.
  // If regular accrual ignored kind, a second run would see them and skip months.
  assert("regular WFH untouched, Jan-Nov x 2", (await getWfhBalance(ftFemale.id, 2026)).creditedTotal, 22);
  const regularRerun = await runWfhAccrual(day);
  assert("regular WFH re-run writes nothing", regularRerun.creditsWritten, 0);
  assert("regular WFH still 22 after re-run", (await getWfhBalance(ftFemale.id, 2026)).creditedTotal, 22);

  const menstrualRerun = await runMenstrualWfhAccrual(day);
  assert("menstrual re-run writes nothing", menstrualRerun.creditsWritten, 0);

  // Taking a day, then cancelling it, as the API routes do.
  await prisma.wfhLedgerEntry.create({
    data: { employeeId: ftFemale.id, kind: "menstrual", entryType: "debit", amount: 1, effectiveDate: utc("2026-11-20") },
  });
  assert("after taking one day", await available(ftFemale.id, "2026-11-15"), 1);
  await prisma.wfhLedgerEntry.create({
    data: { employeeId: ftFemale.id, kind: "menstrual", entryType: "adjustment", amount: 1, effectiveDate: utc("2026-11-20") },
  });
  assert("after cancelling it", await available(ftFemale.id, "2026-11-15"), 2);
  assert("menstrual days never touch regular WFH", (await getWfhBalance(ftFemale.id, 2026)).available, 22);

  // Monthly lapse: on 1 Dec November's days are gone, before December's credit lands.
  assert("November balance lapses on 1 Dec", await available(ftFemale.id, "2026-12-01"), 0);
  await runMenstrualWfhAccrual(utc("2026-12-01"));
  assert("December credit arrives on 1 Dec", await available(ftFemale.id, "2026-12-01"), 2);
  assert("an unused November day did not carry over", (await getMenstrualWfhBalance(ftFemale.id, utc("2026-12-01"))).credited, 2);

  // Recording gender later credits the current month straight away.
  const updated = await prisma.employee.update({ where: { id: unrecorded.id }, data: { gender: "female" } });
  await creditMenstrualWfh(updated, day);
  assert("recorded as female later: credited November", await available(unrecorded.id, "2026-11-15"), 2);

  // Onboarding a female hire credits them immediately, prorated for the join month.
  const result = await createEmployee({
    email: "new.hire@test.local",
    name: "New Hire",
    employeeCode: "F-NEW",
    role: "employee",
    employmentType: "intern",
    gender: "female",
    joinDate: utc("2026-11-16"),
    assignedAdminId: null,
  });
  // createEmployee needs an approver for non-admins; that refusal is itself worth checking.
  assert("non-admin without approver is refused", result.ok, false);

  const admin = await make("A-1", "full_time", "male", "2024-01-01");
  await prisma.employee.update({ where: { id: admin.id }, data: { role: "admin" } });
  const hired = await createEmployee({
    email: "new.hire@test.local",
    name: "New Hire",
    employeeCode: "F-NEW",
    role: "employee",
    employmentType: "intern",
    gender: "female",
    // Joined this month, relative to the real clock, so the credit is due now.
    joinDate: new Date(new Date().toISOString().slice(0, 8) + "02T00:00:00.000Z"),
    assignedAdminId: admin.id,
  });
  assert("female hire created", hired.ok, true);
  if (hired.ok) {
    const credits = await prisma.wfhLedgerEntry.findMany({
      where: { employeeId: hired.employee.id, kind: "menstrual", entryType: "credit" },
    });
    // Credited against today's real date, so just check it happened at onboarding.
    assert("menstrual WFH credited at onboarding", credits.length > 0, true);
  }

  console.log(failures === 0 ? "\nAll assertions passed." : `\n${failures} assertion(s) failed.`);
  if (failures > 0) process.exitCode = 1;
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
  await prisma.$disconnect();
});
