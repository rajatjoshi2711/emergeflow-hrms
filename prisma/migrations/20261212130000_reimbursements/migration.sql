-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('submitted', 'settled');

-- CreateTable
CREATE TABLE "reimbursement_claims" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "expense_date" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "details" TEXT NOT NULL,
    "physical_receipt" BOOLEAN NOT NULL DEFAULT false,
    "status" "ClaimStatus" NOT NULL DEFAULT 'submitted',
    "estimated_settlement_date" DATE NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settled_at" TIMESTAMPTZ(3),
    "settled_by" TEXT,

    CONSTRAINT "reimbursement_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reimbursement_proofs" (
    "claim_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "reimbursement_proofs_pkey" PRIMARY KEY ("claim_id")
);

-- CreateIndex
CREATE INDEX "reimbursement_claims_employee_id_submitted_at_idx" ON "reimbursement_claims"("employee_id", "submitted_at");

-- CreateIndex
CREATE INDEX "reimbursement_claims_status_idx" ON "reimbursement_claims"("status");

-- AddForeignKey
ALTER TABLE "reimbursement_claims" ADD CONSTRAINT "reimbursement_claims_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reimbursement_claims" ADD CONSTRAINT "reimbursement_claims_settled_by_fkey" FOREIGN KEY ("settled_by") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reimbursement_proofs" ADD CONSTRAINT "reimbursement_proofs_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "reimbursement_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
