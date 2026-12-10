import { parseDateOnly } from "@nirman/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const makerId = "review-maker";
const checkerId = "review-checker";
const submissionId = "review-api-submission";
const reviewPath = `/api/submissions/${submissionId}/reviews`;
const decision = { decision: "APPROVED" };

describe("review maker-checker (HTTP and Postgres)", () => {
  let maker: SignedInClient;
  let checker: SignedInClient;
  let outsider: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const admin = await createLogin("admin", makerId);
    const member = await createLogin("partnership", checkerId);
    const outsideUser = await createLogin("partnership", "review-outsider");
    const project = await prisma.project.create({
      data: {
        code: "MAKER-1", name: "Maker-checker project", createdById: makerId,
        startDate: parseDateOnly("2026-01-01"), endDate: parseDateOnly("2026-12-31"),
        members: { create: { userId: checkerId, role: "PARTNERSHIP_MANAGER" } },
      },
    });
    await prisma.submission.create({
      data: {
        id: submissionId, projectId: project.id, submittedById: makerId,
        periodStart: parseDateOnly("2026-01-01"), periodEnd: parseDateOnly("2026-01-31"),
      },
    });
    maker = await signedIn(app, admin.email);
    checker = await signedIn(app, member.email);
    outsider = await signedIn(app, outsideUser.email);
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("lets an eligible second person review while excluding the maker and an outsider", async () => {
    const queuePath = "/api/reviews/queue";
    for (const client of [maker, outsider]) {
      const queue = await client.get(queuePath).expect(200);
      expect(queue.body).toMatchObject({ queue: [], page: { total: 0 } });
    }
    const queued = await checker.get(queuePath).expect(200);
    expect(queued.body.queue).toMatchObject([{ submissionId }]);

    const ownReview = await maker.post(reviewPath).send(decision).expect(403);
    expect(ownReview.body.error).toMatchObject({
      code: "forbidden", message: expect.stringMatching(/own submission/),
    });
    const outside = await outsider.post(reviewPath).send({}).expect(403);
    expect(outside.body.error.code).toBe("forbidden");
    expect(await prisma.review.count({ where: { submissionId } })).toBe(0);

    const approved = await checker.post(reviewPath).send(decision).expect(201);
    expect(await prisma.review.findUnique({ where: { id: approved.body.id } })).toMatchObject({
      submissionId, reviewerId: checkerId, decision: "APPROVED",
    });
    expect(await prisma.auditLog.count({
      where: { entityType: "review", entityId: approved.body.id, actorId: checkerId, action: "review" },
    })).toBe(1);
  });

  it("rejects a self-review even when written directly to Postgres", async () => {
    await expect(prisma.review.create({
      data: { submissionId, reviewerId: makerId, decision: "APPROVED" },
    })).rejects.toThrow(/maker-checker violation/);
    expect(await prisma.review.count({ where: { submissionId, reviewerId: makerId } })).toBe(0);
  });
});
