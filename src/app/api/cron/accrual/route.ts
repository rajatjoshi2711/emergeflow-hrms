import { todayInIndia } from "@/lib/today";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { runLeaveAccrual, runMenstrualWfhAccrual, runQuarterlyWfhLapse, runWfhAccrual } from "@/lib/accrual";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { openDueAppraisals } from "@/lib/appraisals";
import { purgeOldResumes } from "@/lib/interview-access";

/**
 * Runs every day just after midnight India time, so a new month's credits are there
 * from its first minute. Most runs find nothing to do. Each runner works out which periods each
 * employee is owed (leave quarterly for full-time and monthly for interns, WFH
 * monthly for everyone, menstrual WFH monthly for female employees) and skips
 * anything already credited, so this is safe to call on any date and re-run.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const today = todayInIndia();
  // Lapse the finished quarter before crediting the new one.
  const wfhQuarterLapse = await runQuarterlyWfhLapse(today);
  const leave = await runLeaveAccrual(today);
  const wfh = await runWfhAccrual(today);
  const menstrualWfh = await runMenstrualWfhAccrual(today);

    // Appraisal forms open on the 1st of each person's appraisal month.
  const appraisals = await openDueAppraisals(today);
  const resumesDeleted = await purgeOldResumes();

  return NextResponse.json({ wfhQuarterLapse, leave, wfh, menstrualWfh, appraisals, resumesDeleted });
}
