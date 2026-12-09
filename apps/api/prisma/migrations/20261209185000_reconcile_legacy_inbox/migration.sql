-- A Stitch database may already have applied the older notification migration.
-- Keep its rows and free the table name for the main-branch notification migration.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'notification' AND column_name = 'href'
    ) THEN
        ALTER TABLE "notification" RENAME TO "legacy_notification";
        ALTER TABLE "legacy_notification" RENAME CONSTRAINT "notification_pkey" TO "legacy_notification_pkey";
        ALTER TABLE "legacy_notification" RENAME CONSTRAINT "notification_userId_fkey" TO "legacy_notification_userId_fkey";
        ALTER TABLE "legacy_notification" RENAME CONSTRAINT "notification_projectId_fkey" TO "legacy_notification_projectId_fkey";
        ALTER INDEX "notification_dedupeKey_key" RENAME TO "legacy_notification_dedupeKey_key";
        ALTER INDEX "notification_userId_readAt_createdAt_idx" RENAME TO "legacy_notification_userId_readAt_createdAt_idx";
    END IF;
END $$;
