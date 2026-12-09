-- AlterEnum
ALTER TYPE "ProjectRole" ADD VALUE 'FIELD';

-- AlterTable
ALTER TABLE "expense_entry" ADD COLUMN     "siteId" TEXT,
ADD COLUMN     "submissionId" TEXT;

-- AlterTable
ALTER TABLE "project_member" ADD COLUMN     "siteId" TEXT;

-- AlterTable
ALTER TABLE "submission" ADD COLUMN     "siteId" TEXT;

-- CreateTable
CREATE TABLE "partner_contact" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "canSeeFinancials" BOOLEAN NOT NULL DEFAULT false,
    "invitedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "partner_contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_issue" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_issue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partner_contact_userId_idx" ON "partner_contact"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "partner_contact_partnerId_userId_key" ON "partner_contact"("partnerId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "report_issue_snapshotId_key" ON "report_issue"("snapshotId");

-- CreateIndex
CREATE INDEX "expense_entry_submissionId_idx" ON "expense_entry"("submissionId");

-- CreateIndex
CREATE INDEX "submission_siteId_idx" ON "submission"("siteId");

-- AddForeignKey
ALTER TABLE "partner_contact" ADD CONSTRAINT "partner_contact_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_contact" ADD CONSTRAINT "partner_contact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_contact" ADD CONSTRAINT "partner_contact_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_issue" ADD CONSTRAINT "report_issue_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "report_snapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_issue" ADD CONSTRAINT "report_issue_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------
-- Hand-written additions (expand only: nothing existing is changed or dropped).

-- 1. Project membership: one project-wide row per person, and one row per person and site.
--    Postgres treats NULLs as distinct, so a plain unique on (projectId, userId, siteId) would let
--    the same person be added project-wide twice. The existing project_member_projectId_userId_key
--    stays in place for now, so today a person still has at most one row per project.
CREATE UNIQUE INDEX project_member_project_wide_uniq
  ON project_member ("projectId", "userId") WHERE "siteId" IS NULL;
CREATE UNIQUE INDEX project_member_site_uniq
  ON project_member ("projectId", "userId", "siteId") WHERE "siteId" IS NOT NULL;

-- 2. A field coordinator is always scoped to one site. Compared as text, because a value added to
--    an enum cannot be used in the same transaction that adds it.
ALTER TABLE project_member
  ADD CONSTRAINT project_member_field_has_site CHECK ("role"::text <> 'FIELD' OR "siteId" IS NOT NULL);

-- 3. Issuing a report to the funder is append-only, like the snapshot it points at.
CREATE TRIGGER report_issue_append_only
  BEFORE UPDATE OR DELETE ON report_issue
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
