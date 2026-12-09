-- CreateEnum
CREATE TYPE "ReportDueKind" AS ENUM ('PROGRESS', 'UTILISATION', 'ANNUAL');

-- AlterTable
ALTER TABLE "fund_receipt" ADD COLUMN     "instalmentId" TEXT;

-- CreateTable
CREATE TABLE "grant_instalment" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "cancelledById" TEXT,

    CONSTRAINT "grant_instalment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_due" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "grantId" TEXT,
    "kind" "ReportDueKind" NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "cancelledById" TEXT,

    CONSTRAINT "report_due_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grant_instalment_grantId_dueOn_idx" ON "grant_instalment"("grantId", "dueOn");

-- CreateIndex
CREATE INDEX "report_due_projectId_dueOn_idx" ON "report_due"("projectId", "dueOn");

-- CreateIndex
CREATE INDEX "report_due_grantId_idx" ON "report_due"("grantId");

-- CreateIndex
CREATE INDEX "fund_receipt_instalmentId_idx" ON "fund_receipt"("instalmentId");

-- AddForeignKey
ALTER TABLE "fund_receipt" ADD CONSTRAINT "fund_receipt_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "grant_instalment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grant_instalment" ADD CONSTRAINT "grant_instalment_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "donor_grant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grant_instalment" ADD CONSTRAINT "grant_instalment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grant_instalment" ADD CONSTRAINT "grant_instalment_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_due" ADD CONSTRAINT "report_due_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_due" ADD CONSTRAINT "report_due_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "donor_grant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_due" ADD CONSTRAINT "report_due_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_due" ADD CONSTRAINT "report_due_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
