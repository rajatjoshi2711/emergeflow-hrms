CREATE TYPE "InterviewResult" AS ENUM ('select', 'reject', 'backup');

CREATE TABLE "candidates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "resume_file_name" TEXT NOT NULL,
    "resume_mime_type" TEXT NOT NULL,
    "resume_size" INTEGER NOT NULL,
    "resume_data" BYTEA NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "candidates_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "candidates_created_at_idx" ON "candidates"("created_at");

CREATE TABLE "interviews" (
    "id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "round" SMALLINT NOT NULL,
    "interviewer_id" TEXT,
    "interviewer_name" TEXT NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(3),
    "coding_question" TEXT,
    "coding_comments" TEXT,
    "communication_comments" TEXT,
    "attitude" TEXT,
    "general_comments" TEXT,
    "result" "InterviewResult",
    CONSTRAINT "interviews_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "interviews_candidate_id_idx" ON "interviews"("candidate_id");
CREATE INDEX "interviews_interviewer_id_idx" ON "interviews"("interviewer_id");

ALTER TABLE "candidates" ADD CONSTRAINT "candidates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_interviewer_id_fkey" FOREIGN KEY ("interviewer_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
