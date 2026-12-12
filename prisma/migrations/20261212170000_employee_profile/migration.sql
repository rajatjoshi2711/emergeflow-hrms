-- CreateEnum
CREATE TYPE "ProfileFileKind" AS ENUM ('photo', 'resume', 'document', 'certification');

-- AlterTable
ALTER TABLE "employees" ADD COLUMN "personal_email" TEXT,
ADD COLUMN "date_of_birth" DATE;

-- CreateTable
CREATE TABLE "profile_files" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "kind" "ProfileFileKind" NOT NULL,
    "doc_type" TEXT,
    "title" TEXT,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profile_files_employee_id_doc_type_key" ON "profile_files"("employee_id", "doc_type");

-- CreateIndex
CREATE INDEX "profile_files_employee_id_kind_idx" ON "profile_files"("employee_id", "kind");

-- AddForeignKey
ALTER TABLE "profile_files" ADD CONSTRAINT "profile_files_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
