import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { runLeaveAccrual, runMenstrualWfhAccrual, runWfhAccrual } from "@/lib/accrual";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";

/**
 * Runs on the 1st of every month. Each runner works out which periods each
 * employee is owed (leave quarterly for full-time and monthly for interns, WFH
 * monthly for everyone, menstrual WFH monthly for female employees) and skips
 * anything already credited, so this is safe to call on any date and re-run.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const today = new Date();
  const leave = await runLeaveAccrual(today);
  const wfh = await runWfhAccrual(today);
  const menstrualWfh = await runMenstrualWfhAccrual(today);

  return NextResponse.json({ leave, wfh, menstrualWfh });
}
