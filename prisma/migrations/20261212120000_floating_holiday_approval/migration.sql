-- Floating holiday picks now go through approval. Existing picks were made when no
-- approval was needed, so they are recorded as approved; new ones start as pending.
ALTER TABLE "floating_holiday_selections"
  ADD COLUMN "status" "RequestStatus" NOT NULL DEFAULT 'approved',
  ADD COLUMN "approver_id" TEXT,
  ADD COLUMN "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "decided_at" TIMESTAMPTZ(3);

ALTER TABLE "floating_holiday_selections" ALTER COLUMN "status" SET DEFAULT 'pending';

ALTER TABLE "floating_holiday_selections" ADD CONSTRAINT "floating_holiday_selections_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
