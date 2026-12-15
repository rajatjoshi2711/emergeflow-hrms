import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generatePassword } from "@/lib/employees";

/**
 * An admin resets someone's password. A new one-time password is generated and
 * returned once; the person must replace it the next time they sign in.
 */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === session.employeeId) {
    return NextResponse.json({ error: "Change your own password from Account instead" }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee || employee.status !== "active") {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const password = generatePassword();
  await prisma.employee.update({
    where: { id },
    data: {
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: true,
      // Sign out every device, and lift any lock from failed sign-ins.
      sessionVersion: { increment: 1 },
      failedLogins: 0,
      lockedUntil: null,
    },
  });

  return NextResponse.json({ password });
}
