import { MONTH_NAMES } from "@/lib/appraisal-rules";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";
import type { loadProfile } from "@/lib/profile";
import type { ProfileDetails, ProfileFileMeta } from "./ProfileView";

const TYPE_LABEL = { full_time: "Full-time", intern: "Intern" } as const;
const GENDER_LABEL = { female: "Female", male: "Male" } as const;

/** Turns a loaded profile into the plain props ProfileView takes. */
export function toProfileProps(profile: NonNullable<Awaited<ReturnType<typeof loadProfile>>>) {
  const { employee, files } = profile;
  const workDetails = [
    { label: "Full name", value: employee.name },
    { label: "Work email", value: employee.email },
    { label: "Employee ID", value: employee.employeeCode },
    { label: "Role", value: ROLE_LABEL[employee.role] },
    { label: "Employment type", value: TYPE_LABEL[employee.employmentType] },
    { label: "Gender", value: employee.gender ? GENDER_LABEL[employee.gender] : "" },
    { label: "Joining date", value: formatDate(employee.joinDate) },
    { label: "Approving admin", value: employee.assignedAdmin?.name ?? "" },
    { label: "Appraisal month", value: employee.appraisalMonth ? MONTH_NAMES[employee.appraisalMonth - 1] : "" },
  ];
  const details: ProfileDetails = {
    phone: employee.phone ?? "",
    personalEmail: employee.personalEmail ?? "",
    dateOfBirth: employee.dateOfBirth ? employee.dateOfBirth.toISOString().slice(0, 10) : "",
    emergencyContact: employee.emergencyContact ?? "",
    bloodGroup: employee.bloodGroup ?? "",
    permanentAddress: employee.permanentAddress ?? "",
    currentAddress: employee.currentAddress ?? "",
  };
  const fileProps: ProfileFileMeta[] = files.map((f) => ({
    id: f.id,
    kind: f.kind,
    docType: f.docType,
    title: f.title,
    fileName: f.fileName,
    sizeBytes: f.sizeBytes,
    uploadedAt: f.uploadedAt.toISOString(),
  }));
  return { workDetails, details, files: fileProps };
}
