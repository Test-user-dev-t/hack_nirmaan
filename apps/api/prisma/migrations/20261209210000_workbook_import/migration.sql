ALTER TABLE "project"
  ADD COLUMN "vertical" TEXT,
  ADD COLUMN "mouDuration" TEXT,
  ADD COLUMN "workbookKey" TEXT,
  ADD COLUMN "workbookDetails" JSONB;

ALTER TABLE "activity"
  ADD COLUMN "workbookKey" TEXT,
  ADD COLUMN "workbookDetails" JSONB;

CREATE UNIQUE INDEX "project_workbookKey_key" ON "project"("workbookKey");
CREATE UNIQUE INDEX "activity_workbookKey_key" ON "activity"("workbookKey");
