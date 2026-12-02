-- WFH requests now require a reason. Requests made before this change have
-- none, so they get a placeholder that says so rather than an empty string.
ALTER TABLE "wfh_requests" ADD COLUMN "reason" TEXT;

UPDATE "wfh_requests"
SET "reason" = 'Not recorded (requested before reasons were required)'
WHERE "reason" IS NULL;

ALTER TABLE "wfh_requests" ALTER COLUMN "reason" SET NOT NULL;
