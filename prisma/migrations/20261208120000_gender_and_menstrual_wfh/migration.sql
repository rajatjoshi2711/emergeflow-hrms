-- Gender is collected at onboarding. Nullable because people onboarded before
-- this change have none recorded; admins fill it in from the People page.
CREATE TYPE "Gender" AS ENUM ('female', 'male');
ALTER TABLE "employees" ADD COLUMN "gender" "Gender";

-- Menstrual WFH shares the request and ledger tables with regular WFH, told
-- apart by kind. Every existing row is regular WFH.
CREATE TYPE "WfhKind" AS ENUM ('regular', 'menstrual');
ALTER TABLE "wfh_requests" ADD COLUMN "kind" "WfhKind" NOT NULL DEFAULT 'regular';
ALTER TABLE "wfh_ledger_entries" ADD COLUMN "kind" "WfhKind" NOT NULL DEFAULT 'regular';
