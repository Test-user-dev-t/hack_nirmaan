-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('REQUIREMENT', 'FEASIBILITY', 'NEGOTIATION', 'PROPOSAL_SENT', 'APPROVED', 'DECLINED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "InteractionType" AS ENUM ('CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'NOTE');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ChangeRequestType" AS ENUM ('BUDGET_OVERRUN', 'TIMELINE_DELAY', 'SCOPE_CHANGE', 'OTHER');

-- CreateEnum
CREATE TYPE "ChangeRequestStatus" AS ENUM ('PENDING', 'FORWARDED_TO_DONOR', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'FINALISED', 'SENT');

-- CreateEnum
CREATE TYPE "DonorDecisionSubject" AS ENUM ('PROPOSAL', 'CHANGE_REQUEST');

-- CreateEnum
CREATE TYPE "DonorDecisionOutcome" AS ENUM ('APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "ReportingFrequency" ADD VALUE 'YEARLY';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "teamId" TEXT;

-- AlterTable
ALTER TABLE "donor_grant" ADD COLUMN     "dayOfPeriod" INTEGER,
ADD COLUMN     "frequency" "ReportingFrequency";

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "dayOfPeriod" INTEGER,
ADD COLUMN     "frequency" "ReportingFrequency";

-- AlterTable
ALTER TABLE "activity" ADD COLUMN     "budgetAmount" DECIMAL(14,2),
ADD COLUMN     "startDate" DATE;

-- AlterTable
ALTER TABLE "expense_entry" ADD COLUMN     "activityId" TEXT;

-- AlterTable
ALTER TABLE "report_snapshot" ADD COLUMN     "draftedById" TEXT,
ADD COLUMN     "sentToDonorAt" TIMESTAMP(3),
ADD COLUMN     "status" "ReportStatus" NOT NULL DEFAULT 'FINALISED';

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
    "convertedProjectId" TEXT,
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
    "assignedToId" TEXT NOT NULL,
    "askNote" TEXT NOT NULL,
    "respondedById" TEXT,
    "feasibleTarget" DECIMAL(18,4),
    "resourcesNeeded" TEXT,
    "budgetEstimate" DECIMAL(14,2),
    "timelineMonths" INTEGER,
    "response" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feasibility_round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_version" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "needAssessment" TEXT NOT NULL,
    "objectives" JSONB NOT NULL,
    "milestones" JSONB NOT NULL,
    "lineItems" JSONB NOT NULL,
    "budget" DECIMAL(14,2) NOT NULL,
    "cashflow" JSONB NOT NULL,
    "timeline" JSONB NOT NULL,
    "cadence" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentToDonorAt" TIMESTAMP(3),
    "sentById" TEXT,

    CONSTRAINT "proposal_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_decision" (
    "id" TEXT NOT NULL,
    "subjectType" "DonorDecisionSubject" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "outcome" "DonorDecisionOutcome" NOT NULL,
    "decidedOn" DATE NOT NULL,
    "donorApproverName" TEXT NOT NULL,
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
    "milestoneId" TEXT,
    "type" "ChangeRequestType" NOT NULL,
    "reason" TEXT NOT NULL,
    "amount" DECIMAL(14,2),
    "newDate" DATE,
    "status" "ChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "raisedById" TEXT NOT NULL,
    "forwardedAt" TIMESTAMP(3),
    "forwardedById" TEXT,
    "attachmentBlobKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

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
    "participants" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "summary" TEXT NOT NULL,
    "attachments" TEXT[] DEFAULT ARRAY[]::TEXT[],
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
    "projectId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "againstRole" TEXT NOT NULL,
    "linkedType" TEXT,
    "linkedId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "EscalationStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "opportunity_convertedProjectId_key" ON "opportunity"("convertedProjectId");

-- CreateIndex
CREATE INDEX "opportunity_ownerId_status_idx" ON "opportunity"("ownerId", "status");

-- CreateIndex
CREATE INDEX "opportunity_partnerId_idx" ON "opportunity"("partnerId");

-- CreateIndex
CREATE INDEX "feasibility_round_assignedToId_respondedAt_idx" ON "feasibility_round"("assignedToId", "respondedAt");

-- CreateIndex
CREATE UNIQUE INDEX "feasibility_round_opportunityId_round_key" ON "feasibility_round"("opportunityId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_opportunityId_key" ON "proposal"("opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_version_proposalId_versionNo_key" ON "proposal_version"("proposalId", "versionNo");

-- CreateIndex
CREATE UNIQUE INDEX "donor_decision_subjectType_subjectId_key" ON "donor_decision"("subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "change_request_projectId_createdAt_idx" ON "change_request"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "change_request_activityId_idx" ON "change_request"("activityId");

-- CreateIndex
CREATE INDEX "change_request_milestoneId_idx" ON "change_request"("milestoneId");

-- CreateIndex
CREATE INDEX "interaction_projectId_occurredAt_idx" ON "interaction"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_opportunityId_occurredAt_idx" ON "interaction"("opportunityId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_activityId_idx" ON "interaction"("activityId");

-- CreateIndex
CREATE INDEX "interaction_changeRequestId_idx" ON "interaction"("changeRequestId");

-- CreateIndex
CREATE INDEX "interaction_ack_userId_acknowledgedAt_requiredAt_idx" ON "interaction_ack"("userId", "acknowledgedAt", "requiredAt");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_ack_interactionId_userId_key" ON "interaction_ack"("interactionId", "userId");

-- CreateIndex
CREATE INDEX "escalation_projectId_createdAt_idx" ON "escalation"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "escalation_status_createdAt_idx" ON "escalation"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "team_role_name_key" ON "team"("role", "name");

-- CreateIndex
CREATE INDEX "user_teamId_idx" ON "user"("teamId");

-- CreateIndex
CREATE INDEX "expense_entry_activityId_idx" ON "expense_entry"("activityId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_snapshot" ADD CONSTRAINT "report_snapshot_draftedById_fkey" FOREIGN KEY ("draftedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_programTemplateId_fkey" FOREIGN KEY ("programTemplateId") REFERENCES "program_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_convertedProjectId_fkey" FOREIGN KEY ("convertedProjectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_askedById_fkey" FOREIGN KEY ("askedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "proposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donor_decision" ADD CONSTRAINT "donor_decision_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_forwardedById_fkey" FOREIGN KEY ("forwardedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_changeRequestId_fkey" FOREIGN KEY ("changeRequestId") REFERENCES "change_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_interactionId_fkey" FOREIGN KEY ("interactionId") REFERENCES "interaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The two cadence columns are either set together or both absent. No schedule is inferred for old rows.
ALTER TABLE "donor_grant" ADD CONSTRAINT "donor_grant_cadence_valid" CHECK (
    ("frequency" IS NULL AND "dayOfPeriod" IS NULL)
    OR ("frequency" IS NOT NULL AND "dayOfPeriod" IS NOT NULL AND "dayOfPeriod" BETWEEN 1 AND
        CASE "frequency"::text WHEN 'MONTHLY' THEN 31 WHEN 'QUARTERLY' THEN 92 WHEN 'YEARLY' THEN 366 END)
);
ALTER TABLE "project" ADD CONSTRAINT "project_cadence_valid" CHECK (
    ("frequency" IS NULL AND "dayOfPeriod" IS NULL)
    OR ("frequency" IS NOT NULL AND "dayOfPeriod" IS NOT NULL AND "dayOfPeriod" BETWEEN 1 AND
        CASE "frequency"::text WHEN 'MONTHLY' THEN 31 WHEN 'QUARTERLY' THEN 92 WHEN 'YEARLY' THEN 366 END)
);
ALTER TABLE "activity" ADD CONSTRAINT "activity_plan_valid" CHECK (
    ("startDate" <= "dueDate" OR "startDate" IS NULL OR "dueDate" IS NULL)
    AND ("budgetAmount" IS NULL OR "budgetAmount" >= 0)
);
ALTER TABLE "report_snapshot" ADD CONSTRAINT "report_snapshot_workflow_valid" CHECK (
    (("status" = 'SENT') = ("sentToDonorAt" IS NOT NULL))
    AND ("status" NOT IN ('DRAFT', 'SUBMITTED') OR "draftedById" IS NOT NULL)
);
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_plan_valid" CHECK (
    "periodMonths" > 0 AND ("targetValue" IS NULL OR "targetValue" >= 0)
    AND (("status" = 'CONVERTED') = ("convertedProjectId" IS NOT NULL))
);
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_response_valid" CHECK (
    "round" > 0 AND ("timelineMonths" IS NULL OR "timelineMonths" > 0)
    AND ("budgetEstimate" IS NULL OR "budgetEstimate" >= 0)
    AND ("feasibleTarget" IS NULL OR "feasibleTarget" >= 0)
    AND (
        ("respondedAt" IS NULL AND num_nonnulls(
            "respondedById", "feasibleTarget", "resourcesNeeded", "budgetEstimate", "timelineMonths", "response"
        ) = 0)
        OR ("respondedAt" IS NOT NULL AND "respondedById" IS NOT NULL
            AND "respondedById" = "assignedToId" AND "response" IS NOT NULL)
    )
);
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_valid" CHECK (
    "versionNo" > 0 AND "budget" >= 0 AND (("sentToDonorAt" IS NULL) = ("sentById" IS NULL))
);
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_content_valid" CHECK (
    ("amount" IS NULL OR "amount" > 0)
    AND ("type" <> 'BUDGET_OVERRUN' OR "amount" IS NOT NULL)
    AND ("type" <> 'TIMELINE_DELAY' OR "newDate" IS NOT NULL)
    AND (("forwardedAt" IS NULL) = ("forwardedById" IS NULL))
    AND CASE "status"
        WHEN 'PENDING' THEN "forwardedAt" IS NULL
        WHEN 'WITHDRAWN' THEN true
        ELSE "forwardedAt" IS NOT NULL
    END
);
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_context_valid" CHECK (
    ("projectId" IS NOT NULL OR "opportunityId" IS NOT NULL)
    AND ("projectId" IS NOT NULL OR ("activityId" IS NULL AND "changeRequestId" IS NULL))
);
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_time_valid" CHECK (
    "acknowledgedAt" IS NULL OR "acknowledgedAt" >= "requiredAt"
);
ALTER TABLE "team" ADD CONSTRAINT "team_role_valid" CHECK ("role" IN ('partnership', 'ops'));
ALTER TABLE "escalation" ADD CONSTRAINT "escalation_fields_valid" CHECK (
    "againstRole" IN ('partnership', 'ops')
    AND (("linkedType" IS NULL) = ("linkedId" IS NULL))
    AND CASE "status"
        WHEN 'OPEN' THEN num_nonnulls("resolvedById", "resolution", "resolvedAt") = 0
        WHEN 'RESOLVED' THEN num_nonnulls("resolvedById", "resolution", "resolvedAt") = 3
    END
);

CREATE TRIGGER "interaction_append_only" BEFORE UPDATE OR DELETE ON "interaction"
    FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "donor_decision_append_only" BEFORE UPDATE OR DELETE ON "donor_decision"
    FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "proposal_append_only" BEFORE UPDATE OR DELETE ON "proposal"
    FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Each record can fill its named metadata once. The first argument is its completion timestamp.
CREATE FUNCTION complete_workflow_record_once() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'table % preserves workflow history', TG_TABLE_NAME;
    END IF;
    IF (to_jsonb(OLD) ->> TG_ARGV[0]) IS NOT NULL
        OR (to_jsonb(NEW) ->> TG_ARGV[0]) IS NULL
        OR (to_jsonb(OLD) - TG_ARGV) IS DISTINCT FROM (to_jsonb(NEW) - TG_ARGV) THEN
        RAISE EXCEPTION 'table % allows completion metadata once', TG_TABLE_NAME;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "feasibility_round_answer_once" BEFORE UPDATE OR DELETE ON "feasibility_round"
    FOR EACH ROW EXECUTE FUNCTION complete_workflow_record_once(
        'respondedAt', 'respondedById', 'feasibleTarget', 'resourcesNeeded', 'budgetEstimate',
        'timelineMonths', 'response'
    );
CREATE TRIGGER "proposal_version_send_once" BEFORE UPDATE OR DELETE ON "proposal_version"
    FOR EACH ROW EXECUTE FUNCTION complete_workflow_record_once('sentToDonorAt', 'sentById');
CREATE TRIGGER "interaction_ack_once" BEFORE UPDATE OR DELETE ON "interaction_ack"
    FOR EACH ROW EXECUTE FUNCTION complete_workflow_record_once('acknowledgedAt');
CREATE TRIGGER "escalation_resolve_once" BEFORE UPDATE OR DELETE ON "escalation"
    FOR EACH ROW EXECUTE FUNCTION complete_workflow_record_once('resolvedAt', 'status', 'resolvedById', 'resolution');

-- Both subject tables preserve their IDs and rows. A decision attaches to a sent version or a forwarded request.
CREATE FUNCTION check_donor_decision_subject() RETURNS trigger AS $$
BEGIN
    IF NEW."subjectType" = 'PROPOSAL' AND NOT EXISTS (
        SELECT 1 FROM "proposal_version" WHERE "id" = NEW."subjectId" AND "sentToDonorAt" IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'donor decision requires a sent proposal version';
    END IF;
    IF NEW."subjectType" = 'CHANGE_REQUEST' AND NOT EXISTS (
        SELECT 1 FROM "change_request" WHERE "id" = NEW."subjectId" AND "status" = 'FORWARDED_TO_DONOR'
    ) THEN
        RAISE EXCEPTION 'donor decision requires a forwarded change request';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "donor_decision_subject_valid" BEFORE INSERT ON "donor_decision"
    FOR EACH ROW EXECUTE FUNCTION check_donor_decision_subject();

CREATE FUNCTION protect_change_request_history() RETURNS trigger AS $$
DECLARE
    workflow_fields text[] := ARRAY['status', 'forwardedAt', 'forwardedById'];
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'change requests preserve workflow history';
    END IF;
    IF (to_jsonb(OLD) - workflow_fields) IS DISTINCT FROM (to_jsonb(NEW) - workflow_fields) THEN
        RAISE EXCEPTION 'change request content is immutable';
    END IF;
    IF (OLD."forwardedAt", OLD."forwardedById") IS DISTINCT FROM (NEW."forwardedAt", NEW."forwardedById")
        AND NOT (OLD."status" = 'PENDING' AND NEW."status" = 'FORWARDED_TO_DONOR') THEN
        RAISE EXCEPTION 'change request forwarding metadata can only be set when forwarding';
    END IF;
    IF NOT (
        (OLD."status" = 'PENDING' AND NEW."status" IN ('FORWARDED_TO_DONOR', 'WITHDRAWN'))
        OR (OLD."status" = 'FORWARDED_TO_DONOR' AND NEW."status" IN ('APPROVED', 'REJECTED', 'WITHDRAWN'))
    ) THEN
        RAISE EXCEPTION 'invalid change request transition from % to %', OLD."status", NEW."status";
    END IF;
    IF NEW."status" IN ('APPROVED', 'REJECTED') AND NOT EXISTS (
        SELECT 1 FROM "donor_decision"
        WHERE "subjectType" = 'CHANGE_REQUEST' AND "subjectId" = NEW."id"
            AND "outcome"::text = NEW."status"::text
    ) THEN
        RAISE EXCEPTION 'change request status requires a matching donor decision';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "change_request_preserve_history" BEFORE UPDATE OR DELETE ON "change_request"
    FOR EACH ROW EXECUTE FUNCTION protect_change_request_history();
