import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { acknowledgeReport, askAboutReport, getDonorThread, getStaffThreads, replyToFunder } from "@/modules/donor/feedback";
import { raiseFieldBlocker, listFieldBlockers, createFieldUpdate } from "@/modules/field/service";
import { createExpenseCheck } from "@/modules/money/checks";
import { recordExpense } from "@/modules/money/service";
import { getFunderPortfolio } from "@/modules/partners/portfolio";
import { assertCanReadPhoto, photoVisibility } from "@/modules/storage/service";
import { getProgramRollup } from "@/modules/programs/rollup";
import { changeKpiTarget } from "@/modules/projects/service";
import { createSubmissionCheck, listCheckQueue } from "@/modules/reviews/checks";
import { createReview, listReviewQueue } from "@/modules/reviews/service";

const u = (id: string, role: Role): AuthenticatedUser => ({ id, role, name: id, email: `${id}@nirman.org` });
const admin = u("rr-admin", "admin");
const ops = u("rr-ops", "ops");
const pm = u("rr-pm", "partnership");
const otherPm = u("rr-pm2", "partnership");
const field = u("rr-field", "field");
const field2 = u("rr-field2", "field");
const donorA = u("rr-donor-a", "donor");
const donorB = u("rr-donor-b", "donor");
const P = "rr-project";
const day = 24 * 60 * 60 * 1000;

async function truncateAll() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function fieldSubmission(id: string, ageDays = 0, by = field) {
  await prisma.submission.create({
    data: {
      id,
      projectId: P,
      siteId: "rr-site",
      periodStart: new Date("2026-04-01"),
      periodEnd: new Date("2026-04-30"),
      submittedById: by.id,
      submittedAt: new Date(Date.now() - ageDays * day),
    },
  });
}

