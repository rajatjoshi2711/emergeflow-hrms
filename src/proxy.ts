import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

const ROLE_PREFIX: Record<string, string> = {
  admin: "/admin",
  hr: "/hr",
  employee: "/employee",
};

function getSecretKey() {
  return new TextEncoder().encode(process.env.JWT_SECRET);
}

async function readSession(request: NextRequest): Promise<{ role: string; mustChangePassword: boolean } | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.role !== "string") return null;
    return { role: payload.role, mustChangePassword: payload.mustChangePassword === true };
  } catch {
    return null;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Refuses state-changing API calls that come from another site. The session cookie is
 * SameSite=Lax, which already blocks most of these; this also covers browsers and
 * same-site cases Lax misses. APIs still do their own session checks.
 */
function isCrossSiteWrite(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method)) return false;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host !== request.nextUrl.host;
    } catch {
      return true;
    }
  }
  // No Origin header: fall back to the browser's own judgement, when it sends one.
  return request.headers.get("sec-fetch-site") === "cross-site";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    if (isCrossSiteWrite(request)) {
      return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
    }
    return NextResponse.next();
  }
  const session = await readSession(request);

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const { role } = session;

  // Someone still on a one-time password can only reach Account until they replace it.
  if (session.mustChangePassword && !pathname.startsWith("/account")) {
    return NextResponse.redirect(new URL("/account", request.url));
  }

  // Everyone manages their own account and fills in their own onboarding form.
  // Interview links: the page itself checks that this person is the assigned interviewer.
  if (pathname.startsWith("/account") || pathname.startsWith("/onboarding") || pathname.startsWith("/interview/")) {
    return NextResponse.next();
  }

  const allowedPrefix = ROLE_PREFIX[role];
  const isOwnArea = allowedPrefix && pathname.startsWith(allowedPrefix);
  // Admins and HR can also view the plain employee dashboard for their own balances.
  const isSharedEmployeeView =
    (role === "admin" || role === "hr") && pathname.startsWith("/employee");
  // HR also manages People and the holiday calendar, and sees the team calendar and org chart.
  const isHrSharedAdminPage =
    role === "hr" &&
    ["/admin/people", "/admin/holidays", "/admin/team-calendar", "/admin/org-chart", "/admin/interviews", "/admin/assets", "/admin/new-joiners"].some((p) => pathname.startsWith(p));

  if (!isOwnArea && !isSharedEmployeeView && !isHrSharedAdminPage) {
    return NextResponse.redirect(new URL(allowedPrefix ?? "/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/admin/:path*", "/hr/:path*", "/employee/:path*", "/account/:path*", "/onboarding/:path*", "/interview/:path*"],
};
