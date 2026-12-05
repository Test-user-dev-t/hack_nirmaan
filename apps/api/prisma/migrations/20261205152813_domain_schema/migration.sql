-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ON_HOLD', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('PARTNERSHIP_MANAGER', 'OPS_MANAGER', 'VIEWER');

-- CreateEnum
CREATE TYPE "KpiType" AS ENUM ('ACTIVITY', 'OUTPUT', 'OUTCOME');

-- CreateEnum
CREATE TYPE "KpiAggregation" AS ENUM ('CUMULATIVE', 'INCREMENTAL');

-- CreateEnum
CREATE TYPE "ReportingFrequency" AS ENUM ('MONTHLY', 'QUARTERLY');

-- CreateEnum
CREATE TYPE "ActivityState" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('APPROVED', 'CHANGES_REQUESTED');

-- CreateTable
CREATE TABLE "partner" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "logoBlobKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_grant" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "agreementRef" TEXT,
    "agreementBlobKey" TEXT,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "donor_grant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_funding" (
    "projectId" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_funding_pkey" PRIMARY KEY ("projectId","grantId")
);

-- CreateTable
CREATE TABLE "program_template" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "program_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi_template" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "type" "KpiType" NOT NULL,
    "aggregation" "KpiAggregation" NOT NULL,
    "frequency" "ReportingFrequency" NOT NULL DEFAULT 'MONTHLY',

    CONSTRAINT "kpi_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'DRAFT',
    "programTemplateId" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_member" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ProjectRole" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district" TEXT,
    "state" TEXT,

    CONSTRAINT "site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestone" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "targetDate" DATE NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity" (
    "id" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT,
    "dueDate" DATE,
    "siteId" TEXT,
    "expectedEvidence" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "milestoneId" TEXT,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "type" "KpiType" NOT NULL,
    "aggregation" "KpiAggregation" NOT NULL,
    "frequency" "ReportingFrequency" NOT NULL DEFAULT 'MONTHLY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kpi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_version" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "targetValue" DECIMAL(18,4) NOT NULL,
    "deadline" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_acknowledgement" (
    "id" TEXT NOT NULL,
    "commitmentVersionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_acknowledgement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planned_value" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "plannedValue" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "planned_value_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "supersedesId" TEXT,

    CONSTRAINT "submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_kpi_value" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "siteId" TEXT,
    "value" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "submission_kpi_value_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_activity_status" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "state" "ActivityState" NOT NULL,
    "note" TEXT,

    CONSTRAINT "submission_activity_status_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "blobKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "consentForReports" BOOLEAN NOT NULL DEFAULT false,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "comment" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "milestoneId" TEXT,
    "activityId" TEXT,
    "submissionId" TEXT,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isBlocker" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_receipt" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "receivedOn" DATE NOT NULL,
    "reference" TEXT,
    "documentBlobKey" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_entry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "milestoneId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "spentOn" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "documentBlobKey" TEXT,
    "recordedById" TEXT NOT NULL,
    "supersedesId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_snapshot" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "dataJson" JSONB NOT NULL,
    "templateVersion" TEXT NOT NULL,
    "pdfBlobKey" TEXT NOT NULL,
    "generatedById" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "beforeJson" JSONB,
    "afterJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "donor_grant_partnerId_idx" ON "donor_grant"("partnerId");

-- CreateIndex
CREATE INDEX "project_funding_grantId_idx" ON "project_funding"("grantId");

-- CreateIndex
CREATE UNIQUE INDEX "program_template_name_key" ON "program_template"("name");

