-- CreateEnum
CREATE TYPE "hrms"."profile_change_document_action" AS ENUM ('ADD', 'DELETE');

-- CreateTable
CREATE TABLE "hrms"."profile_change_documents" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "action" "hrms"."profile_change_document_action" NOT NULL,
    "document_id" UUID,
    "type" "hrms"."document_type" NOT NULL,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "profile_change_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profile_change_documents_request_id_idx" ON "hrms"."profile_change_documents"("request_id");

-- AddForeignKey
ALTER TABLE "hrms"."profile_change_documents" ADD CONSTRAINT "profile_change_documents_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "hrms"."profile_change_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
