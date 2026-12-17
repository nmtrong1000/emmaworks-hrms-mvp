-- AlterTable
ALTER TABLE "hrms"."leave_types" ADD COLUMN "color" CHAR(7) NOT NULL DEFAULT '#5f6368';

ALTER TABLE "hrms"."leave_types" ADD CONSTRAINT "leave_types_color_check" CHECK ("color" ~ '^#[0-9a-f]{6}$');

-- The seeded types start with different colors, so HR can tell them apart before Admin picks any.
UPDATE "hrms"."leave_types" SET "color" = CASE "code"
    WHEN 'ANNUAL' THEN '#0b6bcb'
    WHEN 'PERSONAL_MARRIAGE' THEN '#7b3fa0'
    WHEN 'PERSONAL_CHILD_MARRIAGE' THEN '#c2185b'
    WHEN 'SICK' THEN '#c25700'
    WHEN 'MATERNITY' THEN '#00796b'
    WHEN 'UNPAID' THEN '#7a4a2b'
    ELSE "color"
END;
