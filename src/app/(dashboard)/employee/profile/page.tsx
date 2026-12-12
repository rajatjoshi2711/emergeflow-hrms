import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { loadProfile } from "@/lib/profile";
import { PageHeader } from "@/components/shell/PageHeader";
import { ProfileView } from "@/components/profile/ProfileView";
import { toProfileProps } from "@/components/profile/profile-props";

export default async function MyProfilePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const profile = await loadProfile(session.employeeId);
  if (!profile) redirect("/login");

  return (
    <>
      <PageHeader title="My profile" description="Only you, HR and admins can see your profile." />
      <ProfileView editable {...toProfileProps(profile)} />
    </>
  );
}
