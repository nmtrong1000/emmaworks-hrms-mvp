-- CreateEnum
CREATE TYPE "hrms"."document_type" AS ENUM ('LABOUR_CONTRACT', 'CONTRACT_APPENDIX', 'ID_CARD_COPY', 'DEGREE_OR_CERTIFICATE', 'OTHER');

-- CreateEnum
CREATE TYPE "hrms"."profile_change_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'EMPLOYEE_DOCUMENT';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'PROFILE_CHANGE_REQUEST';

-- AlterTable
ALTER TABLE "hrms"."employees" ADD COLUMN     "bank_account_holder" TEXT,
ADD COLUMN     "bank_account_number" TEXT,
ADD COLUMN     "bank_name" TEXT,
ADD COLUMN     "national_id_index" TEXT,
ADD COLUMN     "national_id_issue_date" DATE,
ADD COLUMN     "national_id_issue_place" TEXT,
ADD COLUMN     "national_id_number" TEXT;

-- CreateTable
CREATE TABLE "hrms"."employee_documents" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "type" "hrms"."document_type" NOT NULL,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by_account_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."profile_change_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "status" "hrms"."profile_change_request_status" NOT NULL DEFAULT 'PENDING',
    "proposed_values" JSONB NOT NULL,
    "rejection_reason" TEXT,
    "decided_by_account_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "self_approved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "profile_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_documents_employee_id_created_at_idx" ON "hrms"."employee_documents"("employee_id", "created_at");

-- CreateIndex
CREATE INDEX "profile_change_requests_status_created_at_idx" ON "hrms"."profile_change_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "profile_change_requests_employee_id_created_at_idx" ON "hrms"."profile_change_requests"("employee_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "employees_national_id_index_key" ON "hrms"."employees"("national_id_index");

-- AddForeignKey
ALTER TABLE "hrms"."employee_documents" ADD CONSTRAINT "employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."profile_change_requests" ADD CONSTRAINT "profile_change_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: Prisma cannot declare a partial unique index. An employee has at most one
-- pending profile change request (docs/phases/P4_EMPLOYEE_SELF_SERVICE.md, Open question 7).
CREATE UNIQUE INDEX "profile_change_requests_one_pending_per_employee" ON "hrms"."profile_change_requests"("employee_id") WHERE "status" = 'PENDING';
