import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { canViewProfile, loadProfile } from "@/lib/profile";
import { canManagePeople } from "@/lib/roles";
import { PageHeader } from "@/components/shell/PageHeader";
import { ProfileView } from "@/components/profile/ProfileView";
import { toProfileProps } from "@/components/profile/profile-props";

/** A person's profile as HR and admins see it: read-only. */
export default async function EmployeeProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!canManagePeople(session.role)) notFound();

  const { id } = await params;
  if (id === session.employeeId) redirect("/employee/profile");
  const profile = await loadProfile(id);
  if (!profile || !canViewProfile(session, profile.employee)) notFound();

  return (
    <>
      <Link href="/admin/people" className="ef-small mb-3 inline-flex items-center gap-1" style={{ color: "var(--blue-500)" }}>
        <ArrowLeft size={14} /> People
      </Link>
      <PageHeader
        title={profile.employee.name}
        description={`Profile${profile.employee.status === "exited" ? " (exited)" : ""}. Only ${profile.employee.name.split(" ")[0]} can change it.`}
      />
      <ProfileView editable={false} {...toProfileProps(profile)} />
    </>
  );
}
