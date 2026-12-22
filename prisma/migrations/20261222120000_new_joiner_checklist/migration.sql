-- Everyone already here stays "not a new joiner", so nobody is locked out.
ALTER TABLE "employees" ADD COLUMN "is_new_joiner" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "employees" ADD COLUMN "checklist_completed_at" TIMESTAMPTZ(3);

CREATE TABLE "checklist_items" (
    "employee_id" TEXT NOT NULL,
    "item_key" TEXT NOT NULL,
    "completed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "checklist_items_pkey" PRIMARY KEY ("employee_id", "item_key")
);

ALTER TABLE "checklist_items" ADD CONSTRAINT "checklist_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
