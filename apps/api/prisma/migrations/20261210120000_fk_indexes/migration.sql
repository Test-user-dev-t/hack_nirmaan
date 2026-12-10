-- Foreign-key columns that the application filters on but Postgres never indexed.
-- Postgres indexes the referenced side of a foreign key, never the referencing column, so every
-- one of these drove a sequential scan on lists scoped to a site, a grant, a funder or a checker.
-- Only columns that appear in a WHERE clause somewhere in the API are indexed here; audit-trail
-- columns such as "recordedById" are left alone so writes stay cheap.
-- CONCURRENTLY is deliberately not used: Prisma runs each migration in a transaction.

CREATE INDEX IF NOT EXISTS "project_programTemplateId_idx" ON "project" ("programTemplateId");
CREATE INDEX IF NOT EXISTS "project_member_siteId_idx" ON "project_member" ("siteId");
CREATE INDEX IF NOT EXISTS "activity_siteId_idx" ON "activity" ("siteId");
CREATE INDEX IF NOT EXISTS "kpi_milestoneId_idx" ON "kpi" ("milestoneId");
CREATE INDEX IF NOT EXISTS "commitment_acknowledgement_userId_idx" ON "commitment_acknowledgement" ("userId");
CREATE INDEX IF NOT EXISTS "submission_kpi_value_siteId_idx" ON "submission_kpi_value" ("siteId");
CREATE INDEX IF NOT EXISTS "comment_submissionId_idx" ON "comment" ("submissionId");
CREATE INDEX IF NOT EXISTS "comment_activityId_idx" ON "comment" ("activityId");
CREATE INDEX IF NOT EXISTS "comment_milestoneId_idx" ON "comment" ("milestoneId");
CREATE INDEX IF NOT EXISTS "comment_siteId_idx" ON "comment" ("siteId");
CREATE INDEX IF NOT EXISTS "fund_receipt_grantId_idx" ON "fund_receipt" ("grantId");
CREATE INDEX IF NOT EXISTS "expense_entry_milestoneId_idx" ON "expense_entry" ("milestoneId");
CREATE INDEX IF NOT EXISTS "expense_entry_siteId_idx" ON "expense_entry" ("siteId");
CREATE INDEX IF NOT EXISTS "submission_check_checkerId_idx" ON "submission_check" ("checkerId");
CREATE INDEX IF NOT EXISTS "expense_check_checkerId_idx" ON "expense_check" ("checkerId");
CREATE INDEX IF NOT EXISTS "report_acknowledgement_partnerId_idx" ON "report_acknowledgement" ("partnerId");
CREATE INDEX IF NOT EXISTS "report_acknowledgement_userId_idx" ON "report_acknowledgement" ("userId");
CREATE INDEX IF NOT EXISTS "report_message_partnerId_idx" ON "report_message" ("partnerId");
CREATE INDEX IF NOT EXISTS "report_message_authorId_idx" ON "report_message" ("authorId");
-- notification_preference."userId" is deliberately absent: it is the primary key, so Postgres
-- already maintains a unique index on it.
