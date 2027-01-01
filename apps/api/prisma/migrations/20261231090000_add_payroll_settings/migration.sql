-- AlterEnum
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'PAY_PERIOD_CUT_OFF';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'PAYROLL_RATE_SET';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'EMPLOYEE_TAX_INSURANCE';

-- AlterTable
ALTER TABLE "hrms"."allowance_types" ADD COLUMN     "in_insurance_salary" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tax_free_limit" DECIMAL(15,2),
ADD COLUMN     "taxable" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "hrms"."pay_period_cut_offs" (
    "id" UUID NOT NULL,
    "from_month" CHAR(7) NOT NULL,
    "cut_off_day" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pay_period_cut_offs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."payroll_rate_sets" (
    "id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "employee_social_rate" DECIMAL(5,2) NOT NULL,
    "employee_health_rate" DECIMAL(5,2) NOT NULL,
    "employee_unemployment_rate" DECIMAL(5,2) NOT NULL,
    "employer_social_rate" DECIMAL(5,2) NOT NULL,
    "employer_health_rate" DECIMAL(5,2) NOT NULL,
    "employer_unemployment_rate" DECIMAL(5,2) NOT NULL,
    "union_fee_rate" DECIMAL(5,2) NOT NULL,
    "social_health_cap" DECIMAL(15,2) NOT NULL,
    "unemployment_cap" DECIMAL(15,2) NOT NULL,
    "personal_deduction" DECIMAL(15,2) NOT NULL,
    "dependant_deduction" DECIMAL(15,2) NOT NULL,
    "tax_brackets" JSONB NOT NULL,
    "flat_tax_rate" DECIMAL(5,2) NOT NULL,
    "flat_tax_threshold" DECIMAL(15,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_rate_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."employee_tax_insurance" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "from_month" CHAR(7) NOT NULL,
    "dependants" INTEGER NOT NULL DEFAULT 0,
    "insurance_salary" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employee_tax_insurance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pay_period_cut_offs_from_month_key" ON "hrms"."pay_period_cut_offs"("from_month");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_rate_sets_effective_from_key" ON "hrms"."payroll_rate_sets"("effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "employee_tax_insurance_employee_id_from_month_key" ON "hrms"."employee_tax_insurance"("employee_id", "from_month");

-- AddForeignKey
ALTER TABLE "hrms"."employee_tax_insurance" ADD CONSTRAINT "employee_tax_insurance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
