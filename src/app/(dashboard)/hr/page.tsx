import { requirePageRole } from "@/lib/page-access";
import { AttendanceView } from "@/components/AttendanceView";

export default async function HrAttendancePage() {
  await requirePageRole(["hr"]);
  return <AttendanceView />;
}
