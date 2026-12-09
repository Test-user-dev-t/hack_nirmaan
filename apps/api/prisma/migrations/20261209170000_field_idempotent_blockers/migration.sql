-- AlterTable
ALTER TABLE "submission" ADD COLUMN "clientId" TEXT,
ADD COLUMN "clientCapturedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "comment" ADD COLUMN "siteId" TEXT,
ADD COLUMN "clientId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "submission_submittedById_clientId_key" ON "submission"("submittedById", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "comment_authorId_clientId_key" ON "comment"("authorId", "clientId");

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;
