CREATE TYPE "AssetType" AS ENUM ('laptop', 'monitor', 'mouse');

CREATE TABLE "assets" (
    "id" TEXT NOT NULL,
    "type" "AssetType" NOT NULL,
    "employee_id" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "asset_code" TEXT NOT NULL,
    "model_specs" TEXT,
    "issued_on" DATE,
    "vendor_name" TEXT,
    "cost" DECIMAL(12,2),
    "cost_plus_gst" BOOLEAN NOT NULL DEFAULT false,
    "recorded_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returned_at" TIMESTAMPTZ(3),
    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "assets_type_returned_at_idx" ON "assets"("type", "returned_at");
CREATE INDEX "assets_employee_id_idx" ON "assets"("employee_id");
-- An asset ID can only be out with one person at a time.
CREATE UNIQUE INDEX "assets_active_code_key" ON "assets"("type", lower("asset_code")) WHERE "returned_at" IS NULL;

ALTER TABLE "assets" ADD CONSTRAINT "assets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assets" ADD CONSTRAINT "assets_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
