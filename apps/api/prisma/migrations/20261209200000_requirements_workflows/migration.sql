BEGIN;
-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('REQUIREMENT', 'FEASIBILITY', 'NEGOTIATION', 'PROPOSAL_SENT', 'APPROVED', 'DECLINED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "InteractionType" AS ENUM ('CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'NOTE');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "EscalationRecordType" AS ENUM ('ACTIVITY', 'CHANGE_REQUEST', 'INTERACTION', 'MILESTONE', 'REPORT', 'SUBMISSION', 'TASK');

-- CreateEnum
CREATE TYPE "ChangeRequestStatus" AS ENUM ('PENDING', 'FORWARDED_TO_DONOR', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'FINALISED', 'SENT');

-- CreateEnum
CREATE TYPE "DonorDecisionSubjectType" AS ENUM ('PROPOSAL', 'CHANGE_REQUEST');

-- AlterEnum
ALTER TYPE "ReportingFrequency" ADD VALUE 'YEARLY';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "teamId" TEXT;

-- AlterTable
ALTER TABLE "activity" ADD COLUMN     "budgetAmount" DECIMAL(14,2),
ADD COLUMN     "startDate" DATE;

-- AlterTable
ALTER TABLE "expense_entry" ADD COLUMN     "activityId" TEXT;

-- AlterTable
ALTER TABLE "report_snapshot" ADD COLUMN     "draftedById" TEXT,
ADD COLUMN     "sentToDonorAt" TIMESTAMP(3),
ADD COLUMN     "status" "ReportStatus" NOT NULL DEFAULT 'FINALISED';

-- AlterTable
ALTER TABLE "change_request" ADD COLUMN     "activityId" TEXT,
ADD COLUMN     "attachmentBlobKey" TEXT,
ADD COLUMN     "forwardedAt" TIMESTAMP(3),
ADD COLUMN     "forwardedById" TEXT,
ADD COLUMN     "status" "ChangeRequestStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "opportunity" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "programTemplateId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "targetSummary" TEXT NOT NULL,
    "targetValue" DECIMAL(18,4) NOT NULL,
    "unit" TEXT NOT NULL,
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
    "requestedFromId" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_version" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "needAssessment" TEXT NOT NULL,
    "objectives" TEXT NOT NULL,
    "targetValue" DECIMAL(18,4) NOT NULL,
    "unit" TEXT NOT NULL,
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
    "subjectType" "DonorDecisionSubjectType" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "decision" "RequestDecision" NOT NULL,
    "decidedOn" DATE NOT NULL,
    "decidedByName" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "evidenceBlobKey" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donor_decision_pkey" PRIMARY KEY ("id")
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
    "interactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),

    CONSTRAINT "interaction_ack_pkey" PRIMARY KEY ("interactionId","userId")
);

-- CreateTable
CREATE TABLE "escalation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "againstRole" TEXT NOT NULL,
    "linkedRecordType" "EscalationRecordType",
    "linkedRecordId" TEXT,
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

