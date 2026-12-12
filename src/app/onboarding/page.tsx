import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/roles";
import { Logo } from "@/components/Logo";
import { OnboardingForm } from "@/components/OnboardingForm";

const TYPE_LABEL = { full_time: "Full-time", intern: "Intern" } as const;
const GENDER_LABEL = { female: "Female", male: "Male" } as const;

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mustChangePassword) redirect("/account");
  if (!session.needsOnboarding) redirect(ROLE_HOME[session.role]);

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: session.employeeId },
    include: { assignedAdmin: { select: { name: true } } },
  });

  const prefilled = [
    { label: "Full name", value: employee.name },
    { label: "Work email", value: employee.email },
    { label: "Employee ID", value: employee.employeeCode },
    { label: "Role", value: ROLE_LABEL[employee.role] },
    { label: "Employment type", value: TYPE_LABEL[employee.employmentType] },
    { label: "Gender", value: employee.gender ? GENDER_LABEL[employee.gender] : "Not recorded" },
    { label: "Joining date", value: formatDate(employee.joinDate) },
    { label: "Approving admin", value: employee.assignedAdmin?.name ?? "None" },
  ];

  return (
    <div className="ef-app-bg flex min-h-screen flex-1 flex-col items-center px-4 py-12">
      <div className="mb-8 flex flex-col items-center gap-3">
        <Logo height={40} />
        <span className="ef-eyebrow">HRMS</span>
      </div>
      <div className="ef-panel w-full max-w-2xl p-8">
        <h1 className="ef-page-title">Welcome to EmergeFlow, {employee.name.split(" ")[0]}</h1>
        <p className="ef-small mt-1 mb-6" style={{ color: "var(--text-secondary)" }}>
          Complete your onboarding to get started. HR has filled in your work details. If anything there is wrong,
          tell HR, who can correct it.
        </p>
        <OnboardingForm homePath={ROLE_HOME[session.role]} prefilled={prefilled} />
      </div>
    </div>
  );
}
