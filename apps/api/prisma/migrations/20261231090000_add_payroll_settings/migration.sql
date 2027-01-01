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

-- The legal values of 2027 for region I, so payroll has rates from the start. HR changes them in the
-- app. The company's share of social insurance is 0.2 lower from February, for work accidents.
INSERT INTO "hrms"."payroll_rate_sets" (
  "id", "effective_from", "employee_social_rate", "employee_health_rate",
  "employee_unemployment_rate", "employer_social_rate", "employer_health_rate",
  "employer_unemployment_rate", "union_fee_rate", "social_health_cap", "unemployment_cap",
  "personal_deduction", "dependant_deduction", "tax_brackets", "flat_tax_rate",
  "flat_tax_threshold", "updated_at"
) VALUES
  (gen_random_uuid(), '2027-01-01', 8, 1.5, 1, 17.5, 3, 1, 2, 50600000, 114000000, 15500000, 6200000,
   '[{"upTo": "10000000", "rate": "5"}, {"upTo": "30000000", "rate": "10"}, {"upTo": "60000000", "rate": "20"}, {"upTo": "100000000", "rate": "30"}, {"upTo": null, "rate": "35"}]', 10, 5000000, CURRENT_TIMESTAMP),
  (gen_random_uuid(), '2027-02-01', 8, 1.5, 1, 17.3, 3, 1, 2, 50600000, 114000000, 15500000, 6200000,
   '[{"upTo": "10000000", "rate": "5"}, {"upTo": "30000000", "rate": "10"}, {"upTo": "60000000", "rate": "20"}, {"upTo": "100000000", "rate": "30"}, {"upTo": null, "rate": "35"}]', 10, 5000000, CURRENT_TIMESTAMP);
