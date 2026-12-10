-- CreateEnum
CREATE TYPE "hrms"."working_calendar_entry_type" AS ENUM ('DAY_OFF', 'WORKING_DAY');

-- AlterEnum
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'SHIFT';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'SHIFT_ASSIGNMENT';
ALTER TYPE "hrms"."audit_entity_type" ADD VALUE 'WORKING_CALENDAR_ENTRY';

-- CreateTable
CREATE TABLE "hrms"."shifts" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."shift_assignments" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shift_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."attendance_records" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "work_date" DATE NOT NULL,
    "check_in_at" TIMESTAMPTZ(3) NOT NULL,
    "check_out_at" TIMESTAMPTZ(3),
    "shift_start_minute" INTEGER NOT NULL,
    "shift_end_minute" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hrms"."working_calendar_entries" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "hrms"."working_calendar_entry_type" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "working_calendar_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shifts_name_key" ON "hrms"."shifts"("name");

-- CreateIndex
CREATE INDEX "shift_assignments_shift_id_idx" ON "hrms"."shift_assignments"("shift_id");

-- CreateIndex
CREATE UNIQUE INDEX "shift_assignments_employee_id_effective_from_key" ON "hrms"."shift_assignments"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "attendance_records_work_date_idx" ON "hrms"."attendance_records"("work_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_employee_id_work_date_key" ON "hrms"."attendance_records"("employee_id", "work_date");

-- CreateIndex
CREATE INDEX "working_calendar_entries_start_date_idx" ON "hrms"."working_calendar_entries"("start_date");

-- AddForeignKey
ALTER TABLE "hrms"."shift_assignments" ADD CONSTRAINT "shift_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."shift_assignments" ADD CONSTRAINT "shift_assignments_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "hrms"."shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrms"."attendance_records" ADD CONSTRAINT "attendance_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hrms"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: Prisma cannot declare check constraints. A shift lies within one day and ends after
-- it starts (BRD 5.1); a working calendar entry does not end before it starts.
ALTER TABLE "hrms"."shifts" ADD CONSTRAINT "shifts_times_check" CHECK ("start_minute" >= 0 AND "start_minute" < "end_minute" AND "end_minute" < 1440);
ALTER TABLE "hrms"."attendance_records" ADD CONSTRAINT "attendance_records_check_out_check" CHECK ("check_out_at" IS NULL OR "check_out_at" >= "check_in_at");
ALTER TABLE "hrms"."working_calendar_entries" ADD CONSTRAINT "working_calendar_entries_dates_check" CHECK ("start_date" <= "end_date");
