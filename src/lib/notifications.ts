import { prisma } from "@/lib/db";
import { sendNotificationEmails, type DetailRow } from "@/lib/email";
import { dayCount, formatAmount, formatDate, formatDateRange, LEAVE_LABEL } from "@/lib/format";
import { getLeaveBalance, getWfhBalance } from "@/lib/leave";
import { formatInterviewTime, interviewLink } from "@/lib/interviews";

type Notice = { title: string; body: string; link: string };
/** Email-only extras: the in-app notification stays short. */
type EmailExtras = { details?: DetailRow[] };

/**
 * Sends a notice to each recipient, in the app and by email. A failure here never undoes
 * or fails the action that triggered it: the request is already saved, so it is only logged.
 */
async function send(recipientIds: (string | null | undefined)[], notice: Notice, extras: EmailExtras = {}) {
  const ids = [...new Set(recipientIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;
  try {
    await prisma.notification.createMany({ data: ids.map((recipientId) => ({ recipientId, ...notice })) });
  } catch (error) {
    console.error("Could not send notification", error);
  }
  try {
    const people = await prisma.employee.findMany({
      where: { id: { in: ids }, status: "active" },
      select: { email: true, name: true },
    });
    await sendNotificationEmails(people.map((p) => ({ to: p.email, name: p.name, ...notice, ...extras })));
  } catch (error) {
    console.error("Could not send notification emails", error);
  }
}

async function activeAdminIds(except?: string) {
  const admins = await prisma.employee.findMany({ where: { role: "admin", status: "active" }, select: { id: true } });
  return admins.map((a) => a.id).filter((id) => id !== except);
}

/** The person's approving admin, or every other admin when they have none. */
async function approversFor(employee: { id: string; assignedAdminId: string | null }) {
  return employee.assignedAdminId ? [employee.assignedAdminId] : activeAdminIds(employee.id);
}

const DECISION_WORD = { approved: "approved", rejected: "rejected" } as const;

// ---- Leave -----------------------------------------------------------------

async function loadLeave(requestId: string) {
  return prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { days: true, leaveType: true, employee: { select: { id: true, name: true, assignedAdminId: true } } },
  });
}

function leaveSummary(request: NonNullable<Awaited<ReturnType<typeof loadLeave>>>) {
  return `${LEAVE_LABEL[request.leaveType.code]} leave, ${formatDateRange(request.days)}`;
}

function days(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

type LeaveWithDetails = NonNullable<Awaited<ReturnType<typeof loadLeave>>>;

/**
 * The table shown in leave emails. Pending and approved requests are already counted
 * against the balance, so "current" adds this request back. A rejected request was
 * never deducted, so the balance stays the same.
 */
async function leaveDetails(request: LeaveWithDetails): Promise<DetailRow[] | undefined> {
  const sorted = [...request.days].sort((a, b) => a.leaveDate.getTime() - b.leaveDate.getTime());
  if (sorted.length === 0) return undefined;
  const amount = dayCount(sorted);
  const halfDay = sorted.length === 1 && sorted[0].dayPart !== "full" ? ` (${sorted[0].dayPart.replace("_", " ")})` : "";

  let current = "Not applicable";
  let after = "Not applicable";
  if (request.leaveType.code !== "unpaid") {
    const balance = await getLeaveBalance(request.employeeId, request.leaveTypeId, sorted[0].leaveDate.getUTCFullYear());
    const deducted = request.status === "rejected" ? 0 : amount;
    current = days(balance.available + deducted);
    after = days(balance.available);
  }

  return [
    { label: "Number of leaves", value: days(amount) },
    { label: "Leave type", value: LEAVE_LABEL[request.leaveType.code] },
    { label: "Date from", value: formatDate(sorted[0].leaveDate) + halfDay },
    { label: "Date to", value: formatDate(sorted[sorted.length - 1].leaveDate) + halfDay },
    { label: "Reason", value: request.reason?.trim() || "Not given" },
    { label: "Current leave balance", value: current },
    { label: "Leave balance after the leave", value: after },
  ];
}

export async function notifyLeaveSubmitted(requestId: string) {
  const request = await loadLeave(requestId);
  if (!request || request.status !== "pending") return;
  await send(
    await approversFor(request.employee),
    {
      title: `Leave request from ${request.employee.name}`,
      body: `${leaveSummary(request)}. Waiting for your approval.`,
      link: "/admin",
    },
    { details: await leaveDetails(request) }
  );
}

export async function notifyLeaveDecided(requestId: string) {
  const request = await loadLeave(requestId);
  if (!request || (request.status !== "approved" && request.status !== "rejected")) return;
  await send(
    [request.employeeId],
    {
      title: `Your leave was ${DECISION_WORD[request.status]}`,
      body: `${leaveSummary(request)}.`,
      link: "/employee/leave",
    },
    { details: await leaveDetails(request) }
  );
}

export async function notifyLeaveCancelled(requestId: string, wasApproved = false) {
  const request = await loadLeave(requestId);
  if (!request) return;
  await send(await approversFor(request.employee), {
    title: wasApproved
      ? `${request.employee.name} withdrew approved leave`
      : `${request.employee.name} withdrew a leave request`,
    body: wasApproved
      ? `${leaveSummary(request)}. The days are back in their balance. No action needed.`
      : `${leaveSummary(request)}. No action needed.`,
    link: "/admin",
  });
}

// ---- Work from home --------------------------------------------------------

async function loadWfh(requestId: string) {
  return prisma.wfhRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { id: true, name: true, assignedAdminId: true } } },
  });
}

