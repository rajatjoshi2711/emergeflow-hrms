"use client";

import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  ClipboardCheck,
  FileText,
  Receipt,
  WalletCards,
  ClipboardPen,
  Award,
  UserSearch,
  Laptop,
  ListChecks,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { ResponsiveTables } from "@/components/shell/ResponsiveTables";

/** Icons are named, not passed as components, so the server can build the nav. */
const ICONS = {
  approvals: ClipboardCheck,
  attendance: UsersRound,
  people: Users,
  orgChart: Network,
  holidayAdmin: CalendarRange,
  teamCalendar: CalendarClock,
  overview: LayoutDashboard,
  leave: CalendarDays,
  wfh: House,
  holidays: CalendarCheck,
  account: UserCog,
  reimbursements: Receipt,
  policies: FileText,
  profile: UserRound,
  reimbursementAdmin: WalletCards,
  appraisal: ClipboardPen,
  appraisalAdmin: Award,
  interviews: UserSearch,
  assets: Laptop,
  newJoiners: ListChecks,
} satisfies Record<string, LucideIcon>;

export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon; count?: number };
export type NavGroup = { label: string; items: NavItem[] };

type ShellUser = { name: string; role: Role; employeeCode: string };

// Group roots like /admin would otherwise light up for every /admin/* page.
const EXACT_MATCH = new Set(["/admin", "/employee", "/hr"]);

function isActive(pathname: string, href: string) {
  return EXACT_MATCH.has(href) ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function SidebarNav({
  groups,
  pathname,
  onNavigate,
}: {
  groups: NavGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex h-full flex-col px-3 pb-4" aria-label="Main">
      <div className="flex-1">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="ef-nav-group">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className="ef-nav-item"
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon size={18} strokeWidth={1.5} aria-hidden />
                      <span>{item.label}</span>
                      {item.count ? <span className="ef-nav-count">{item.count}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t pt-3" style={{ borderColor: "var(--border-subtle)" }}>
        <Link href="/account" onClick={onNavigate} className="ef-nav-item" aria-current={isActive(pathname, "/account") ? "page" : undefined}>
          <ICONS.account size={18} strokeWidth={1.5} aria-hidden />
          <span>Account</span>
        </Link>
      </div>
    </nav>
  );
}

export function AppShell({
  user,
  groups,
  children,
}: {
  user: ShellUser;
  groups: NavGroup[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // While the mobile menu is open: Escape closes it, and the page behind doesn't scroll.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="ef-app-bg min-h-screen">
      <header className="ef-navbar fixed inset-x-0 top-0 z-30 flex items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
        <button
          type="button"
          className="ef-btn-text -ml-1 rounded-[var(--radius-button)] p-2 lg:hidden"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation"
        >
          <Menu size={20} strokeWidth={1.5} />
        </button>

        <Link href="/" className="flex items-center gap-3" aria-label="EmergeFlow HRMS home">
          <Logo />
          <span className="hidden h-5 w-px sm:block" style={{ background: "var(--border)" }} />
          <span className="ef-small hidden font-semibold sm:block" style={{ color: "var(--neutral-600)" }}>
            HRMS
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <NotificationBell />
          <div className="hidden text-right md:block">
            <p className="ef-small font-semibold leading-tight">{user.name}</p>
            <p className="ef-caption leading-tight">
              {ROLE_LABEL[user.role]} &middot; {user.employeeCode}
            </p>
          </div>
          <Link
            href="/account"
            className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold"
            style={{ background: "var(--blue-50)", color: "var(--blue-600)" }}
            aria-label="Your account"
            title="Your account"
          >
            {initials(user.name)}
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="ef-btn ef-btn-secondary ef-btn-sm flex items-center gap-2"
          >
            <LogOut size={16} strokeWidth={1.5} aria-hidden />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside
        className="ef-sidebar fixed bottom-0 left-0 z-20 hidden overflow-y-auto lg:block"
        style={{ top: "var(--shell-nav-height)" }}
      >
        <SidebarNav groups={groups} pathname={pathname} />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div
            className="absolute inset-0"
            style={{ background: "rgba(17, 25, 40, 0.4)" }}
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="ef-sidebar absolute inset-y-0 left-0 max-w-[85vw] overflow-y-auto">
            <div className="flex items-center justify-between px-4" style={{ height: "var(--shell-nav-height)" }}>
              <Logo />
              <button
                type="button"
                className="ef-btn-text rounded-[var(--radius-button)] p-2"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
              >
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            <SidebarNav groups={groups} pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <main className="lg:pl-[var(--shell-sidebar-width)]" style={{ paddingTop: "var(--shell-nav-height)" }}>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:py-8 lg:px-8">{children}</div>
        <ResponsiveTables />
      </main>
    </div>
  );
}
