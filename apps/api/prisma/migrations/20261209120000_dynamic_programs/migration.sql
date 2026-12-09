-- Program templates: site label, archive flag, timestamps, KPI order.
ALTER TABLE "program_template"
  ADD COLUMN "siteLabel" TEXT NOT NULL DEFAULT 'Site',
  ADD COLUMN "archivedAt" TIMESTAMP(3),
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "kpi_template" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- A project keeps the site label it was created with.
ALTER TABLE "project" ADD COLUMN "siteLabel" TEXT NOT NULL DEFAULT 'Site';

CREATE TABLE "milestone_template" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueAfterDays" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "milestone_template_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "milestone_template_templateId_title_key" ON "milestone_template"("templateId", "title");
ALTER TABLE "milestone_template" ADD CONSTRAINT "milestone_template_templateId_fkey"
  FOREIGN KEY ("templateId") REFERENCES "program_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Expense categories, seeded with the ones that were fixed in code.
CREATE TABLE "expense_category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "expense_category_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "expense_category_name_key" ON "expense_category"("name");
INSERT INTO "expense_category" ("id", "name", "sortOrder") VALUES
  ('expense-category-staff', 'Staff', 1),
  ('expense-category-equipment', 'Equipment', 2),
  ('expense-category-training', 'Training', 3),
  ('expense-category-travel', 'Travel', 4),
  ('expense-category-materials', 'Materials', 5),
  ('expense-category-administration', 'Administration', 6),
  ('expense-category-other', 'Other', 7);

-- Report kinds, seeded with the three that were an enum.
CREATE TABLE "report_kind" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_kind_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "report_kind_key_key" ON "report_kind"("key");
INSERT INTO "report_kind" ("id", "key", "label", "sortOrder") VALUES
  ('report-kind-progress', 'PROGRESS', 'Progress report', 1),
  ('report-kind-utilisation', 'UTILISATION', 'Utilisation certificate', 2),
  ('report-kind-annual', 'ANNUAL', 'Annual report', 3);

-- report_due points at a kind row. The old enum column stays, nullable, until the next release.
ALTER TABLE "report_due" ADD COLUMN "kindId" TEXT;
UPDATE "report_due" d SET "kindId" = k."id" FROM "report_kind" k WHERE k."key" = d."kind"::text;
ALTER TABLE "report_due" ALTER COLUMN "kindId" SET NOT NULL;
ALTER TABLE "report_due" ALTER COLUMN "kind" DROP NOT NULL;
ALTER TABLE "report_due" ADD CONSTRAINT "report_due_kindId_fkey"
  FOREIGN KEY ("kindId") REFERENCES "report_kind"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "report_due_kindId_idx" ON "report_due"("kindId");