type WfhWithEmployee = NonNullable<Awaited<ReturnType<typeof loadWfh>>>;

/** The table shown in WFH emails. Balances follow the same rule as leaveDetails. */
async function wfhDetails(request: WfhWithEmployee): Promise<DetailRow[]> {
  const balance = await getWfhBalance(request.employeeId, request.wfhDate.getUTCFullYear());
  const deducted = request.status === "rejected" ? 0 : 1;
  return [
    { label: "Number of leaves", value: days(1) },
    { label: "Leave type", value: "Work from home" },
    { label: "Date from", value: formatDate(request.wfhDate) },
    { label: "Date to", value: formatDate(request.wfhDate) },
    { label: "Reason", value: request.reason.trim() || "Not given" },
    { label: "Current leave balance", value: days(balance.available + deducted) },
    { label: "Leave balance after the leave", value: days(balance.available) },
  ];
}

export async function notifyWfhSubmitted(requestId: string) {
  const request = await loadWfh(requestId);
  if (!request || request.status !== "pending") return;
  await send(
    await approversFor(request.employee),
    {
      title: `WFH request from ${request.employee.name}`,
      body: `${formatDate(request.wfhDate)}. Waiting for your approval.`,
      link: "/admin",
    },
    { details: await wfhDetails(request) }
  );
}

export async function notifyWfhDecided(requestId: string) {
  const request = await loadWfh(requestId);
  if (!request || (request.status !== "approved" && request.status !== "rejected")) return;
  await send(
    [request.employeeId],
    {
      title: `Your WFH was ${DECISION_WORD[request.status]}`,
      body: `${formatDate(request.wfhDate)}.`,
      link: "/employee/wfh",
    },
    { details: await wfhDetails(request) }
  );
}

export async function notifyWfhCancelled(requestId: string, wasApproved = false) {
  const request = await loadWfh(requestId);
  if (!request || request.kind !== "regular") return;
  await send(await approversFor(request.employee), {
    title: wasApproved
      ? `${request.employee.name} withdrew approved WFH`
      : `${request.employee.name} withdrew a WFH request`,
    body: wasApproved
      ? `${formatDate(request.wfhDate)}. The day is back in their balance. No action needed.`
      : `${formatDate(request.wfhDate)}. No action needed.`,
    link: "/admin",
  });
}

// ---- Floating holidays -----------------------------------------------------

async function loadFloating(employeeId: string, holidayId: string) {
  return prisma.floatingHolidaySelection.findUnique({
    where: { employeeId_holidayId: { employeeId, holidayId } },
    include: { holiday: true, employee: { select: { id: true, name: true, assignedAdminId: true } } },
  });
}

export async function notifyFloatingSubmitted(employeeId: string, holidayId: string) {
  const selection = await loadFloating(employeeId, holidayId);
  if (!selection || selection.status !== "pending") return;
  await send(await approversFor(selection.employee), {
    title: `${selection.employee.name} requested a floating holiday`,
    body: `${selection.holiday.name}, ${formatDate(selection.holiday.holidayDate)}. Waiting for your approval.`,
    link: "/admin",
  });
}

export async function notifyFloatingDecided(employeeId: string, holidayId: string) {
  const selection = await loadFloating(employeeId, holidayId);
  if (!selection || (selection.status !== "approved" && selection.status !== "rejected")) return;
  await send([employeeId], {
    title: `Your floating holiday was ${DECISION_WORD[selection.status]}`,
    body: `${selection.holiday.name}, ${formatDate(selection.holiday.holidayDate)}.`,
    link: "/employee/holidays",
  });
}

// ---- Reimbursements --------------------------------------------------------

async function loadClaim(claimId: string) {
  return prisma.reimbursementClaim.findUnique({
    where: { id: claimId },
    include: { employee: { select: { id: true, name: true } } },
  });
}

export async function notifyClaimSubmitted(claimId: string) {
  const claim = await loadClaim(claimId);
  if (!claim) return;
  await send(await activeAdminIds(claim.employeeId), {
    title: `${claim.employee.name} raised a reimbursement claim`,
    body: `${formatAmount(claim.amount)} spent on ${formatDate(claim.expenseDate)}. Waiting to be settled.`,
    link: "/admin/reimbursements",
  });
}

