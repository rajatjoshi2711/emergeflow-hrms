-- AlterTable
ALTER TABLE "employees" ADD COLUMN "phone" TEXT,
ADD COLUMN "emergency_contact" TEXT,
ADD COLUMN "blood_group" TEXT,
ADD COLUMN "permanent_address" TEXT,
ADD COLUMN "current_address" TEXT,
ADD COLUMN "onboarded_at" TIMESTAMPTZ(3);

-- People who already use the system are not sent through the new-hire form.
UPDATE "employees" SET "onboarded_at" = CURRENT_TIMESTAMP;