-- CreateIndex
CREATE UNIQUE INDEX "kpi_template_templateId_name_key" ON "kpi_template"("templateId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "project_code_key" ON "project"("code");

-- CreateIndex
CREATE INDEX "project_status_idx" ON "project"("status");

-- CreateIndex
CREATE INDEX "project_member_userId_idx" ON "project_member"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "project_member_projectId_userId_key" ON "project_member"("projectId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "site_projectId_name_key" ON "site"("projectId", "name");

-- CreateIndex
CREATE INDEX "milestone_projectId_sortOrder_idx" ON "milestone"("projectId", "sortOrder");

-- CreateIndex
CREATE INDEX "activity_milestoneId_sortOrder_idx" ON "activity"("milestoneId", "sortOrder");

-- CreateIndex
CREATE INDEX "activity_ownerId_idx" ON "activity"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "kpi_projectId_name_key" ON "kpi"("projectId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "commitment_version_kpiId_version_key" ON "commitment_version"("kpiId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "commitment_acknowledgement_commitmentVersionId_userId_key" ON "commitment_acknowledgement"("commitmentVersionId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "planned_value_kpiId_periodStart_key" ON "planned_value"("kpiId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "submission_supersedesId_key" ON "submission"("supersedesId");

-- CreateIndex
CREATE INDEX "submission_projectId_periodStart_idx" ON "submission"("projectId", "periodStart");

-- CreateIndex
CREATE INDEX "submission_kpi_value_submissionId_idx" ON "submission_kpi_value"("submissionId");

-- CreateIndex
CREATE INDEX "submission_kpi_value_kpiId_idx" ON "submission_kpi_value"("kpiId");

-- CreateIndex
CREATE INDEX "submission_activity_status_activityId_idx" ON "submission_activity_status"("activityId");

-- CreateIndex
CREATE UNIQUE INDEX "submission_activity_status_submissionId_activityId_key" ON "submission_activity_status"("submissionId", "activityId");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_blobKey_key" ON "evidence"("blobKey");

-- CreateIndex
CREATE INDEX "evidence_submissionId_idx" ON "evidence"("submissionId");

-- CreateIndex
CREATE INDEX "review_submissionId_decidedAt_idx" ON "review"("submissionId", "decidedAt");

-- CreateIndex
CREATE INDEX "comment_projectId_createdAt_idx" ON "comment"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "comment_isBlocker_resolvedAt_idx" ON "comment"("isBlocker", "resolvedAt");

-- CreateIndex
CREATE INDEX "fund_receipt_projectId_idx" ON "fund_receipt"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "expense_entry_supersedesId_key" ON "expense_entry"("supersedesId");

-- CreateIndex
CREATE INDEX "expense_entry_projectId_spentOn_idx" ON "expense_entry"("projectId", "spentOn");

-- CreateIndex
CREATE UNIQUE INDEX "report_snapshot_projectId_periodStart_periodEnd_versionNo_key" ON "report_snapshot"("projectId", "periodStart", "periodEnd", "versionNo");

-- CreateIndex
CREATE INDEX "audit_log_entityType_entityId_idx" ON "audit_log"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_log_createdAt_idx" ON "audit_log"("createdAt");

-- AddForeignKey
ALTER TABLE "donor_grant" ADD CONSTRAINT "donor_grant_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_funding" ADD CONSTRAINT "project_funding_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_funding" ADD CONSTRAINT "project_funding_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "donor_grant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_template" ADD CONSTRAINT "kpi_template_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "program_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_programTemplateId_fkey" FOREIGN KEY ("programTemplateId") REFERENCES "program_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site" ADD CONSTRAINT "site_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone" ADD CONSTRAINT "milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity" ADD CONSTRAINT "activity_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity" ADD CONSTRAINT "activity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity" ADD CONSTRAINT "activity_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi" ADD CONSTRAINT "kpi_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi" ADD CONSTRAINT "kpi_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_version" ADD CONSTRAINT "commitment_version_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "kpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_version" ADD CONSTRAINT "commitment_version_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_acknowledgement" ADD CONSTRAINT "commitment_acknowledgement_commitmentVersionId_fkey" FOREIGN KEY ("commitmentVersionId") REFERENCES "commitment_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_acknowledgement" ADD CONSTRAINT "commitment_acknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planned_value" ADD CONSTRAINT "planned_value_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "kpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_kpi_value" ADD CONSTRAINT "submission_kpi_value_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_kpi_value" ADD CONSTRAINT "submission_kpi_value_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "kpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_kpi_value" ADD CONSTRAINT "submission_kpi_value_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_activity_status" ADD CONSTRAINT "submission_activity_status_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_activity_status" ADD CONSTRAINT "submission_activity_status_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_receipt" ADD CONSTRAINT "fund_receipt_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_receipt" ADD CONSTRAINT "fund_receipt_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "donor_grant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_receipt" ADD CONSTRAINT "fund_receipt_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "expense_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_snapshot" ADD CONSTRAINT "report_snapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_snapshot" ADD CONSTRAINT "report_snapshot_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL that Prisma's schema language cannot express.
-- Put this at the END of the migration that creates the domain tables
-- (create the migration with `prisma migrate dev --create-only`, then append this and apply).
-- UNTESTED against a real Postgres: run it once locally and fix anything that errors.
-- Column names are camelCase and quoted because the Prisma models do not @map columns.

-- 1) One KPI value per (submission, KPI, site). NULL site_id counts as "project-wide",
--    and Postgres treats NULLs as distinct in a normal unique index, so use two partial indexes.
CREATE UNIQUE INDEX submission_kpi_value_project_wide_uniq
  ON submission_kpi_value ("submissionId", "kpiId")
  WHERE "siteId" IS NULL;

CREATE UNIQUE INDEX submission_kpi_value_site_uniq
  ON submission_kpi_value ("submissionId", "kpiId", "siteId")
  WHERE "siteId" IS NOT NULL;

-- 2) A comment targets at most one of: milestone, activity, submission.
--    (No target = a project-level comment.)
ALTER TABLE "comment"
  ADD CONSTRAINT comment_single_target CHECK (
    (("milestoneId" IS NOT NULL)::int
     + ("activityId" IS NOT NULL)::int
     + ("submissionId" IS NOT NULL)::int) <= 1
  );

-- 3) Append-only tables: block UPDATE and DELETE at the database level.
--    A correction is always a new row (see AGENTS.md). TRUNCATE is not blocked by these row
--    triggers, so test setup can still clear tables with TRUNCATE ... CASCADE.
CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only: write a new row instead', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER submission_append_only
  BEFORE UPDATE OR DELETE ON submission
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER submission_kpi_value_append_only
  BEFORE UPDATE OR DELETE ON submission_kpi_value
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER submission_activity_status_append_only
  BEFORE UPDATE OR DELETE ON submission_activity_status
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER review_append_only
  BEFORE UPDATE OR DELETE ON review
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER commitment_version_append_only
  BEFORE UPDATE OR DELETE ON commitment_version
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER commitment_acknowledgement_append_only
  BEFORE UPDATE OR DELETE ON commitment_acknowledgement
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER fund_receipt_append_only
  BEFORE UPDATE OR DELETE ON fund_receipt
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER expense_entry_append_only
  BEFORE UPDATE OR DELETE ON expense_entry
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Finalized reports are immutable too.
CREATE TRIGGER report_snapshot_append_only
  BEFORE UPDATE OR DELETE ON report_snapshot
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Deliberately NOT append-only: evidence (consent can be withdrawn), comment (blockers get
-- resolved), and all plan/reference tables (changes go to audit_log instead).
