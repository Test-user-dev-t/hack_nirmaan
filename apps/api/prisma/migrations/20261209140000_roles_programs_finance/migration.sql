-- CreateEnum
CREATE TYPE "PartnerKind" AS ENUM ('CORPORATE', 'INTERMEDIARY', 'INDIVIDUAL_POOL', 'GOVERNMENT', 'FOUNDATION', 'OTHER');

-- CreateEnum
CREATE TYPE "FundOrigin" AS ENUM ('DOMESTIC', 'FCRA');

-- CreateEnum
CREATE TYPE "CheckDecision" AS ENUM ('PASSED', 'CHANGES_REQUESTED');

-- CreateEnum
CREATE TYPE "ExpenseCheckDecision" AS ENUM ('VERIFIED', 'QUERIED');

-- AlterTable
ALTER TABLE "partner" ADD COLUMN     "kind" "PartnerKind" NOT NULL DEFAULT 'CORPORATE';

-- AlterTable
ALTER TABLE "donor_grant" ADD COLUMN     "fundOrigin" "FundOrigin" NOT NULL DEFAULT 'DOMESTIC',
ADD COLUMN     "onBehalfOf" TEXT,
ADD COLUMN     "restriction" TEXT,
ADD COLUMN     "unitCost" DECIMAL(14,2),
ADD COLUMN     "unitLabel" TEXT;

-- AlterTable
ALTER TABLE "site" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "activity" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "program_lead" (
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_lead_pkey" PRIMARY KEY ("programId","userId")
);

-- CreateTable
CREATE TABLE "submission_check" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "checkerId" TEXT NOT NULL,
    "decision" "CheckDecision" NOT NULL,
    "comment" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submission_check_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_check" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "checkerId" TEXT NOT NULL,
    "decision" "ExpenseCheckDecision" NOT NULL,
    "note" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_check_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_lead_userId_idx" ON "program_lead"("userId");

-- CreateIndex
CREATE INDEX "submission_check_submissionId_checkedAt_idx" ON "submission_check"("submissionId", "checkedAt");

-- CreateIndex
CREATE INDEX "expense_check_expenseId_checkedAt_idx" ON "expense_check"("expenseId", "checkedAt");

-- AddForeignKey
ALTER TABLE "program_lead" ADD CONSTRAINT "program_lead_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_lead" ADD CONSTRAINT "program_lead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_check" ADD CONSTRAINT "submission_check_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_check" ADD CONSTRAINT "submission_check_checkerId_fkey" FOREIGN KEY ("checkerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_check" ADD CONSTRAINT "expense_check_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expense_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_check" ADD CONSTRAINT "expense_check_checkerId_fkey" FOREIGN KEY ("checkerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Append-only: a correction is a new row.
CREATE TRIGGER submission_check_append_only
  BEFORE UPDATE OR DELETE ON submission_check
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER expense_check_append_only
  BEFORE UPDATE OR DELETE ON expense_check
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Maker-checker: nobody checks their own work, enforced in the database as well.
CREATE OR REPLACE FUNCTION forbid_self_submission_check() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM submission WHERE id = NEW."submissionId" AND "submittedById" = NEW."checkerId"
  ) THEN
    RAISE EXCEPTION 'maker-checker violation: submitter % cannot check their own submission %',
      NEW."checkerId", NEW."submissionId";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER submission_check_maker_checker
  BEFORE INSERT ON submission_check
  FOR EACH ROW EXECUTE FUNCTION forbid_self_submission_check();

CREATE OR REPLACE FUNCTION forbid_self_expense_check() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM expense_entry WHERE id = NEW."expenseId" AND "recordedById" = NEW."checkerId"
  ) THEN
    RAISE EXCEPTION 'maker-checker violation: recorder % cannot check their own expense %',
      NEW."checkerId", NEW."expenseId";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER expense_check_maker_checker
  BEFORE INSERT ON expense_check
  FOR EACH ROW EXECUTE FUNCTION forbid_self_expense_check();
