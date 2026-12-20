-- The search of every list compares text through this function, so "nguyen" finds "Nguyễn". Prisma
-- cannot write functions. It splits each letter from its marks and drops the marks; "đ" is a letter
-- of its own, not a "d" with a mark.
CREATE FUNCTION "hrms"."to_search_text"("value" TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
  SELECT lower(translate(regexp_replace(normalize("value", NFD), '[\u0300-\u036f]', '', 'g'), 'đĐ', 'dD'))
$$;

-- Prisma does not know collations. Without one, the order of names depends on the server: "Đ" comes
-- after "Z" on some.
ALTER TABLE "hrms"."employees"
  ALTER COLUMN "code" TYPE TEXT COLLATE "vi-x-icu",
  ALTER COLUMN "full_name" TYPE TEXT COLLATE "vi-x-icu",
  ALTER COLUMN "work_email" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."departments" ALTER COLUMN "name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."positions" ALTER COLUMN "name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."shifts" ALTER COLUMN "name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."leave_types" ALTER COLUMN "name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."working_calendar_entries" ALTER COLUMN "name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."user_accounts" ALTER COLUMN "email" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."employee_documents" ALTER COLUMN "file_name" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."correction_requests" ALTER COLUMN "reason" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."overtime_requests" ALTER COLUMN "reason" TYPE TEXT COLLATE "vi-x-icu";
ALTER TABLE "hrms"."leave_requests" ALTER COLUMN "reason" TYPE TEXT COLLATE "vi-x-icu";
