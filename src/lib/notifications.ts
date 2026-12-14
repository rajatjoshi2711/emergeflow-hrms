import { prisma } from "@/lib/db";
import { sendNotificationEmails } from "@/lib/email";
import { formatAmount, formatDate, formatDateRange, LEAVE_LABEL } from "@/lib/format";

type Notice = { title: string; body: string; link: string };

/**
 * Sends a notice to each recipient, in the app and by email. A failure here never undoes
 * or fails the action that triggered it: the request is already saved, so it is only logged.
 */
async function send(recipientIds: (string | null | undefined)[], notice: Notice) {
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
    await sendNotificationEmails(people.map((p) => ({ to: p.email, name: p.name, ...notice })));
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

export async function notifyLeaveSubmitted(requestId: string) {
  const request = await loadLeave(requestId);
  if (!request || request.status !== "pending") return;
  await send(await approversFor(request.employee), {
    title: `${request.employee.name} requested leave`,
    body: `${leaveSummary(request)}. Waiting for your approval.`,
    link: "/admin",
  });
}

export async function notifyLeaveDecided(requestId: string) {
  const request = await loadLeave(requestId);
  if (!request || (request.status !== "approved" && request.status !== "rejected")) return;
  await send([request.employeeId], {
    title: `Your leave was ${DECISION_WORD[request.status]}`,
    body: `${leaveSummary(request)}.`,
    link: "/employee/leave",
  });
}

export async function notifyLeaveCancelled(requestId: string) {
  const request = await loadLeave(requestId);
  if (!request) return;
  await send(await approversFor(request.employee), {
    title: `${request.employee.name} withdrew a leave request`,
    body: `${leaveSummary(request)}. No action needed.`,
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

export async function notifyWfhSubmitted(requestId: string) {
  const request = await loadWfh(requestId);
  if (!request || request.status !== "pending") return;
  await send(await approversFor(request.employee), {
    title: `${request.employee.name} requested WFH`,
    body: `${formatDate(request.wfhDate)}. Waiting for your approval.`,
    link: "/admin",
  });
}

export async function notifyWfhDecided(requestId: string) {
  const request = await loadWfh(requestId);
  if (!request || (request.status !== "approved" && request.status !== "rejected")) return;
  await send([request.employeeId], {
    title: `Your WFH was ${DECISION_WORD[request.status]}`,
    body: `${formatDate(request.wfhDate)}.`,
    link: "/employee/wfh",
  });
}

export async function notifyWfhCancelled(requestId: string) {
  const request = await loadWfh(requestId);
  if (!request || request.kind !== "regular") return;
  await send(await approversFor(request.employee), {
    title: `${request.employee.name} withdrew a WFH request`,
    body: `${formatDate(request.wfhDate)}. No action needed.`,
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

// ---- Policies --------------------------------------------------------------

export async function notifyPolicyPublished(title: string, uploaderId: string) {
  const people = await prisma.employee.findMany({ where: { status: "active", id: { not: uploaderId } }, select: { id: true } });
  await send(
    people.map((p) => p.id),
    { title: "New policy published", body: `${title}. Have a read when you get a moment.`, link: "/employee/policies" }
  );
}
