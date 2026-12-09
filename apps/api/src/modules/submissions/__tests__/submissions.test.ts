import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import type { Role } from "@nirman/shared";
import { ProjectInputError } from "@/modules/projects/errors";
import { getSubmission, getSubmissionFormContext, listSubmissions } from "../queries";
import { createSubmission } from "../service";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const inspect = vi.fn();
const remove = vi.fn();

// Postgres is real; Blob storage is replaced.
vi.mock("@/modules/storage/blob", () => ({
  inspectUploadedBlob: (...args: unknown[]) => inspect(...args),
  deleteBlob: (...args: unknown[]) => remove(...args),
  createReadSasUrl: async (blob: string) => ({ url: `https://blob.test/${blob}`, expiresAt: "" }),
}));

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}

const admin = user("sb-admin", "admin");
const ops = user("sb-ops", "ops");
const outsider = user("sb-outsider", "ops");
const partnership = user("sb-part", "partnership");
const PROJECT = "sb-project";

const base = {
  periodStart: "2026-04-01",
  periodEnd: "2026-04-30",
  notes: "April",
  values: [{ kpiId: "sb-cumulative", value: "100" }],
  activities: [{ activityId: "sb-activity", state: "IN_PROGRESS", note: "Started" }],
  evidence: [] as unknown[],
};

const withValue = (value: string, decreaseReason?: string) => ({
  ...base,
  values: [{ kpiId: "sb-cumulative", value, decreaseReason }],
});

function photo(owner = ops.id) {
  return {
    blobName: `uploads/${owner}/${randomUUID()}.png`,
    fileName: "class.png",
    contentType: "image/png",
    sizeBytes: 8,
  };
}

