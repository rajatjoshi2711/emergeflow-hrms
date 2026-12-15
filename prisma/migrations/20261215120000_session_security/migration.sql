-- Bumped to sign out every session of a person at once (password change, reset, sign-out).
ALTER TABLE "employees" ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0;

-- Login throttling: consecutive failures, and when a temporary lock ends.
ALTER TABLE "employees" ADD COLUMN "failed_logins" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "employees" ADD COLUMN "locked_until" TIMESTAMPTZ(3);
