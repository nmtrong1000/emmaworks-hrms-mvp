-- Attendance requests retain employee proposals and their decisions; reminders are sent once per record.
CREATE TYPE "hrms"."correction_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "hrms"."overtime_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'ATTENDANCE_RECORD';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'CORRECTION_REQUEST';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'OVERTIME_REQUEST';

ALTER TABLE "hrms"."attendance_records"
    ADD COLUMN "checkout_reminder_sent_at" TIMESTAMPTZ(3);

CREATE TABLE "hrms"."correction_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "work_date" DATE NOT NULL,
    "proposed_check_in_at" TIMESTAMPTZ(3) NOT NULL,
    "proposed_check_out_at" TIMESTAMPTZ(3),
    "reason" TEXT NOT NULL,
    "status" "hrms"."correction_request_status" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "decided_by_account_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "self_approved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "correction_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "correction_requests_checkout_check" CHECK ("proposed_check_out_at" IS NULL OR "proposed_check_out_at" >= "proposed_check_in_at")
);

CREATE TABLE "hrms"."overtime_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "work_date" DATE NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "hrms"."overtime_request_status" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "decided_by_account_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "self_approved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "overtime_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "overtime_requests_interval_check" CHECK ("start_at" < "end_at")
);

CREATE INDEX "correction_requests_status_created_at_idx" ON "hrms"."correction_requests"("status", "created_at");
CREATE INDEX "correction_requests_employee_id_work_date_created_at_idx" ON "hrms"."correction_requests"("employee_id", "work_date", "created_at");
CREATE UNIQUE INDEX "correction_requests_one_pending_per_day_idx" ON "hrms"."correction_requests"("employee_id", "work_date") WHERE "status" = 'PENDING';
CREATE INDEX "overtime_requests_status_created_at_idx" ON "hrms"."overtime_requests"("status", "created_at");
CREATE INDEX "overtime_requests_employee_id_work_date_start_at_idx" ON "hrms"."overtime_requests"("employee_id", "work_date", "start_at");

ALTER TABLE "hrms"."correction_requests" ADD CONSTRAINT "correction_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hrms"."overtime_requests" ADD CONSTRAINT "overtime_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
