import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { listSubmissions } from "@/modules/submissions/queries";
import { createComment, listComments, resolveComment } from "../comments";
import { createReview, listReviewQueue } from "../service";

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}

const admin = user("rv-admin", "admin");
const ops = user("rv-ops", "ops");
const partnership = user("rv-part", "partnership");
const outsider = user("rv-outsider", "partnership");
const P = "rv-project";

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function submission(id: string, projectId = P, submittedAt = new Date("2026-05-01"), supersedesId?: string) {
  await prisma.submission.create({
    data: {
      id,
      projectId,
      periodStart: new Date("2026-04-01"),
      periodEnd: new Date("2026-04-30"),
      submittedById: ops.id,
      submittedAt,
      supersedesId,
    },
  });
}

describe("reviews and comments (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({
      data: [admin, ops, partnership, outsider].map((u) => ({ ...u, emailVerified: true })),
    });
    for (const [id, members] of [[P, [ops, partnership]], ["rv-other", [outsider, ops]]] as const) {
      await prisma.project.create({
        data: {
          id,
          code: id.toUpperCase(),
          name: id,
          startDate: new Date("2026-01-01"),
          endDate: new Date("2027-01-01"),
          createdById: partnership.id,
          members: { create: members.map((m) => ({ userId: m.id, role: "OPS_MANAGER" as const })) },
        },
      });
    }
    await prisma.milestone.create({
      data: {
        id: "rv-ms",
        projectId: P,
        title: "Setup",
        targetDate: new Date("2026-06-01"),
        activities: { create: { id: "rv-act", title: "Install" } },
      },
    });
    await submission("rv-sub");
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("lets project Partnerships staff review and audits the decision", async () => {
    await expect(createReview(ops, "rv-sub", { decision: "APPROVED" })).rejects.toThrow(AuthorizationError);
    await expect(createReview(outsider, "rv-sub", { decision: "APPROVED" })).rejects.toThrow(AuthorizationError);
    await expect(createReview(null, "rv-sub", { decision: "APPROVED" })).rejects.toThrow(AuthorizationError);
    await expect(createReview(partnership, "rv-sub", { decision: "APPROVED" })).resolves.toBeDefined();
    await expect(createReview(admin, "rv-sub", { decision: "APPROVED" })).rejects.toThrow(AuthorizationError);
    expect(await prisma.auditLog.count({ where: { entityType: "review", action: "review" } })).toBe(1);
  });

  it("uses the newest review as the current state", async () => {
    await createReview(partnership, "rv-sub", { decision: "CHANGES_REQUESTED", comment: "Add photos" });
    expect((await listSubmissions(ops, P))[0]?.state).toBe("changes_requested");
    await createReview(partnership, "rv-sub", { decision: "APPROVED" });
    expect((await listSubmissions(ops, P))[0]?.state).toBe("approved");
    expect(await prisma.review.count()).toBe(2);
  });

  it("rejects a change request without a comment", async () => {
    await expect(createReview(partnership, "rv-sub", { decision: "CHANGES_REQUESTED", comment: "" })).rejects.toThrow(z.ZodError);
    expect(await prisma.review.count()).toBe(0);
  });

  it("never updates or deletes a review", async () => {
    const { id } = await createReview(partnership, "rv-sub", { decision: "APPROVED" });
    await expect(prisma.review.update({ where: { id }, data: { decision: "CHANGES_REQUESTED" } })).rejects.toThrow(/append-only/);
    await expect(prisma.review.delete({ where: { id } })).rejects.toThrow(/append-only/);
  });

  it("only reviews the newest version of a corrected submission", async () => {
    await submission("rv-fix", P, new Date("2026-05-02"), "rv-sub");
    await expect(createReview(partnership, "rv-sub", { decision: "APPROVED" })).rejects.toThrow(ProjectInputError);
    await expect(createReview(partnership, "rv-fix", { decision: "APPROVED" })).resolves.toBeDefined();
  });

  it("queues unreviewed, uncorrected submissions oldest first, in the reviewer's projects", async () => {
    await submission("rv-new", P, new Date("2026-05-03"));
    await submission("rv-older", P, new Date("2026-04-30"));
    await submission("rv-foreign", "rv-other");
    await createReview(partnership, "rv-new", { decision: "CHANGES_REQUESTED", comment: "x" });

    expect((await listReviewQueue(partnership)).map((q) => q.submissionId)).toEqual(["rv-older", "rv-sub"]);
    expect((await listReviewQueue(admin)).map((q) => q.submissionId)).toContain("rv-foreign");
    await expect(listReviewQueue(ops)).rejects.toThrow(AuthorizationError);
  });

  it("rejects a comment with two targets, in the schema and in the database", async () => {
    const both = { body: "x", milestoneId: "rv-ms", activityId: "rv-act" };
    await expect(createComment(ops, P, both)).rejects.toThrow(z.ZodError);
    await expect(
      prisma.comment.create({ data: { projectId: P, authorId: ops.id, ...both } })
    ).rejects.toThrow(/comment_single_target/);
  });

  it("keeps comment targets inside the project", async () => {
    await expect(createComment(outsider, "rv-other", { body: "x", milestoneId: "rv-ms" })).rejects.toThrow(ProjectInputError);
    await expect(createComment(outsider, P, { body: "x", milestoneId: "rv-ms" })).rejects.toThrow(AuthorizationError);
  });

  it("lists blockers first and resolves them once", async () => {
    await createComment(ops, P, { body: "FYI", activityId: "rv-act" });
    const { id } = await createComment(ops, P, { body: "No electricity", isBlocker: true, milestoneId: "rv-ms" });
    await createComment(partnership, P, { body: "Looks fine", submissionId: "rv-sub" });

    const plan = await listComments(ops, P);
    expect(plan.comments.map((c) => c.body)).toEqual(["No electricity", "FYI"]);
    expect(plan.targets.map((t) => t.kind)).toEqual(["milestone", "activity"]);
    expect((await listComments(ops, P, "rv-sub")).comments.map((c) => c.body)).toEqual(["Looks fine"]);

    await resolveComment(partnership, P, id);
    const resolved = await prisma.comment.findUniqueOrThrow({ where: { id } });
    expect(resolved).toMatchObject({ resolvedById: partnership.id, body: "No electricity" });
    await expect(resolveComment(ops, P, id)).rejects.toThrow("already resolved");
    expect(await prisma.auditLog.count({ where: { entityType: "comment" } })).toBe(4);
  });
});