async function approve(submissionId: string, decision: "APPROVED" | "CHANGES_REQUESTED" = "APPROVED") {
  await prisma.review.create({ data: { submissionId, reviewerId: partnership.id, decision } });
}

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function createProjectFixture(id: string, members: AuthenticatedUser[]) {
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

describe("progress submissions (real Postgres)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    inspect.mockResolvedValue({ contentLength: 8, contentType: "image/png", headerBytes: PNG });
    await truncateAll();
    await prisma.user.createMany({
      data: [admin, ops, outsider, partnership].map((u) => ({ ...u, emailVerified: true })),
    });
    await createProjectFixture(PROJECT, [ops, partnership]);
    await createProjectFixture("sb-other", [outsider]);
    await prisma.milestone.create({
      data: {
        id: "sb-ms",
        projectId: PROJECT,
        title: "M1",
        targetDate: new Date("2026-12-01"),
        activities: { create: { id: "sb-activity", title: "Train teachers" } },
      },
    });
    await prisma.kpi.createMany({
      data: [
        { id: "sb-cumulative", projectId: PROJECT, name: "Students", unit: "students", type: "OUTCOME", aggregation: "CUMULATIVE" },
        { id: "sb-incremental", projectId: PROJECT, name: "Sessions", unit: "sessions", type: "ACTIVITY", aggregation: "INCREMENTAL" },
      ],
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("lets a member submit values, activity status and evidence, and audits it", async () => {
    const { id } = await createSubmission(ops, PROJECT, {
      ...base,
      evidence: [photo(), { ...photo(), consentForReports: true }],
    });

    const detail = await getSubmission(partnership, PROJECT, id);
    expect(detail).toMatchObject({
      state: "submitted",
      submittedByName: ops.name,
      values: [{ kpiName: "Students", value: "100", siteName: null }],
      activities: [{ title: "Train teachers", state: "IN_PROGRESS" }],
    });
    expect(detail?.evidence.map((e) => e.consentForReports).sort()).toEqual([false, true]);
    expect(await prisma.auditLog.findMany({ where: { entityType: "submission" } })).toMatchObject([
      { entityId: id, action: "submit", actorId: ops.id },
    ]);
    await expect(createSubmission(admin, PROJECT, base)).rejects.toThrow(AuthorizationError);
    await expect(getSubmissionFormContext(admin, PROJECT)).resolves.toBeDefined();
  });

  it("rejects a non-member, a logged-out caller and a partnership-only user", async () => {
    for (const actor of [outsider, partnership, null]) {
      await expect(createSubmission(actor, PROJECT, base)).rejects.toThrow(AuthorizationError);
      await expect(getSubmissionFormContext(actor, PROJECT)).rejects.toThrow(AuthorizationError);
    }
    await expect(listSubmissions(outsider, PROJECT)).rejects.toThrow(AuthorizationError);
    await expect(listSubmissions(partnership, PROJECT)).resolves.toEqual([]);
    expect(await prisma.submission.count()).toBe(0);
  });

  it("rejects a cumulative decrease without an explanation, once there is an approved value", async () => {
    const first = await createSubmission(ops, PROJECT, withValue("100"));
    // Not approved yet, so nothing to compare with.
    await expect(createSubmission(ops, PROJECT, withValue("90"))).resolves.toBeDefined();
    await approve(first.id);

    await expect(createSubmission(ops, PROJECT, withValue("99.9999"))).rejects.toThrow(z.ZodError);
    await expect(createSubmission(ops, PROJECT, withValue("100"))).resolves.toBeDefined();
    const lower = await createSubmission(ops, PROJECT, withValue("80", "Duplicates removed"));
    const detail = await getSubmission(ops, PROJECT, lower.id);
    expect(detail?.notes).toBe(
      "April\n\nExplanation for lower values:\n- Students, 80 after 100: Duplicates removed"
    );
    const prefill = await getSubmissionFormContext(ops, PROJECT, lower.id);
    expect(prefill.correcting?.notes).toBe("April");
  });

  it("does not apply the cumulative rule to incremental KPIs", async () => {
    const value = (v: string) => ({ ...base, values: [{ kpiId: "sb-incremental", value: v }] });
    await approve((await createSubmission(ops, PROJECT, value("10"))).id);
    await expect(createSubmission(ops, PROJECT, value("1"))).resolves.toBeDefined();
  });

  it("creates a linked correction and keeps the old submission", async () => {
    const original = await createSubmission(ops, PROJECT, withValue("100"));
    await approve(original.id);
    const fixed = await createSubmission(ops, PROJECT, {
      ...withValue("60", "Typed wrongly"),
      supersedesId: original.id,
    });

    const history = await listSubmissions(ops, PROJECT);
    expect(history).toHaveLength(2);
    expect(history.find((s) => s.id === original.id)).toMatchObject({ state: "approved", supersededById: fixed.id });
    expect(history.find((s) => s.id === fixed.id)).toMatchObject({ state: "submitted", supersedesId: original.id });
    expect((await getSubmission(ops, PROJECT, original.id))?.values[0]?.value).toBe("100");

    // The original counts until its correction is approved.
    expect((await getSubmissionFormContext(ops, PROJECT)).baselines[0]?.value).toBe("100");
    await approve(fixed.id);
    expect((await getSubmissionFormContext(ops, PROJECT)).baselines[0]?.value).toBe("60");

    await expect(createSubmission(ops, PROJECT, { ...base, supersedesId: original.id })).rejects.toThrow("already been corrected");
  });

  it("computes state from the latest review", async () => {
    const { id } = await createSubmission(ops, PROJECT, base);
    await approve(id, "CHANGES_REQUESTED");
    expect((await listSubmissions(ops, PROJECT))[0]?.state).toBe("changes_requested");
    await approve(id);
    expect((await listSubmissions(ops, PROJECT))[0]?.state).toBe("approved");
  });

  it("cannot update or delete anything that was submitted", async () => {
    const { id } = await createSubmission(ops, PROJECT, base);
    await expect(prisma.submission.update({ where: { id }, data: { notes: "changed" } })).rejects.toThrow(/append-only/);
    await expect(prisma.submissionKpiValue.updateMany({ where: { submissionId: id }, data: { value: "1" } })).rejects.toThrow(/append-only/);
    await expect(prisma.submissionActivityStatus.deleteMany({ where: { submissionId: id } })).rejects.toThrow(/append-only/);
  });

  it("rejects future periods, negative numbers and empty submissions", async () => {
    for (const input of [
      { ...base, periodEnd: "2999-01-01" },
      { ...base, periodStart: "2026-05-01" },
      withValue("-1"),
      { ...base, values: [], activities: [] },
    ]) {
      await expect(createSubmission(ops, PROJECT, input)).rejects.toThrow(z.ZodError);
    }
  });

  it("requires a site per value when the project has sites", async () => {
    await prisma.site.create({ data: { id: "sb-site", projectId: PROJECT, name: "A" } });
    await expect(createSubmission(ops, PROJECT, base)).rejects.toThrow(ProjectInputError);
    await expect(
      createSubmission(ops, PROJECT, { ...base, values: [{ kpiId: "sb-cumulative", siteId: "sb-site", value: "5" }] })
    ).resolves.toBeDefined();
  });

  it("keeps projects apart", async () => {
    const { id } = await createSubmission(ops, PROJECT, base);
    await expect(getSubmission(outsider, "sb-other", id)).resolves.toBeNull();
    const foreign = { ...base, values: [{ kpiId: "sb-cumulative", value: "1" }], activities: [] };
    await expect(createSubmission(outsider, "sb-other", foreign)).rejects.toThrow(ProjectInputError);
    await expect(
      createSubmission(outsider, "sb-other", { ...base, values: [], supersedesId: id })
    ).rejects.toThrow(ProjectInputError);
  });

  it("saves nothing for a bad photo, and never deletes a photo already submitted", async () => {
    await expect(createSubmission(ops, PROJECT, { ...base, evidence: [photo(outsider.id)] })).rejects.toThrow(AuthorizationError);
    inspect.mockResolvedValueOnce({ contentLength: 999, contentType: "image/png", headerBytes: PNG });
    await expect(createSubmission(ops, PROJECT, { ...base, evidence: [photo()] })).rejects.toThrow("size does not match");
    expect(remove).toHaveBeenCalledTimes(1);
    expect(await prisma.submission.count()).toBe(0);

    const saved = photo();
    await createSubmission(ops, PROJECT, { ...base, evidence: [saved] });
    remove.mockClear();
    await expect(
      createSubmission(ops, PROJECT, { ...base, evidence: [{ ...saved, sizeBytes: 999 }] })
    ).rejects.toThrow("already part of a submission");
    expect(remove).not.toHaveBeenCalled();
  });
});
