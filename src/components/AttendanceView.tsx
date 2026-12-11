import { getTodayRoster } from "@/lib/roster";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel } from "@/components/shell/PageHeader";
import { TodayRoster } from "@/components/TodayRoster";

function StatTile({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="ef-panel p-5">
      <p className="ef-small font-medium" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p className="mt-2" style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 36, lineHeight: 1, color: tone }}>
        {value}
      </p>
    </div>
  );
}

/** Company-wide attendance for today. Shared by the HR and admin areas. */
export async function AttendanceView() {
  const roster = await getTodayRoster();
  const count = (status: string) => roster.filter((r) => r.status === status).length;
  // Matches getTodayRoster, which reads today as a UTC calendar day.
  const now = new Date();
  const today = `${now.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}, ${formatDate(now)}`;

  return (
    <>
      <PageHeader title="Attendance today" description={`${today}. Based on approved leave and work-from-home requests.`} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label="Present" value={count("present")} tone="var(--text-primary)" />
        <StatTile label="Working from home" value={count("wfh")} tone="var(--blue-500)" />
        <StatTile label="On leave" value={count("on_leave")} tone="var(--neutral-700)" />
      </div>
      <Panel title={`Everyone (${roster.length})`} flush>
        <TodayRoster roster={roster} />
      </Panel>
    </>
  );
}
