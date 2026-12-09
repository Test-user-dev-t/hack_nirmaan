CREATE TYPE "NotificationKind" AS ENUM ('SUBMISSION', 'REVIEW', 'COMMENT', 'BLOCKER', 'REMINDER', 'PLAN');

CREATE TABLE "legacy_notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "kind" "NotificationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "legacy_notification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "legacy_notification_dedupeKey_key" ON "legacy_notification"("dedupeKey");
CREATE INDEX "legacy_notification_userId_readAt_createdAt_idx" ON "legacy_notification"("userId", "readAt", "createdAt");

ALTER TABLE "legacy_notification" ADD CONSTRAINT "legacy_notification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "legacy_notification" ADD CONSTRAINT "legacy_notification_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
