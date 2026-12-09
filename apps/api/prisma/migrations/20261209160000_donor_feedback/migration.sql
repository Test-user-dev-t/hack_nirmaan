-- CreateTable
CREATE TABLE "report_acknowledgement" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_acknowledgement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_message" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "fromFunder" BOOLEAN NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_acknowledgement_snapshotId_userId_key" ON "report_acknowledgement"("snapshotId", "userId");

-- CreateIndex
CREATE INDEX "report_message_snapshotId_partnerId_createdAt_idx" ON "report_message"("snapshotId", "partnerId", "createdAt");

-- AddForeignKey
ALTER TABLE "report_acknowledgement" ADD CONSTRAINT "report_acknowledgement_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "report_snapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_acknowledgement" ADD CONSTRAINT "report_acknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_acknowledgement" ADD CONSTRAINT "report_acknowledgement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_message" ADD CONSTRAINT "report_message_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "report_snapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_message" ADD CONSTRAINT "report_message_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_message" ADD CONSTRAINT "report_message_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Append-only: an acknowledgement or a message is never edited or removed.
CREATE TRIGGER report_acknowledgement_append_only BEFORE UPDATE OR DELETE ON "report_acknowledgement"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER report_message_append_only BEFORE UPDATE OR DELETE ON "report_message"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
