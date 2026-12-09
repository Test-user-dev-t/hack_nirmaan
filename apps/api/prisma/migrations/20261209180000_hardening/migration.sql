-- Accounts left over from roles that no longer exist are disabled and moved to a valid role,
-- so the role check below can be added safely.
UPDATE "user"
SET "role" = 'ops',
    "disabledAt" = COALESCE("disabledAt", now()),
    "disabledReason" = COALESCE("disabledReason", 'Role no longer exists')
WHERE "role" NOT IN ('admin', 'partnership', 'ops', 'field', 'donor');

-- Only the five roles can be stored.
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("role" IN ('admin', 'partnership', 'ops', 'field', 'donor'));

-- The programme lead role was removed; nothing uses this table any more.
DROP TABLE "program_lead";

-- AlterTable
ALTER TABLE "donor_grant" ADD COLUMN "allowedCategories" TEXT[] DEFAULT ARRAY[]::TEXT[];
