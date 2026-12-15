-- Leave: leave types with the balance rule of annual leave, entitlements, and requests with their
-- attachment; and the official contract start on the profile.

-- Gender follows the national ID, male or female only. PostgreSQL cannot drop an enum value, so
-- the type is replaced; a profile marked OTHER loses its gender and HR fills it in again.
UPDATE "hrms"."employees" SET "gender" = NULL WHERE "gender" = 'OTHER';
CREATE TYPE "hrms"."gender_new" AS ENUM ('MALE', 'FEMALE');
ALTER TABLE "hrms"."employees" ALTER COLUMN "gender" TYPE "hrms"."gender_new" USING ("gender"::text::"hrms"."gender_new");
DROP TYPE "hrms"."gender";
ALTER TYPE "hrms"."gender_new" RENAME TO "gender";

CREATE TYPE "hrms"."leave_entitlement_source" AS ENUM ('CALCULATED', 'OPENING_BALANCE');
CREATE TYPE "hrms"."leave_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "hrms"."day_half" AS ENUM ('MORNING', 'AFTERNOON');
CREATE TYPE "hrms"."leave_cancel_cause" AS ENUM ('EMPLOYEE', 'HR', 'RESIGNATION');

ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'LEAVE_TYPE';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'LEAVE_ENTITLEMENT';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'LEAVE_REQUEST';

-- AlterTable
ALTER TABLE "hrms"."employees" ADD COLUMN "official_start_date" DATE;

-- CreateTable
CREATE TABLE "hrms"."leave_types" (
    "id" UUID NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "max_days_per_request" DECIMAL(4,1),
    "paid" BOOLEAN NOT NULL,
    "attachments_allowed" BOOLEAN NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "balance_rule" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."leave_entitlements" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "entitled_days" DECIMAL(4,1) NOT NULL,
    "source" "hrms"."leave_entitlement_source" NOT NULL,
    "carry_over_cap" DECIMAL(4,1) NOT NULL,
    "gender" "hrms"."gender",
    "official_start_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leave_entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."leave_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "leave_type_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "start_half" "hrms"."day_half" NOT NULL,
    "end_date" DATE NOT NULL,
    "end_half" "hrms"."day_half" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "hrms"."leave_request_status" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "decided_by_account_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "self_approved" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_by_account_id" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_cause" "hrms"."leave_cancel_cause",
    "attachment_file_name" TEXT,
    "attachment_content_type" TEXT,
    "attachment_size_bytes" INTEGER,
    "attachment_uploaded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_code_key" ON "hrms"."leave_types"("code");

-- CreateIndex
CREATE UNIQUE INDEX "leave_entitlements_employee_id_year_key" ON "hrms"."leave_entitlements"("employee_id", "year");

-- CreateIndex
CREATE INDEX "leave_requests_status_start_date_idx" ON "hrms"."leave_requests"("status", "start_date");

-- CreateIndex
CREATE INDEX "leave_requests_employee_id_start_date_idx" ON "hrms"."leave_requests"("employee_id", "start_date");

-- CreateIndex
CREATE INDEX "leave_requests_leave_type_id_idx" ON "hrms"."leave_requests"("leave_type_id");

-- AddForeignKey
ALTER TABLE "hrms"."leave_entitlements" ADD CONSTRAINT "leave_entitlements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."leave_requests" ADD CONSTRAINT "leave_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."leave_requests" ADD CONSTRAINT "leave_requests_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "hrms"."leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reference data every environment needs. In the migration, not a seed script, because deploys
-- run only migrations: the seeded leave types and the balance rule of annual leave (Labour Code 2019,
-- Art. 113 and 115; sick and maternity leave are paid by social insurance, not the company).
INSERT INTO "hrms"."leave_types" ("id", "code", "name", "max_days_per_request", "paid", "attachments_allowed", "sort_order", "balance_rule", "updated_at")
VALUES
    (gen_random_uuid(), 'ANNUAL', 'Phép năm', NULL, true, false, 1, '{"daysPerMonth": "1", "carryOverCap": "6", "yearlyRules": [{"gender": "MALE", "minServiceYears": 1, "yearlyDays": "14"}, {"gender": "FEMALE", "minServiceYears": 1, "yearlyDays": "16.5"}]}', CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'PERSONAL_MARRIAGE', 'Kết hôn', 3, true, true, 2, NULL, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'PERSONAL_CHILD_MARRIAGE', 'Con kết hôn', 1, true, true, 3, NULL, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'PERSONAL_BEREAVEMENT', 'Tang', 3, true, true, 4, NULL, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'SICK', 'Nghỉ ốm', NULL, false, true, 5, NULL, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'MATERNITY', 'Thai sản', NULL, false, true, 6, NULL, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'UNPAID', 'Nghỉ không lương', NULL, false, false, 7, NULL, CURRENT_TIMESTAMP);
