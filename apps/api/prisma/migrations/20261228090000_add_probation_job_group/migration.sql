-- CreateEnum
CREATE TYPE "hrms"."probation_job_group" AS ENUM ('ENTERPRISE_MANAGER', 'COLLEGE_LEVEL', 'INTERMEDIATE_LEVEL', 'OTHER');

-- AlterTable
ALTER TABLE "hrms"."contracts" ADD COLUMN     "probation_job_group" "hrms"."probation_job_group";
