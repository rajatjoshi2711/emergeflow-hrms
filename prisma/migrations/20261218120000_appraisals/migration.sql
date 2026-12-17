-- Appraisal month: joined on the 1st to 15th, that month; on the 16th or later, the next.
ALTER TABLE "employees" ADD COLUMN "appraisal_month" SMALLINT;
UPDATE "employees"
SET "appraisal_month" = CASE
  WHEN EXTRACT(DAY FROM "join_date") <= 15 THEN EXTRACT(MONTH FROM "join_date")::SMALLINT
  ELSE (EXTRACT(MONTH FROM "join_date")::INT % 12 + 1)::SMALLINT
END;

CREATE TABLE "appraisals" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "year" SMALLINT NOT NULL,
    "month" SMALLINT NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(3),
    "observations" TEXT,
    "goals" TEXT,
    "kpis" TEXT,
    "feedback_sent_at" TIMESTAMPTZ(3),
    "sent_by_id" TEXT,

    CONSTRAINT "appraisals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "appraisals_employee_id_year_key" ON "appraisals"("employee_id", "year");
CREATE INDEX "appraisals_year_month_idx" ON "appraisals"("year", "month");

ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_sent_by_id_fkey" FOREIGN KEY ("sent_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
