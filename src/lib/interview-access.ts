import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import { MAX_ROUND, parseIndiaDateTime, RESUME_RETENTION_DAYS } from "@/lib/interviews";

/** Only HR and admins run interviews. Everyone else gets a plain 404, so the module stays invisible. */
export function canManageInterviews(role: string | undefined): boolean {
  return canManagePeople(role);
}

/**
 * Checks the round, interviewer and time for a new interview. The interviewer can be
 * anyone active, admins and HR included.
 */
export async function validateInterviewInput(input: { round: unknown; interviewerId: unknown; scheduledAt: unknown }) {
  const round = Number(input.round);
  if (!Number.isInteger(round) || round < 1 || round > MAX_ROUND) {
    return { error: `Pick a round from 1 to ${MAX_ROUND}` } as const;
  }
  const scheduledAt = typeof input.scheduledAt === "string" ? parseIndiaDateTime(input.scheduledAt) : null;
  if (!scheduledAt) return { error: "Enter the interview date and time" } as const;
  const interviewer =
    typeof input.interviewerId === "string"
      ? await prisma.employee.findUnique({ where: { id: input.interviewerId }, select: { id: true, name: true, status: true } })
      : null;
  if (!interviewer || interviewer.status !== "active") return { error: "Choose who takes the interview" } as const;
  return { round, scheduledAt, interviewer } as const;
}

/**
 * Deletes resumes 60 days after the candidate's first round (their earliest interview if
 * round 1 was cancelled). Returns how many were deleted. Safe to run any number of times.
 */
export async function purgeOldResumes(now = new Date()): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "candidates" AS c
    SET "resume_data" = NULL, "resume_deleted_at" = ${now}
    WHERE c."resume_data" IS NOT NULL
      AND (
        SELECT COALESCE(MIN(i."scheduled_at") FILTER (WHERE i."round" = 1), MIN(i."scheduled_at"))
        FROM "interviews" AS i
        WHERE i."candidate_id" = c."id"
      ) <= ${now}::timestamptz - make_interval(days => ${RESUME_RETENTION_DAYS}::int)`;
}
