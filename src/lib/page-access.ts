import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";

/**
 * Guards a server page by the role stored in the database. The proxy only sees the role
 * inside the session cookie, which stays stale for up to a week after a role change, so
 * every restricted page must call this too.
 */
export async function requirePageRole(allowed: readonly Role[]) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!allowed.includes(session.role)) redirect(ROLE_HOME[session.role] ?? "/login");
  return session;
}
