-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "hrms";

-- CreateEnum
CREATE TYPE "hrms"."gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "hrms"."contract_type" AS ENUM ('PROBATION', 'DEFINITE_TERM', 'INDEFINITE_TERM');

-- CreateEnum
CREATE TYPE "hrms"."employee_status" AS ENUM ('ACTIVE', 'RESIGNED');

-- CreateEnum
CREATE TYPE "hrms"."role" AS ENUM ('ADMIN', 'HR', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "hrms"."account_status" AS ENUM ('ACTIVE', 'DEACTIVATED', 'CLOSED');

-- CreateEnum
CREATE TYPE "hrms"."language" AS ENUM ('VI', 'EN');

-- CreateEnum
CREATE TYPE "hrms"."audit_action" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "hrms"."audit_entity_type" AS ENUM ('DEPARTMENT', 'POSITION', 'EMPLOYEE', 'USER_ACCOUNT');

-- CreateTable
CREATE TABLE "hrms"."departments" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."positions" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."employees" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "work_email" TEXT NOT NULL,
    "date_of_birth" DATE,
    "gender" "hrms"."gender",
    "phone" TEXT,
    "address" TEXT,
    "department_id" UUID NOT NULL,
    "position_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "contract_type" "hrms"."contract_type" NOT NULL,
    "status" "hrms"."employee_status" NOT NULL DEFAULT 'ACTIVE',
    "last_working_day" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."user_accounts" (
    "id" UUID NOT NULL,
    "cognito_sub" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "hrms"."role" NOT NULL,
    "status" "hrms"."account_status" NOT NULL DEFAULT 'ACTIVE',
    "language" "hrms"."language" NOT NULL,
    "employee_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."audit_log_entries" (
    "id" UUID NOT NULL,
    "actor_account_id" UUID,
    "action" "hrms"."audit_action" NOT NULL,
    "entity_type" "hrms"."audit_entity_type" NOT NULL,
    "entity_id" UUID NOT NULL,
    "employee_id" UUID,
    "changes" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "hrms"."departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "positions_name_key" ON "hrms"."positions"("name");

-- CreateIndex
CREATE UNIQUE INDEX "employees_code_key" ON "hrms"."employees"("code");

-- CreateIndex
CREATE UNIQUE INDEX "employees_work_email_key" ON "hrms"."employees"("work_email");

-- CreateIndex
CREATE INDEX "employees_status_last_working_day_idx" ON "hrms"."employees"("status", "last_working_day");

-- CreateIndex
CREATE INDEX "employees_full_name_idx" ON "hrms"."employees"("full_name");

-- CreateIndex
CREATE INDEX "employees_department_id_idx" ON "hrms"."employees"("department_id");

-- CreateIndex
CREATE INDEX "employees_position_id_idx" ON "hrms"."employees"("position_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_cognito_sub_key" ON "hrms"."user_accounts"("cognito_sub");

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_email_key" ON "hrms"."user_accounts"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_employee_id_key" ON "hrms"."user_accounts"("employee_id");

-- CreateIndex
CREATE INDEX "audit_log_entries_created_at_idx" ON "hrms"."audit_log_entries"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_entries_actor_account_id_created_at_idx" ON "hrms"."audit_log_entries"("actor_account_id", "created_at");

-- AddForeignKey
ALTER TABLE "hrms"."employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "hrms"."departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."employees" ADD CONSTRAINT "employees_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "hrms"."positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

