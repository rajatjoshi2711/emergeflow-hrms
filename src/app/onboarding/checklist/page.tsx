import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ROLE_HOME } from "@/lib/roles";
import { Logo } from "@/components/Logo";
import { JoiningChecklist } from "@/components/JoiningChecklist";

/** The first-day checklist. New joiners land here until it's finished. */
export default async function JoiningChecklistPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mustChangePassword) redirect("/account");
  if (session.needsOnboarding) redirect("/onboarding");
  if (!session.needsChecklist) redirect(ROLE_HOME[session.role]);

  const [items, policies] = await Promise.all([
    prisma.checklistItem.findMany({ where: { employeeId: session.employeeId }, select: { itemKey: true } }),
    // The Policies page is still locked, so the last step links the documents here.
    prisma.policyDocument.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);

  return (
    <div className="ef-app-bg flex min-h-screen flex-1 flex-col items-center px-4 py-8 sm:py-12">
      <div className="mb-8 flex flex-col items-center gap-3">
        <Logo height={40} />
        <span className="ef-eyebrow">HRMS</span>
      </div>
      <div className="ef-panel w-full max-w-2xl p-5 sm:p-8">
        <h1 className="ef-page-title">Your first-day checklist</h1>
        <p className="ef-small mb-6 mt-1" style={{ color: "var(--text-secondary)" }}>
          Tick each step as you finish it, {session.name.split(" ")[0]}. Your progress is saved, so you can sign out and
          come back. The rest of the portal opens once you&apos;re done. Ask HR if you get stuck on a step.
        </p>
        <JoiningChecklist homePath={ROLE_HOME[session.role]} initialDone={items.map((i) => i.itemKey)} policies={policies} />
      </div>
    </div>
  );
}
