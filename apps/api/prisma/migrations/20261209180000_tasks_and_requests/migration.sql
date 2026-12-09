-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE');

-- CreateEnum
CREATE TYPE "ChangeRequestKind" AS ENUM ('EXTRA_FUNDS', 'TIMELINE_EXTENSION', 'RESOURCE', 'OTHER');

-- CreateEnum
CREATE TYPE "RequestDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "task" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assigneeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "priority" "TaskPriority" NOT NULL,
    "milestoneId" TEXT,
    "activityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_event" (
    "id" BIGSERIAL NOT NULL,
    "taskId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "status" "TaskStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "change_request" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "ChangeRequestKind" NOT NULL,
    "amount" DECIMAL(14,2),
    "neededBy" DATE,
    "reason" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "change_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "change_request_decision" (
    "requestId" TEXT NOT NULL,
    "byId" TEXT NOT NULL,
    "decision" "RequestDecision" NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "change_request_decision_pkey" PRIMARY KEY ("requestId")
);

-- CreateTable
CREATE TABLE "account_request" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "reason" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_request_decision" (
    "requestId" TEXT NOT NULL,
    "byId" TEXT NOT NULL,
    "decision" "RequestDecision" NOT NULL,
    "note" TEXT NOT NULL,
    "createdUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_request_decision_pkey" PRIMARY KEY ("requestId")
);

-- CreateIndex
CREATE INDEX "task_assigneeId_dueDate_idx" ON "task"("assigneeId", "dueDate");

-- CreateIndex
CREATE INDEX "task_createdById_dueDate_idx" ON "task"("createdById", "dueDate");

-- CreateIndex
CREATE INDEX "task_projectId_dueDate_idx" ON "task"("projectId", "dueDate");

-- CreateIndex
CREATE INDEX "task_event_taskId_id_idx" ON "task_event"("taskId", "id");

-- CreateIndex
CREATE INDEX "change_request_projectId_createdAt_idx" ON "change_request"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "account_request_requestedById_createdAt_idx" ON "account_request"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "account_request_projectId_createdAt_idx" ON "account_request"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "account_request_decision_createdUserId_key" ON "account_request_decision"("createdUserId");

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_event" ADD CONSTRAINT "task_event_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_event" ADD CONSTRAINT "task_event_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request" ADD CONSTRAINT "change_request_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request_decision" ADD CONSTRAINT "change_request_decision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "change_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_request_decision" ADD CONSTRAINT "change_request_decision_byId_fkey" FOREIGN KEY ("byId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request" ADD CONSTRAINT "account_request_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request" ADD CONSTRAINT "account_request_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request" ADD CONSTRAINT "account_request_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request_decision" ADD CONSTRAINT "account_request_decision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "account_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request_decision" ADD CONSTRAINT "account_request_decision_byId_fkey" FOREIGN KEY ("byId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_request_decision" ADD CONSTRAINT "account_request_decision_createdUserId_fkey" FOREIGN KEY ("createdUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Workflow history and the records it describes are immutable.
CREATE TRIGGER "task_append_only"
  BEFORE UPDATE OR DELETE ON "task"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "task_event_append_only"
  BEFORE UPDATE OR DELETE ON "task_event"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "change_request_append_only"
  BEFORE UPDATE OR DELETE ON "change_request"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "change_request_decision_append_only"
  BEFORE UPDATE OR DELETE ON "change_request_decision"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "account_request_append_only"
  BEFORE UPDATE OR DELETE ON "account_request"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "account_request_decision_append_only"
  BEFORE UPDATE OR DELETE ON "account_request_decision"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

ALTER TABLE "account_request_decision" ADD CONSTRAINT "account_request_decision_user_check"
  CHECK (("decision" = 'APPROVED') = ("createdUserId" IS NOT NULL));

CREATE FUNCTION enforce_request_maker_checker() RETURNS trigger AS $$
BEGIN
  IF TG_TABLE_NAME = 'change_request_decision' THEN
    IF EXISTS (
      SELECT 1 FROM "change_request" WHERE "id" = NEW."requestId" AND "raisedById" = NEW."byId"
    ) THEN
      RAISE EXCEPTION 'The person who raised a change request cannot decide it' USING ERRCODE = '23514';
    END IF;
  ELSIF EXISTS (
    SELECT 1 FROM "account_request" WHERE "id" = NEW."requestId" AND "requestedById" = NEW."byId"
  ) THEN
    RAISE EXCEPTION 'The person who requested an account cannot decide it' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "change_request_maker_checker"
  BEFORE INSERT ON "change_request_decision"
  FOR EACH ROW EXECUTE FUNCTION enforce_request_maker_checker();

CREATE TRIGGER "account_request_maker_checker"
  BEFORE INSERT ON "account_request_decision"
  FOR EACH ROW EXECUTE FUNCTION enforce_request_maker_checker();