describe("role rules (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({
      data: [admin, ops, pm, otherPm, field, field2, donorA, donorB].map((x) => ({ ...x, emailVerified: true })),
    });
    await prisma.partner.createMany({ data: [{ id: "rr-fa", name: "Funder A" }, { id: "rr-fb", name: "Funder B" }] });
    await prisma.donorGrant.createMany({
      data: [
        { id: "rr-ga", partnerId: "rr-fa", title: "A", totalAmount: "1000000", startDate: new Date("2026-01-01") },
        { id: "rr-gb", partnerId: "rr-fb", title: "B", totalAmount: "1000000", startDate: new Date("2026-01-01"), allowedCategories: ["Training"] },
      ],
    });
    await prisma.partnerContact.createMany({
      data: [
        { partnerId: "rr-fa", userId: donorA.id },
        { partnerId: "rr-fb", userId: donorB.id },
      ],
    });
    await prisma.programTemplate.deleteMany({ where: { id: "rr-prog" } });
    await prisma.programTemplate.create({ data: { id: "rr-prog", name: "Prog" } });
    for (const id of [P, "rr-other"]) {
      await prisma.project.create({
        data: {
          id,
          code: id.toUpperCase(),
          name: id,
          startDate: new Date("2026-01-01"),
          endDate: new Date("2027-01-01"),
          createdById: admin.id,
          programTemplateId: "rr-prog",
        },
      });
    }
    await prisma.site.create({ data: { id: "rr-site", projectId: P, name: "Site" } });
    await prisma.projectMember.createMany({
      data: [
        { projectId: P, userId: ops.id, role: "OPS_MANAGER" },
        { projectId: P, userId: pm.id, role: "PARTNERSHIP_MANAGER" },
        { projectId: P, userId: field.id, role: "FIELD", siteId: "rr-site" },
        { projectId: P, userId: field2.id, role: "FIELD", siteId: "rr-site" },
        { projectId: "rr-other", userId: otherPm.id, role: "PARTNERSHIP_MANAGER" },
      ],
    });
    await prisma.projectFunding.createMany({
      data: [
        { projectId: P, grantId: "rr-ga", amount: "100" },
        { projectId: "rr-other", grantId: "rr-gb", amount: "100" },
      ],
    });
    await prisma.kpi.create({ data: { id: "rr-kpi", projectId: P, name: "Students", unit: "students", type: "OUTCOME", aggregation: "CUMULATIVE" } });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  describe("first check and escalation", () => {
    it("lets ops check first, keeps partnership out until the escalation time, and bars the same person from both steps", async () => {
      await fieldSubmission("rr-s1", 1);
      await fieldSubmission("rr-old", 4, field2);
      await expect(createSubmissionCheck(pm, "rr-s1", { decision: "PASSED" })).rejects.toBeInstanceOf(AuthorizationError);
      // Partnership sees only the update that has waited past the escalation time; ops sees both.
      expect((await listCheckQueue(pm)).map((i) => i.submissionId)).toEqual(["rr-old"]);
      expect((await listCheckQueue(ops)).map((i) => i.submissionId).sort()).toEqual(["rr-old", "rr-s1"]);
      // Review before any check is refused.
      await expect(createReview(pm, "rr-old", { decision: "APPROVED" })).rejects.toThrow();
      expect((await listCheckQueue(pm))[0]).toMatchObject({ submissionId: "rr-old", escalated: true });
      await createSubmissionCheck(pm, "rr-old", { decision: "PASSED" });
      // The same person cannot also give the final review, and it is not in their review queue.
      await expect(createReview(pm, "rr-old", { decision: "APPROVED" })).rejects.toBeInstanceOf(AuthorizationError);
      expect((await listReviewQueue(pm)).length).toBe(0);
      await expect(createReview(admin, "rr-old", { decision: "APPROVED" })).rejects.toBeInstanceOf(AuthorizationError);
      await prisma.projectMember.create({ data: { projectId: P, userId: otherPm.id, role: "PARTNERSHIP_MANAGER" } });
      await createReview(otherPm, "rr-old", { decision: "APPROVED" });
    });

    it("refuses finance-style outsiders and checking your own work", async () => {
      await fieldSubmission("rr-s2", 0);
      await expect(createSubmissionCheck(field, "rr-s2", { decision: "PASSED" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(createSubmissionCheck(donorA, "rr-s2", { decision: "PASSED" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(createSubmissionCheck(otherPm, "rr-s2", { decision: "PASSED" })).rejects.toBeInstanceOf(AuthorizationError);
    });
  });

  describe("spending checks and restrictions", () => {
    it("lets partnership verify spending recorded by someone else, never the recorder, never ops", async () => {
      const { id } = await recordExpense(ops, P, { category: "Training", description: "Trainer", amount: "100", spentOn: "2026-04-10" });
      await expect(createExpenseCheck(ops, P, id, { decision: "VERIFIED" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(createExpenseCheck(otherPm, P, id, { decision: "VERIFIED" })).rejects.toBeInstanceOf(AuthorizationError);
      await createExpenseCheck(pm, P, id, { decision: "VERIFIED" });
      await expect(createExpenseCheck(pm, P, id, { decision: "VERIFIED" })).rejects.toThrow();
      await expect(createExpenseCheck(admin, P, id, { decision: "VERIFIED" })).rejects.toBeInstanceOf(AuthorizationError);
      // An ops user who later changes roles still cannot verify spending they recorded.
      const own = await recordExpense(ops, P, { category: "Training", description: "Own", amount: "5", spentOn: "2026-04-10" });
      await prisma.user.update({ where: { id: ops.id }, data: { role: "partnership" } });
      await expect(createExpenseCheck({ ...ops, role: "partnership" }, P, own.id, { decision: "VERIFIED" }))
        .rejects.toThrow("you cannot check spending you recorded yourself");
    });

    it("refuses spending a restricted grant does not allow", async () => {
      await prisma.projectMember.create({ data: { projectId: "rr-other", userId: ops.id, role: "OPS_MANAGER" } });
      await recordExpense(ops, "rr-other", { category: "Training", description: "ok", amount: "1", spentOn: "2026-04-10" });
      await expect(
        recordExpense(ops, "rr-other", { category: "Travel", description: "no", amount: "1", spentOn: "2026-04-10" })
      ).rejects.toThrow(/cannot be spent/);
      // A project with an unrestricted grant can spend on anything.
      await recordExpense(ops, P, { category: "Travel", description: "fine", amount: "1", spentOn: "2026-04-10" });
    });
  });

  describe("targets", () => {
    it("locks a target when verified progress counts towards it", async () => {
      const target = { targetValue: "500", deadline: "2026-12-31", reason: "Plan" };
      await changeKpiTarget(pm, P, "rr-kpi", target);
      await prisma.submission.create({
        data: {
          id: "rr-approved",
          projectId: P,
          periodStart: new Date("2026-04-01"),
          periodEnd: new Date("2026-04-30"),
          submittedById: ops.id,
          kpiValues: { create: { kpiId: "rr-kpi", value: "50" } },
          reviews: { create: { reviewerId: pm.id, decision: "APPROVED" } },
        },
      });
      await expect(changeKpiTarget(pm, P, "rr-kpi", { ...target, targetValue: "400" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(changeKpiTarget(admin, P, "rr-kpi", target)).rejects.toBeInstanceOf(AuthorizationError);
    });
  });

  describe("programme roll-up", () => {
    it("shows a partnership manager only the projects they are a member of", async () => {
      const mine = await getProgramRollup(pm, "rr-prog");
      expect(mine.projects.map((p) => p.id)).toEqual([P]);
      expect((await getProgramRollup(admin, "rr-prog")).projects.length).toBe(2);
      await expect(getProgramRollup(ops, "rr-prog")).rejects.toBeInstanceOf(AuthorizationError);
    });
  });

  describe("funder acknowledgements and questions", () => {
    async function issued() {
      await prisma.reportSnapshot.create({
        data: {
          id: "rr-snap",
          projectId: P,
          periodStart: new Date("2026-04-01"),
          periodEnd: new Date("2026-04-30"),
          versionNo: 1,
          dataJson: {},
          templateVersion: "1",
          pdfBlobKey: "x",
          generatedById: pm.id,
          issue: { create: { issuedById: pm.id } },
        },
      });
    }

    it("keeps each funder's thread apart, hides staff names, and refuses outsiders", async () => {
      await issued();
      expect((await acknowledgeReport(donorA, "rr-snap", {})).created).toBe(true);
      expect((await acknowledgeReport(donorA, "rr-snap", {})).created).toBe(false);
      await askAboutReport(donorA, "rr-snap", { body: "Why the dip?" });
      await expect(askAboutReport(donorA, "rr-snap", { body: "  " })).rejects.toThrow();
      // Funder B does not fund this project.
      await expect(getDonorThread(donorB, "rr-snap")).rejects.toBeInstanceOf(AuthorizationError);
      await expect(acknowledgeReport(donorB, "rr-snap", {})).rejects.toBeInstanceOf(AuthorizationError);
      await expect(getDonorThread(ops, "rr-snap")).rejects.toBeInstanceOf(AuthorizationError);
      await replyToFunder(pm, "rr-snap", { partnerId: "rr-fa", body: "Holiday." });
      await expect(replyToFunder(ops, "rr-snap", { partnerId: "rr-fa", body: "x" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(replyToFunder(pm, "rr-snap", { partnerId: "rr-fb", body: "x" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(getStaffThreads(otherPm, "rr-snap")).rejects.toBeInstanceOf(AuthorizationError);
      const thread = await getDonorThread(donorA, "rr-snap");
      expect(thread.messages.map((m) => m.authorName)).toEqual([donorA.name, "Nirmaan team"]);
      expect(thread.acknowledgements.length).toBe(1);
    });

    it("does not let a funder reach a report that was never issued", async () => {
      await issued();
      await prisma.reportSnapshot.create({
        data: { id: "rr-draft", projectId: P, periodStart: new Date("2026-05-01"), periodEnd: new Date("2026-05-31"), versionNo: 1, dataJson: {}, templateVersion: "1", pdfBlobKey: "y", generatedById: pm.id },
      });
      await expect(askAboutReport(donorA, "rr-draft", { body: "hello" })).rejects.toBeInstanceOf(AuthorizationError);
    });
  });

  describe("field blockers and safe retries", () => {
    it("stores a retried blocker once, keeps blockers private to the coordinator, and caps the daily number", async () => {
      const first = await raiseFieldBlocker(field, { body: "Projector missing", clientId: "blk-aaaaaaaa" });
      const again = await raiseFieldBlocker(field, { body: "Projector missing", clientId: "blk-aaaaaaaa" });
      expect(again).toEqual({ id: first.id, duplicate: true });
      expect((await listFieldBlockers(field)).length).toBe(1);
      expect((await listFieldBlockers(field2)).length).toBe(0);
      await expect(raiseFieldBlocker(ops, { body: "x" })).rejects.toBeInstanceOf(AuthorizationError);
      await expect(raiseFieldBlocker(donorA, { body: "x" })).rejects.toBeInstanceOf(AuthorizationError);
      await prisma.comment.createMany({
        data: Array.from({ length: 29 }, (_, i) => ({ projectId: P, siteId: "rr-site", authorId: field.id, body: `b${i}`, isBlocker: true })),
      });
      await expect(raiseFieldBlocker(field, { body: "one too many" })).rejects.toMatchObject({ status: 429 });
    });

    it("returns the first update for a replayed clientId even when the figures have changed", async () => {
      const payload = { siteId: "rr-site", periodStart: "2026-04-01", periodEnd: "2026-04-30", activities: [], values: [{ kpiId: "rr-kpi", value: "10" }], expenses: [], evidence: [], notes: "", clientId: "upd-aaaaaaaa" };
      const first = await createFieldUpdate(field, payload);
      expect(first.duplicate).toBe(false);
      const replay = await createFieldUpdate(field, { ...payload, values: [{ kpiId: "rr-kpi", value: "999" }] });
      expect(replay).toEqual({ id: first.id, duplicate: true });
      expect(await prisma.submission.count({ where: { clientId: "upd-aaaaaaaa" } })).toBe(1);
    });
  });

  describe("scoping", () => {
    it("shows a partnership manager project detail in the funder portfolio only for projects they belong to", async () => {
      const mine = await getFunderPortfolio(pm);
      const labels = mine.funders.flatMap((f) => (f.nextReport ? [f.nextReport.projectLabel] : []));
      expect(labels.every((l) => !l.includes("RR-OTHER"))).toBe(true);
      // Funder B only funds the project pm does not belong to: no project spend is counted for them.
      const funderB = mine.funders.find((f) => f.partnerId === "rr-fb");
      expect(funderB?.projectCount ?? 0).toBe(0);
      expect((await getFunderPortfolio(admin)).funders.find((f) => f.partnerId === "rr-fb")?.projectCount).toBe(1);
    });

    it("lets partnership read only photos from their own projects, and ops only their own uploads", async () => {
      await prisma.uploadedPhoto.deleteMany({ where: { blobName: { startsWith: "uploads/rr-field/" } } });
      await prisma.uploadedPhoto.createMany({
        data: [
          { blobName: "uploads/rr-field/mine.png", fileName: "a.png", contentType: "image/png", sizeBytes: 10, uploadedById: field.id },
          { blobName: "uploads/rr-field/other.png", fileName: "b.png", contentType: "image/png", sizeBytes: 10, uploadedById: field.id },
        ],
      });
      await prisma.submission.create({
        data: {
          id: "rr-ph",
          projectId: P,
          periodStart: new Date("2026-04-01"),
          periodEnd: new Date("2026-04-30"),
          submittedById: field.id,
          evidence: { create: { blobKey: "uploads/rr-field/mine.png", fileName: "a.png", contentType: "image/png", sizeBytes: 10, uploadedById: field.id } },
        },
      });
      const mine = { blobName: "uploads/rr-field/mine.png", uploadedById: field.id };
      const other = { blobName: "uploads/rr-field/other.png", uploadedById: field.id };
      await expect(assertCanReadPhoto(pm, mine)).resolves.toBeDefined();
      await expect(assertCanReadPhoto(otherPm, mine)).rejects.toBeInstanceOf(AuthorizationError);
      await expect(assertCanReadPhoto(pm, other)).rejects.toBeInstanceOf(AuthorizationError);
      await expect(assertCanReadPhoto(ops, mine)).rejects.toBeInstanceOf(AuthorizationError);
      await expect(assertCanReadPhoto(admin, other)).resolves.toBeDefined();
      expect(await prisma.uploadedPhoto.count({ where: { AND: [await photoVisibility(pm), { blobName: { startsWith: "uploads/rr-field/" } }] } })).toBe(1);
      expect(await prisma.uploadedPhoto.count({ where: { AND: [await photoVisibility(admin), { blobName: { startsWith: "uploads/rr-field/" } }] } })).toBe(2);
    });

    it("treats a retired VIEWER membership as no access at all", async () => {
      await prisma.projectMember.create({ data: { projectId: "rr-other", userId: ops.id, role: "VIEWER" } });
      await expect(recordExpense(ops, "rr-other", { category: "Training", description: "x", amount: "1", spentOn: "2026-04-10" })).rejects.toBeInstanceOf(
        AuthorizationError
      );
    });
  });

  describe("database guards", () => {
    it("rejects a role that is not one of the five", async () => {
      await expect(prisma.user.create({ data: { id: "rr-bad", name: "x", email: "bad@nirman.org", role: "finance" } })).rejects.toThrow();
    });
  });
});
