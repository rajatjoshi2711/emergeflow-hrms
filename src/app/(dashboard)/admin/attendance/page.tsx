import { requirePageRole } from "@/lib/page-access";
import { AttendanceView } from "@/components/AttendanceView";

export default async function AdminAttendancePage() {
  await requirePageRole(["admin"]);
  return <AttendanceView />;
}