-- CreateTable
CREATE TABLE "report_cadence" (
    "id" TEXT NOT NULL,
    "grantId" TEXT,
    "projectId" TEXT,
    "frequency" "ReportingFrequency" NOT NULL,
    "dayOfPeriod" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_cadence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "opportunity_convertedProjectId_key" ON "opportunity"("convertedProjectId");

-- CreateIndex
CREATE INDEX "opportunity_ownerId_status_idx" ON "opportunity"("ownerId", "status");

-- CreateIndex
CREATE INDEX "opportunity_partnerId_status_idx" ON "opportunity"("partnerId", "status");

-- CreateIndex
CREATE INDEX "feasibility_round_requestedFromId_respondedAt_idx" ON "feasibility_round"("requestedFromId", "respondedAt");

-- CreateIndex
CREATE UNIQUE INDEX "feasibility_round_opportunityId_round_key" ON "feasibility_round"("opportunityId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_opportunityId_key" ON "proposal"("opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_version_proposalId_versionNo_key" ON "proposal_version"("proposalId", "versionNo");

-- CreateIndex
CREATE INDEX "donor_decision_subjectType_subjectId_createdAt_idx" ON "donor_decision"("subjectType", "subjectId", "createdAt");

-- CreateIndex
CREATE INDEX "interaction_projectId_occurredAt_idx" ON "interaction"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_opportunityId_occurredAt_idx" ON "interaction"("opportunityId", "occurredAt");

-- CreateIndex
CREATE INDEX "interaction_ack_userId_acknowledgedAt_requiredAt_idx" ON "interaction_ack"("userId", "acknowledgedAt", "requiredAt");

-- CreateIndex
CREATE INDEX "escalation_status_createdAt_idx" ON "escalation"("status", "createdAt");

-- CreateIndex
CREATE INDEX "escalation_projectId_createdAt_idx" ON "escalation"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "team_role_name_key" ON "team"("role", "name");

-- CreateIndex
CREATE UNIQUE INDEX "report_cadence_grantId_key" ON "report_cadence"("grantId");

-- CreateIndex
CREATE UNIQUE INDEX "report_cadence_projectId_key" ON "report_cadence"("projectId");

-- CreateIndex
CREATE INDEX "user_teamId_idx" ON "user"("teamId");

-- CreateIndex
CREATE INDEX "expense_entry_activityId_idx" ON "expense_entry"("activityId");

-- CreateIndex
CREATE INDEX "change_request_activityId_idx" ON "change_request"("activityId");

-- CreateIndex
CREATE INDEX "change_request_projectId_status_createdAt_idx" ON "change_request"("projectId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_entry" ADD CONSTRAINT "expense_entry_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_snapshot" ADD CONSTRAINT "report_snapshot_draftedById_fkey" FOREIGN KEY ("draftedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_forwardedById_fkey" FOREIGN KEY ("forwardedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_requestedFromId_fkey" FOREIGN KEY ("requestedFromId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "proposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donor_decision" ADD CONSTRAINT "donor_decision_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "report_cadence" ADD CONSTRAINT "report_cadence_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "donor_grant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_cadence" ADD CONSTRAINT "report_cadence_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- New history records can be completed once. Their original content and completion metadata
-- are immutable after that first write.
CREATE FUNCTION complete_record_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF to_jsonb(OLD) ->> TG_ARGV[0] IS NULL
       AND to_jsonb(NEW) ->> TG_ARGV[0] IS NOT NULL
       AND (to_jsonb(OLD) - TG_ARGV) = (to_jsonb(NEW) - TG_ARGV) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION '% history is immutable', TG_TABLE_NAME USING ERRCODE = 'check_violation';
END;
$$;

ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_valid_requirement"
  CHECK ("targetValue" >= 0 AND "periodMonths" > 0
    AND (("status" = 'CONVERTED') = ("convertedProjectId" IS NOT NULL)));
ALTER TABLE "feasibility_round" ADD CONSTRAINT "feasibility_round_valid_response"
  CHECK ("round" > 0 AND (
    num_nonnulls("respondedAt", "respondedById", "feasibleTarget", "resourcesNeeded",
      "budgetEstimate", "timelineMonths", "response") = 0 OR (
      num_nonnulls("respondedAt", "respondedById", "feasibleTarget", "resourcesNeeded",
        "budgetEstimate", "timelineMonths", "response") = 7
      AND "feasibleTarget" >= 0 AND "budgetEstimate" >= 0 AND "timelineMonths" > 0
      AND "respondedById" = "requestedFromId"
    )
  ));
CREATE TRIGGER "feasibility_round_complete_once" BEFORE UPDATE OR DELETE ON "feasibility_round"
  FOR EACH ROW EXECUTE FUNCTION complete_record_once(
    'respondedAt', 'respondedById', 'feasibleTarget', 'resourcesNeeded', 'budgetEstimate', 'timelineMonths', 'response'
  );

ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_valid_content"
  CHECK ("versionNo" > 0 AND "budget" >= 0 AND "targetValue" >= 0
    AND (("sentToDonorAt" IS NULL) = ("sentById" IS NULL)));
CREATE TRIGGER "proposal_version_send_once" BEFORE UPDATE OR DELETE ON "proposal_version"
  FOR EACH ROW EXECUTE FUNCTION complete_record_once('sentToDonorAt', 'sentById');

CREATE FUNCTION check_donor_decision_subject() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."subjectType" = 'PROPOSAL' AND NOT EXISTS (
        SELECT 1 FROM "proposal_version" WHERE "id" = NEW."subjectId"
      )) OR (NEW."subjectType" = 'CHANGE_REQUEST' AND NOT EXISTS (
        SELECT 1 FROM "change_request" WHERE "id" = NEW."subjectId"
      )) THEN
    RAISE EXCEPTION 'Donor decision subject does not exist' USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "donor_decision_check_subject" BEFORE INSERT ON "donor_decision"
  FOR EACH ROW EXECUTE FUNCTION check_donor_decision_subject();
CREATE TRIGGER "donor_decision_append_only" BEFORE UPDATE OR DELETE ON "donor_decision"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

ALTER TABLE "interaction" ADD CONSTRAINT "interaction_valid_parent"
  CHECK (num_nonnulls("projectId", "opportunityId") = 1
    AND ("projectId" IS NOT NULL OR ("activityId" IS NULL AND "changeRequestId" IS NULL)));
CREATE TRIGGER "interaction_append_only" BEFORE UPDATE OR DELETE ON "interaction"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
ALTER TABLE "interaction_ack" ADD CONSTRAINT "interaction_ack_after_required"
  CHECK ("acknowledgedAt" >= "requiredAt");
CREATE TRIGGER "interaction_ack_complete_once" BEFORE UPDATE OR DELETE ON "interaction_ack"
  FOR EACH ROW EXECUTE FUNCTION complete_record_once('acknowledgedAt');

ALTER TABLE "escalation" ADD CONSTRAINT "escalation_valid_record"
  CHECK ("againstRole" IN ('partnership', 'ops')
    AND (("linkedRecordType" IS NULL) = ("linkedRecordId" IS NULL))
    AND ("status" = 'OPEN' AND num_nonnulls("resolvedById", "resolution", "resolvedAt") = 0
      OR "status" = 'RESOLVED' AND num_nonnulls("resolvedById", "resolution", "resolvedAt") = 3));
CREATE TRIGGER "escalation_resolve_once" BEFORE UPDATE OR DELETE ON "escalation"
  FOR EACH ROW EXECUTE FUNCTION complete_record_once('resolvedAt', 'status', 'resolvedById', 'resolution');

ALTER TABLE "team" ADD CONSTRAINT "team_staff_role" CHECK ("role" IN ('admin', 'partnership', 'ops'));
ALTER TABLE "report_cadence" ADD CONSTRAINT "report_cadence_valid_scope"
  CHECK (num_nonnulls("grantId", "projectId") = 1 AND "dayOfPeriod" BETWEEN 1 AND 31);

ALTER TABLE "activity" ADD CONSTRAINT "activity_valid_plan"
  CHECK (("startDate" IS NULL OR "dueDate" IS NULL OR "startDate" <= "dueDate")
    AND ("budgetAmount" IS NULL OR "budgetAmount" >= 0));

-- Legacy decisions are the source for the initial projection. The replacement guard below
-- keeps the original request immutable and allows the new workflow fields to advance.
ALTER TABLE "change_request" DISABLE TRIGGER "change_request_append_only";
UPDATE "change_request" AS request
SET "status" = decision."decision"::text::"ChangeRequestStatus"
FROM "change_request_decision" AS decision
WHERE request."id" = decision."requestId";

CREATE FUNCTION guard_change_request_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - ARRAY['status', 'forwardedAt', 'forwardedById'])
        = (to_jsonb(OLD) - ARRAY['status', 'forwardedAt', 'forwardedById'])
      AND (OLD."status" = 'PENDING' AND NEW."status" IN ('FORWARDED_TO_DONOR', 'APPROVED', 'REJECTED', 'WITHDRAWN')
        OR OLD."status" = 'FORWARDED_TO_DONOR' AND NEW."status" IN ('APPROVED', 'REJECTED', 'WITHDRAWN'))
      AND (OLD."status" = 'PENDING' AND NEW."status" = 'FORWARDED_TO_DONOR'
        OR ROW(NEW."forwardedAt", NEW."forwardedById") IS NOT DISTINCT FROM ROW(OLD."forwardedAt", OLD."forwardedById"))
    THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Change request history is immutable' USING ERRCODE = 'check_violation';
END;
$$;
CREATE OR REPLACE TRIGGER "change_request_append_only" BEFORE UPDATE OR DELETE ON "change_request"
  FOR EACH ROW EXECUTE FUNCTION guard_change_request_history();
ALTER TABLE "change_request" ENABLE TRIGGER "change_request_append_only";
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_valid_forwarding"
  CHECK (("forwardedAt" IS NULL) = ("forwardedById" IS NULL)
    AND ("status" <> 'FORWARDED_TO_DONOR' OR "forwardedAt" IS NOT NULL)
    AND ("status" <> 'PENDING' OR "forwardedAt" IS NULL));

-- The old API can still save its legacy decisions during a rolling upgrade.
CREATE FUNCTION project_legacy_change_request_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "change_request"
  SET "status" = NEW."decision"::text::"ChangeRequestStatus"
  WHERE "id" = NEW."requestId" AND "status" = 'PENDING';
  RETURN NEW;
END;
$$;
CREATE TRIGGER "change_request_legacy_decision_status" AFTER INSERT ON "change_request_decision"
  FOR EACH ROW EXECUTE FUNCTION project_legacy_change_request_decision();

COMMIT;
