import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";

const SESSION_COOKIE = "session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not set");
  }
  return new TextEncoder().encode(secret);
}

export type SessionPayload = {
  employeeId: string;
  role: Role;
  employeeCode: string;
  name: string;
  /** Set while the person is still on an admin-issued one-time password. */
  mustChangePassword?: boolean;
  /** Must match the person's sessionVersion in the database, or the session is dead. */
  sv?: number;
  /** Set by getSession from the database, never stored in the cookie. */
  needsOnboarding?: boolean;
  /** A new joiner who hasn't finished the first-day checklist. Set by getSession, like the above. */
  needsChecklist?: boolean;
};

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;
  // A deleted (exited) account loses access immediately, even with a cookie still valid.
  const employee = await prisma.employee.findUnique({
    where: { id: session.employeeId },
    select: {
      status: true,
      role: true,
      employeeCode: true,
      name: true,
      mustChangePassword: true,
      onboardedAt: true,
      isNewJoiner: true,
      checklistCompletedAt: true,
      sessionVersion: true,
    },
  });
  if (employee?.status !== "active") return null;
  // Signed out everywhere since this token was issued (password change, reset or sign-out).
  // Tokens from before versions existed carry none and count as 0.
  if ((session.sv ?? 0) !== employee.sessionVersion) return null;
  // An admin reset the password after this session began: sign it out, so the person
  // has to sign in with the new one-time password.
  if (employee.mustChangePassword && !session.mustChangePassword) return null;
  // Role and ID can be edited by an admin, so the database wins over the cookie.
  return {
    ...session,
    role: employee.role,
    employeeCode: employee.employeeCode,
    name: employee.name,
    mustChangePassword: employee.mustChangePassword,
    needsOnboarding: employee.onboardedAt === null,
    needsChecklist: employee.isNewJoiner && employee.checklistCompletedAt === null,
  };
}

/** Ends every session the person has, on every device. Returns the new version. */
export async function revokeAllSessions(employeeId: string): Promise<number> {
  const updated = await prisma.employee.update({
    where: { id: employeeId },
    data: { sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  });
  return updated.sessionVersion;
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
