import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell, type NavGroup } from "@/components/shell/AppShell";

const MY_WORKSPACE: NavGroup = {
  label: "My workspace",
  items: [
    { href: "/employee", label: "Overview", icon: "overview" },
    { href: "/employee/leave", label: "Leave", icon: "leave" },
    { href: "/employee/wfh", label: "Work from home", icon: "wfh" },
    { href: "/employee/holidays", label: "Holidays", icon: "holidays" },
    { href: "/employee/reimbursements", label: "Reimbursements", icon: "reimbursements" },
    { href: "/employee/policies", label: "Policies", icon: "policies" },
    { href: "/employee/profile", label: "My profile", icon: "profile" },
  ],
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  // New hires finish the onboarding form before anything else. The one-time password
  // comes first: the proxy keeps them on Account until it is replaced.
  if (!session.mustChangePassword && session.needsOnboarding) redirect("/onboarding");

  const groups: NavGroup[] = [];

  if (session.role === "admin") {
    const assignedToMe = { status: "pending" as const, employee: { assignedAdminId: session.employeeId } };
    const [pendingLeave, pendingWfh, pendingFloating, liveClaims] = await Promise.all([
      prisma.leaveRequest.count({ where: assignedToMe }),
      prisma.wfhRequest.count({ where: assignedToMe }),
      prisma.floatingHolidaySelection.count({ where: assignedToMe }),
      prisma.reimbursementClaim.count({ where: { status: "submitted" } }),
    ]);

    groups.push({
      label: "Administration",
      items: [
        { href: "/admin", label: "Approvals", icon: "approvals", count: pendingLeave + pendingWfh + pendingFloating },
        { href: "/admin/attendance", label: "Attendance today", icon: "attendance" },
        { href: "/admin/team-calendar", label: "Team calendar", icon: "teamCalendar" },
        { href: "/admin/people", label: "People", icon: "people" },
        { href: "/admin/org-chart", label: "Org chart", icon: "orgChart" },
        { href: "/admin/holidays", label: "Holiday calendar", icon: "holidayAdmin" },
        { href: "/admin/reimbursements", label: "Reimbursements", icon: "reimbursementAdmin", count: liveClaims },
      ],
    });
  }

  if (session.role === "hr") {
    groups.push({
      label: "HR",
      items: [
        { href: "/hr", label: "Attendance today", icon: "attendance" },
        { href: "/admin/team-calendar", label: "Team calendar", icon: "teamCalendar" },
        { href: "/admin/people", label: "People", icon: "people" },
        { href: "/admin/org-chart", label: "Org chart", icon: "orgChart" },
        { href: "/admin/holidays", label: "Holiday calendar", icon: "holidayAdmin" },
      ],
    });
  }

  groups.push(MY_WORKSPACE);

  return (
    <AppShell
      user={{ name: session.name, role: session.role, employeeCode: session.employeeCode }}
      groups={groups}
    >
      {children}
    </AppShell>
  );
}
