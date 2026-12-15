import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSessionToken, setSessionCookie } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

/** Consecutive wrong passwords before the account is locked for a while. */
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

// Compared against when the email is unknown, so a missing account takes as long to
// answer as a wrong password and response times don't reveal who has an account.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);

const INVALID = { error: "Invalid email or password" };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(INVALID, { status: 400 });
  }

  const { email, password } = parsed.data;

  const employee = await prisma.employee.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (!employee || employee.status !== "active") {
    await bcrypt.compare(password, DUMMY_HASH);
    return NextResponse.json(INVALID, { status: 401 });
  }

  if (employee.lockedUntil && employee.lockedUntil.getTime() > Date.now()) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${LOCK_MINUTES} minutes, or ask HR to reset your password.` },
      { status: 429 }
    );
  }

  const validPassword = await bcrypt.compare(password, employee.passwordHash);
  if (!validPassword) {
    const updated = await prisma.employee.update({
      where: { id: employee.id },
      data: { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    });
    if (updated.failedLogins >= MAX_FAILED_LOGINS) {
      await prisma.employee.update({
        where: { id: employee.id },
        data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      });
    }
    return NextResponse.json(INVALID, { status: 401 });
  }

  if (employee.failedLogins > 0 || employee.lockedUntil) {
    await prisma.employee.update({ where: { id: employee.id }, data: { failedLogins: 0, lockedUntil: null } });
  }

  const token = await createSessionToken({
    employeeId: employee.id,
    role: employee.role,
    employeeCode: employee.employeeCode,
    name: employee.name,
    mustChangePassword: employee.mustChangePassword,
    sv: employee.sessionVersion,
  });
  await setSessionCookie(token);

  return NextResponse.json({ role: employee.role, mustChangePassword: employee.mustChangePassword });
}
