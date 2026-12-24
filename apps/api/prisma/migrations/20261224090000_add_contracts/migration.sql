-- AlterEnum
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'ALLOWANCE_TYPE';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'CONTRACT';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'CONTRACT_APPENDIX';

-- CreateEnum
CREATE TYPE "hrms"."contract_exception" AS ENUM ('OLDER_WORKER', 'FOREIGN_WORKER', 'UNION_OFFICER');

-- AlterTable
ALTER TABLE "hrms"."employees"
  ALTER COLUMN "contract_type" DROP NOT NULL,
  ADD COLUMN "prior_definite_terms" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
-- Prisma does not know collations: without one, "Đ" sorts after "Z" on some servers.
CREATE TABLE "hrms"."allowance_types" (
    "id" UUID NOT NULL,
    "name" TEXT COLLATE "vi-x-icu" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "allowance_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."contracts" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "type" "hrms"."contract_type" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "legal_exception" "hrms"."contract_exception",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."contract_versions" (
    "id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "job_title" TEXT NOT NULL,
    "workplace" TEXT NOT NULL,
    "salary" TEXT NOT NULL,
    "other_terms" TEXT,
    "signed_copy_file_id" UUID,
    "signed_copy_file_name" TEXT,
    "signed_copy_content_type" TEXT,
    "signed_copy_size_bytes" INTEGER,
    "signed_copy_uploaded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contract_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."contract_allowances" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "allowance_type_id" UUID NOT NULL,
    "amount" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contract_allowances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "allowance_types_name_key" ON "hrms"."allowance_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_number_key" ON "hrms"."contracts"("number");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_employee_id_start_date_key" ON "hrms"."contracts"("employee_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "contract_versions_contract_id_sequence_key" ON "hrms"."contract_versions"("contract_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "contract_versions_contract_id_effective_from_key" ON "hrms"."contract_versions"("contract_id", "effective_from");

-- CreateIndex
CREATE INDEX "contract_allowances_allowance_type_id_idx" ON "hrms"."contract_allowances"("allowance_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_allowances_version_id_allowance_type_id_key" ON "hrms"."contract_allowances"("version_id", "allowance_type_id");

-- AddForeignKey
ALTER TABLE "hrms"."contracts" ADD CONSTRAINT "contracts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."contract_versions" ADD CONSTRAINT "contract_versions_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hrms"."contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."contract_allowances" ADD CONSTRAINT "contract_allowances_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "hrms"."contract_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."contract_allowances" ADD CONSTRAINT "contract_allowances_allowance_type_id_fkey" FOREIGN KEY ("allowance_type_id") REFERENCES "hrms"."allowance_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The signed papers now belong to the contract, so the rows of these two types go before the enum
-- loses them.
DELETE FROM "hrms"."employee_documents" WHERE "type" IN ('LABOUR_CONTRACT', 'CONTRACT_APPENDIX');
DELETE FROM "hrms"."profile_change_documents" WHERE "type" IN ('LABOUR_CONTRACT', 'CONTRACT_APPENDIX');

-- AlterEnum
CREATE TYPE "hrms"."document_type_new" AS ENUM ('ID_CARD_COPY', 'DEGREE_OR_CERTIFICATE', 'OTHER');
ALTER TABLE "hrms"."employee_documents" ALTER COLUMN "type" TYPE "hrms"."document_type_new" USING ("type"::text::"hrms"."document_type_new");
ALTER TABLE "hrms"."profile_change_documents" ALTER COLUMN "type" TYPE "hrms"."document_type_new" USING ("type"::text::"hrms"."document_type_new");
DROP TYPE "hrms"."document_type";
ALTER TYPE "hrms"."document_type_new" RENAME TO "document_type";

-- A request can no longer change the contract type; one left with nothing to change would block
-- the employee from sending another.
UPDATE "hrms"."profile_change_requests" SET "proposed_values" = "proposed_values" - 'contractType'
WHERE "proposed_values" ? 'contractType';
UPDATE "hrms"."profile_change_requests" AS request
SET "status" = 'CANCELLED', "updated_at" = CURRENT_TIMESTAMP
WHERE "status" = 'PENDING' AND "proposed_values" = '{}'::jsonb
  AND NOT EXISTS (
    SELECT 1 FROM "hrms"."profile_change_documents" WHERE "request_id" = request."id"
  );
