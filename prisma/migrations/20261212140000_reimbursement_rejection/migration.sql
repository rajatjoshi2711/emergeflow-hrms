-- Admins can now reject a reimbursement claim, with a reason.
ALTER TYPE "ClaimStatus" ADD VALUE 'rejected';

ALTER TABLE "reimbursement_claims" ADD COLUMN "rejection_reason" TEXT;
