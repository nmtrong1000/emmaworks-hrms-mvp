-- AlterEnum
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'COMPANY_DETAILS';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'CONTRACT_TEMPLATE';

-- CreateEnum
CREATE TYPE "hrms"."contract_template_kind" AS ENUM ('PROBATION', 'DEFINITE_TERM', 'INDEFINITE_TERM', 'APPENDIX');

-- AlterTable
ALTER TABLE "hrms"."contract_versions" DROP COLUMN "workplace";

-- CreateTable
CREATE TABLE "hrms"."company_details" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tax_code" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "legal_representative" TEXT NOT NULL,
    "legal_representative_title" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "company_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."contract_templates" (
    "id" UUID NOT NULL,
    "kind" "hrms"."contract_template_kind" NOT NULL,
    "file_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "tag_map" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contract_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_kind_key" ON "hrms"."contract_templates"("kind");
