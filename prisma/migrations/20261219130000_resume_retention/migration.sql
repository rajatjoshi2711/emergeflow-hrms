-- Resumes are deleted 60 days after a candidate's first round.
ALTER TABLE "candidates" ALTER COLUMN "resume_data" DROP NOT NULL;
ALTER TABLE "candidates" ADD COLUMN "resume_deleted_at" TIMESTAMPTZ(3);