export async function notifyClaimDecided(claimId: string) {
  const claim = await loadClaim(claimId);
  if (!claim || claim.status === "submitted") return;
  await send([claim.employeeId], {
    title: claim.status === "settled" ? "Your reimbursement was settled" : "Your reimbursement was rejected",
    body:
      claim.status === "settled"
        ? `${formatAmount(claim.amount)} for ${formatDate(claim.expenseDate)} has been paid.`
        : `${formatAmount(claim.amount)} for ${formatDate(claim.expenseDate)}. Reason: ${claim.rejectionReason ?? "not given"}.`,
    link: "/employee/reimbursements",
  });
}

// ---- Appraisals ------------------------------------------------------------

async function loadAppraisal(appraisalId: string) {
  return prisma.appraisal.findUnique({
    where: { id: appraisalId },
    include: { employee: { select: { id: true, name: true } } },
  });
}

function appraisalPeriod(appraisal: { year: number; month: number }) {
  return new Date(Date.UTC(appraisal.year, appraisal.month - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function notifyAppraisalOpened(appraisalId: string) {
  const appraisal = await loadAppraisal(appraisalId);
  if (!appraisal) return;
  const period = appraisalPeriod(appraisal);
  await send([appraisal.employeeId], {
    title: "Your appraisal form is open",
    body: `It's your appraisal month (${period}). Fill in and submit your appraisal form by the end of the month.`,
    link: "/employee/appraisal",
  });
  await send(await activeAdminIds(appraisal.employeeId), {
    title: `${appraisal.employee.name}'s appraisal has started`,
    body: `Their appraisal form for ${period} is now open. You'll be told when they submit it.`,
    link: `/admin/appraisals/${appraisal.id}`,
  });
}

export async function notifyAppraisalSubmitted(appraisalId: string) {
  const appraisal = await loadAppraisal(appraisalId);
  if (!appraisal?.submittedAt) return;
  await send(await activeAdminIds(appraisal.employeeId), {
    title: `${appraisal.employee.name} submitted their appraisal form`,
    body: `Their ${appraisalPeriod(appraisal)} appraisal is ready to review.`,
    link: `/admin/appraisals/${appraisal.id}`,
  });
}

export async function notifyAppraisalFeedbackSent(appraisalId: string) {
  const appraisal = await loadAppraisal(appraisalId);
  if (!appraisal?.feedbackSentAt) return;
  await send([appraisal.employeeId], {
    title: "Your appraisal observations, goals and KPIs are ready",
    body: `Your ${appraisalPeriod(appraisal)} appraisal is complete. Have a look at the observations, goals and KPIs from your appraisal meeting.`,
    link: "/employee/appraisal",
  });
}

// ---- Interviews -------------------------------------------------------------
// Only the assigned interviewer and the person who set the interview up are told.

async function loadInterview(interviewId: string) {
  return prisma.interview.findUnique({
    where: { id: interviewId },
    include: { candidate: { select: { name: true, position: true } } },
  });
}

export async function notifyInterviewAssigned(interviewId: string) {
  const interview = await loadInterview(interviewId);
  if (!interview?.interviewerId) return;
  await send([interview.interviewerId], {
    title: `Interview: ${interview.candidate.name} for ${interview.candidate.position}`,
    body: `You're taking round ${interview.round} on ${formatInterviewTime(interview.scheduledAt)}. Open the link to see the details and fill in your feedback after the interview.`,
    link: interviewLink(interview.id),
  });
}

export async function notifyInterviewCancelled(interview: {
  interviewerId: string | null;
  round: number;
  scheduledAt: Date;
  candidate: { name: string };
}) {
  if (!interview.interviewerId) return;
  await send([interview.interviewerId], {
    title: `Interview cancelled: ${interview.candidate.name}`,
    body: `Round ${interview.round} on ${formatInterviewTime(interview.scheduledAt)} is cancelled. No feedback needed.`,
    link: "/employee",
  });
}

export async function notifyInterviewFeedbackSubmitted(interviewId: string) {
  const interview = await loadInterview(interviewId);
  if (!interview?.submittedAt) return;
  const recipients = interview.createdById ? [interview.createdById] : await activeAdminIds();
  await send(recipients, {
    title: `Feedback in: ${interview.candidate.name}, round ${interview.round}`,
    body: `${interview.interviewerName} submitted their feedback for ${interview.candidate.position}.`,
    link: `/admin/interviews?candidate=${interview.candidateId}`,
  });
}

// ---- Policies --------------------------------------------------------------

export async function notifyPolicyPublished(title: string, uploaderId: string) {
  const people = await prisma.employee.findMany({ where: { status: "active", id: { not: uploaderId } }, select: { id: true } });
  await send(
    people.map((p) => p.id),
    { title: "New policy published", body: `${title}. Have a read when you get a moment.`, link: "/employee/policies" }
  );
}
