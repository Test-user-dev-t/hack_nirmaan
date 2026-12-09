-- AlterTable: user account suspension (soft deactivation preserves FK and audit history)
ALTER TABLE "user"
  ADD COLUMN "disabledAt" TIMESTAMP(3),
  ADD COLUMN "disabledReason" TEXT,
  ADD COLUMN "disabledById" TEXT;

-- AlterTable: audit_log request provenance
ALTER TABLE "audit_log"
  ADD COLUMN "ipAddress" TEXT,
  ADD COLUMN "userAgent" TEXT;

-- CreateIndex
CREATE INDEX "audit_log_actorId_createdAt_idx" ON "audit_log"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "user"
  ADD CONSTRAINT "user_disabledById_fkey"
  FOREIGN KEY ("disabledById") REFERENCES "user"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Enforce append-only immutability on audit_log at the database level
CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Enforce maker-checker separation of duties on review at the database level
CREATE OR REPLACE FUNCTION forbid_self_review() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM submission
    WHERE id = NEW."submissionId" AND "submittedById" = NEW."reviewerId"
  ) THEN
    RAISE EXCEPTION 'maker-checker violation: submitter % cannot review their own submission %',
      NEW."reviewerId", NEW."submissionId";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER review_maker_checker
  BEFORE INSERT ON review
  FOR EACH ROW EXECUTE FUNCTION forbid_self_review();
