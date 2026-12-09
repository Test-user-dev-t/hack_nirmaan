-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('REQUIREMENT', 'FEASIBILITY', 'NEGOTIATION', 'PROPOSAL_SENT', 'APPROVED', 'DECLINED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "DonorDecisionType" AS ENUM ('PROPOSAL', 'CHANGE_REQUEST');

-- CreateEnum
CREATE TYPE "DonorDecisionOutcome" AS ENUM ('APPROVED', 'REJECTED', 'REQUESTED_CHANGES');

-- CreateEnum
CREATE TYPE "InteractionType" AS ENUM ('CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'NOTE');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ChangeRequestStatus" AS ENUM ('PENDING', 'FORWARDED_TO_DONOR', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ChangeRequestType" AS ENUM ('BUDGET_OVERRUN', 'TIMELINE_DELAY', 'SCOPE_CHANGE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'FINALISED', 'SENT');

-- AlterEnum
ALTER TYPE "ProjectStatus" ADD VALUE 'CANCELLED';

-- AlterEnum
ALTER TYPE "ProjectRole" ADD VALUE 'FIELD_AGENT';

-- AlterEnum
ALTER TYPE "ReportingFrequency" ADD VALUE 'YEARLY';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "teamId" TEXT;

-- AlterTable
ALTER TABLE "donor_grant" ADD COLUMN     "reportingDay" INTEGER,
ADD COLUMN     "reportingFrequency" "ReportingFrequency";

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "opportunityId" TEXT,
ADD COLUMN     "reportingDay" INTEGER,
ADD COLUMN     "reportingFrequency" "ReportingFrequency";

-- AlterTable
ALTER TABLE "activity" ADD COLUMN     "budgetAmount" DECIMAL(14,2),
ADD COLUMN     "startDate" DATE;

-- AlterTable
ALTER TABLE "expense_entry" ADD COLUMN     "activityId" TEXT;

-- AlterTable
ALTER TABLE "report_snapshot" ADD COLUMN     "draftedById" TEXT,
ADD COLUMN     "sentToDonorAt" TIMESTAMP(3),
ADD COLUMN     "status" "ReportStatus" NOT NULL DEFAULT 'SENT';

-- CreateTable
CREATE TABLE "team" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "programTemplateId" TEXT,
    "title" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "targetSummary" TEXT NOT NULL,
    "targetValue" DECIMAL(18,4),
    "unit" TEXT,
    "periodMonths" INTEGER NOT NULL,
    "status" "OpportunityStatus" NOT NULL DEFAULT 'REQUIREMENT',
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feasibility_round" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "askedById" TEXT NOT NULL,
    "askNote" TEXT NOT NULL,
    "respondedById" TEXT,
    "feasibleTarget" JSONB,
    "resourcesNeeded" TEXT,
    "budgetEstimate" DECIMAL(14,2),
    "timelineMonths" INTEGER,
    "response" TEXT,
    "askedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "feasibility_round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_version" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "needAssessment" TEXT NOT NULL,
    "objectives" JSONB NOT NULL,
    "milestones" JSONB NOT NULL,
    "lineItems" JSONB NOT NULL,
    "budget" DECIMAL(14,2) NOT NULL,
    "cashflow" JSONB NOT NULL,
    "timeline" JSONB NOT NULL,
    "cadence" "ReportingFrequency" NOT NULL,
    "sentToDonorAt" TIMESTAMP(3),
    "sentById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposal_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_decision" (
    "id" TEXT NOT NULL,
    "subjectType" "DonorDecisionType" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "outcome" "DonorDecisionOutcome" NOT NULL,
    "decidedOn" DATE NOT NULL,
    "recordedById" TEXT NOT NULL,
    "evidenceBlobKey" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donor_decision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "change_request" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "activityId" TEXT,
    "type" "ChangeRequestType" NOT NULL,
    "status" "ChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "requestedAmount" DECIMAL(14,2),
    "requestedDueDate" DATE,
    "attachmentBlobKey" TEXT,
    "raisedById" TEXT NOT NULL,
    "forwardedById" TEXT,
    "forwardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "change_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "opportunityId" TEXT,
    "activityId" TEXT,
    "changeRequestId" TEXT,
    "type" "InteractionType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "participants" TEXT[],
    "summary" TEXT NOT NULL,
    "attachmentBlobKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_ack" (
    "id" TEXT NOT NULL,
    "interactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),

    CONSTRAINT "interaction_ack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escalation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "linkedType" TEXT,
    "linkedId" TEXT,
    "raisedById" TEXT NOT NULL,
    "againstRole" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "EscalationStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escalation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_name_key" ON "team"("name");

-- CreateIndex
CREATE INDEX "opportunity_partnerId_status_idx" ON "opportunity"("partnerId", "status");

-- CreateIndex
CREATE INDEX "opportunity_ownerId_status_idx" ON "opportunity"("ownerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "feasibility_round_opportunityId_round_key" ON "feasibility_round"("opportunityId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_opportunityId_key" ON "proposal"("opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_version_proposalId_version_key" ON "proposal_version"("proposalId", "version");

-- CreateIndex
CREATE INDEX "donor_decision_subjectType_subjectId_decidedOn_idx" ON "donor_decision"("subjectType", "subjectId", "decidedOn");

-- CreateIndex
CREATE INDEX "change_request_projectId_status_createdAt_idx" ON "change_request"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "interaction_projectId_occurredAt_idx" ON "interaction"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_opportunityId_occurredAt_idx" ON "interaction"("opportunityId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_ack_userId_acknowledgedAt_requiredAt_idx" ON "interaction_ack"("userId", "acknowledgedAt", "requiredAt");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_ack_interactionId_userId_key" ON "interaction_ack"("interactionId", "userId");

-- CreateIndex
CREATE INDEX "escalation_status_createdAt_idx" ON "escalation"("status", "createdAt");

-- CreateIndex
CREATE INDEX "escalation_projectId_createdAt_idx" ON "escalation"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "project_opportunityId_key" ON "project"("opportunityId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_programTemplateId_fkey" FOREIGN KEY ("programTemplateId") REFERENCES "program_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_askedById_fkey" FOREIGN KEY ("askedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donor_decision" ADD CONSTRAINT "donor_decision_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_forwardedById_fkey" FOREIGN KEY ("forwardedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_changeRequestId_fkey" FOREIGN KEY ("changeRequestId") REFERENCES "change_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_interactionId_fkey" FOREIGN KEY ("interactionId") REFERENCES "interaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Keep the new planning fields internally consistent at the database boundary.
ALTER TABLE "opportunity"
  ADD CONSTRAINT "opportunity_period_months_positive" CHECK ("periodMonths" > 0);
ALTER TABLE "activity"
  ADD CONSTRAINT "activity_budget_nonnegative" CHECK ("budgetAmount" IS NULL OR "budgetAmount" >= 0),
  ADD CONSTRAINT "activity_dates_ordered" CHECK ("startDate" IS NULL OR "dueDate" IS NULL OR "startDate" <= "dueDate");
ALTER TABLE "donor_grant"
  ADD CONSTRAINT "donor_grant_reporting_day_valid" CHECK ("reportingDay" IS NULL OR "reportingDay" BETWEEN 1 AND 31);
ALTER TABLE "project"
  ADD CONSTRAINT "project_reporting_day_valid" CHECK ("reportingDay" IS NULL OR "reportingDay" BETWEEN 1 AND 31);
ALTER TABLE "interaction"
  ADD CONSTRAINT "interaction_has_context" CHECK ("projectId" IS NOT NULL OR "opportunityId" IS NOT NULL);
ALTER TABLE "proposal_version"
  ADD CONSTRAINT "proposal_version_budget_positive" CHECK ("budget" > 0);
