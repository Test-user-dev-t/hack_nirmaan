import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const projectId = "r3-project";
const otherProjectId = "r3-other-project";
const opportunityId = "r3-opportunity";
const activityId = "r3-activity";
const changeRequestId = "r3-change";
const projectLog = `/api/projects/${projectId}/interactions`;
const opportunityLog = `/api/opportunities/${opportunityId}/interactions`;
const projectEscalations = `/api/projects/${projectId}/escalations`;
const unacknowledged = "/api/me/unacknowledged";
const roles = {
  admin: "admin", partnership: "partnership", ops: "ops", viewer: "ops",
  outsider: "partnership", field: "field", disabled: "ops",
} satisfies Record<string, Role>;

type Person = keyof typeof roles;
const cookies = new Map<Person, string>();
const userId = (person: Person) => `r3-${person}`;
const get = (person: Person, path: string) => request(app).get(path).set("Cookie", cookies.get(person)!);
const post = (person: Person, path: string, body: object) =>
  request(app).post(path).set("Cookie", cookies.get(person)!).send(body);
const interactionFields = {
  type: "CALL",
  occurredAt: "2026-12-07T10:30:00+05:30",
  participants: ["Partnerships", "Operations"],
  summary: "Agreed to review the site plan.",
};
const logInput = { ...interactionFields, projectId };
const escalationInput = { projectId, againstRole: "partnership", reason: "A site decision is blocked." };
const attachment = `uploads/${userId("partnership")}/site.png`;

const reset = () => prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "program_template" RESTART IDENTITY CASCADE`;

beforeAll(async () => {
  await reset();
  const password = "TestWorkflows123!";
  const hashed = await hashPassword(password);
  for (const [person, role] of Object.entries(roles) as [Person, Role][]) {
    const id = userId(person);
    const email = `${id}@example.org`;
    await prisma.user.create({ data: {
      id, email, name: person, role, disabledAt: person === "disabled" ? new Date() : null,
      accounts: { create: { id: `account-${id}`, accountId: id, providerId: "credential", password: hashed } },
    } });
    if (person === "disabled") continue;
    const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
    const response = await request(app).post("/api/auth/sign-in/email").set("Origin", origin).send({ email, password });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const headers: unknown = response.headers["set-cookie"];
    const cookie = Array.isArray(headers) && headers.find((value): value is string =>
      typeof value === "string" && value.includes("better-auth.session_token="));
    if (!cookie) throw new Error("Sign-in did not set a session cookie.");
    cookies.set(person, cookie.split(";")[0]!);
  }
  for (const id of [projectId, otherProjectId]) {
    await prisma.project.create({ data: {
      id, code: id, name: id, createdById: userId("admin"),
      startDate: new Date("2026-11-01"), endDate: new Date("2027-04-01"),
      milestones: { create: { id: `${id}-milestone`, title: "Launch", targetDate: new Date("2027-03-01") } },
    } });
  }
  await prisma.projectMember.createMany({ data: [
    { projectId, userId: userId("ops"), role: "OPS_MANAGER" },
    { projectId, userId: userId("partnership"), role: "PARTNERSHIP_MANAGER" },
    { projectId, userId: userId("viewer"), role: "VIEWER" },
    { projectId, userId: userId("disabled"), role: "OPS_MANAGER" },
    { projectId: otherProjectId, userId: userId("outsider"), role: "PARTNERSHIP_MANAGER" },
  ] });
  await prisma.activity.createMany({ data: [
    { id: activityId, milestoneId: `${projectId}-milestone`, title: "Site plan" },
    { id: "r3-other-activity", milestoneId: `${otherProjectId}-milestone`, title: "Other plan" },
  ] });
  await prisma.changeRequest.create({ data: {
    id: changeRequestId, projectId, raisedById: userId("ops"), kind: "OTHER", reason: "Review plan.",
  } });
  const partner = await prisma.partner.create({ data: { name: "R3 donor" } });
  const template = await prisma.programTemplate.create({ data: { name: "R3 programme" } });
  await prisma.opportunity.create({ data: {
    id: opportunityId, partnerId: partner.id, programTemplateId: template.id, ownerId: userId("partnership"),
    title: "R3 opportunity", region: "Pune", targetSummary: "Set up a classroom",
    targetValue: 1, unit: "classroom", periodMonths: 6,
    feasibilityRounds: { create: {
      round: 1, askedById: userId("partnership"), requestedFromId: userId("ops"), askNote: "Check the timeline.",
    } },
  } });
  await prisma.uploadedPhoto.createMany({ data: [
    { blobName: attachment, fileName: "site.png", contentType: "image/png", sizeBytes: 128, uploadedById: userId("partnership") },
    { blobName: `uploads/${userId("outsider")}/other.png`, fileName: "other.png", contentType: "image/png", sizeBytes: 128, uploadedById: userId("outsider") },
  ] });
}, 15_000);

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "interaction", "escalation", "notification" RESTART IDENTITY CASCADE`;
});

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

it("logs a project interaction with vetted links, attachments and unique mentions", async () => {
  await post("outsider", "/api/interactions", { projectId }).expect(403);
  await post("viewer", "/api/interactions", logInput).expect(403);
  await post("admin", "/api/interactions", logInput).expect(403);
  for (const bad of [
    { activityId: "r3-other-activity" }, { changeRequestId: "missing" },
    { attachments: ["uploads/unknown.png"] }, { attachments: [`uploads/${userId("outsider")}/other.png`] },
    { mentionedUserIds: [userId("outsider")] }, { mentionedUserIds: [userId("viewer")] },
    { mentionedUserIds: [userId("disabled")] }, { opportunityId }, { createdAt: logInput.occurredAt },
  ]) {
    await post("partnership", "/api/interactions", { ...logInput, ...bad }).expect(400);
  }
  expect(await prisma.interaction.count()).toBe(0);

  const created = await post("partnership", "/api/interactions", {
    ...logInput, activityId, changeRequestId, attachments: [attachment],
    mentionedUserIds: [userId("ops"), userId("ops")],
  }).expect(201);
  const id: string = created.body.id;
  expect(created.body).toMatchObject({
    ...logInput, activityId, changeRequestId, attachments: [attachment], authorId: userId("partnership"),
    occurredAt: "2026-12-07T05:00:00.000Z",
    acknowledgements: [{ interactionId: id, userId: userId("ops"), acknowledgedAt: null }],
  });
  expect(await prisma.notification.findMany({ where: { dedupeKey: `interaction-mentioned:${id}` } }))
    .toMatchObject([{ userId: userId("ops"), projectId }]);
  expect(await prisma.auditLog.findFirst({ where: { entityId: id, action: "create" } }))
    .toMatchObject({ actorId: userId("partnership"), entityType: "interaction" });
  await expect(prisma.interaction.update({ where: { id }, data: { summary: "Rewritten" } })).rejects.toThrow(/append-only/i);
});

it("paginates and filters project interactions within the caller's project", async () => {
  const call = await post("ops", "/api/interactions", { ...logInput, activityId, changeRequestId }).expect(201);
  const note = await post("ops", "/api/interactions", {
    ...logInput, type: "NOTE", occurredAt: "2026-12-09T09:00:00Z", summary: "Updated checklist",
  }).expect(201);
  const list = await get("partnership", `${projectLog}?limit=1`).expect(200);
  expect(list.body).toEqual({ items: [note.body], page: { total: 2, limit: 1, nextCursor: expect.any(String) } });
  expect((await get("partnership", `${projectLog}?limit=1&cursor=${list.body.page.nextCursor}`).expect(200)).body.items).toEqual([call.body]);
  expect((await get("admin", `${projectLog}?type=CALL&q=SITE&activityId=${activityId}&changeRequestId=${changeRequestId}`).expect(200)).body.items)
    .toEqual([call.body]);
  await get("partnership", `${projectLog}?unknown=value`).expect(400);
  await get("outsider", `${projectLog}?type=INVALID`).expect(403);
  await get("viewer", projectLog).expect(403);
  await request(app).get(projectLog).expect(401);
});

it("restricts opportunity logs and mentions to the owner and assigned Operations staff", async () => {
  const payload = { ...interactionFields, opportunityId, type: "MEETING" };
  const created = await post("ops", "/api/interactions", {
    ...payload, mentionedUserIds: [userId("partnership")],
  }).expect(201);
  expect((await get("partnership", `${opportunityLog}?type=MEETING`).expect(200)).body.items).toEqual([created.body]);
  expect((await get("admin", opportunityLog).expect(200)).body.items).toEqual([created.body]);
  expect((await get("partnership", unacknowledged).expect(200)).body.items).toEqual([created.body]);
  await post("partnership", `/api/interactions/${created.body.id}/ack`, {}).expect(200);
  await post("viewer", "/api/interactions", payload).expect(403);
  await post("partnership", "/api/interactions", { ...payload, mentionedUserIds: [userId("viewer")] }).expect(400);
  await get("outsider", opportunityLog).expect(403);
});

it("shows only the caller's accessible pending acknowledgements and records a concurrent retry once", async () => {
  const created = await post("partnership", "/api/interactions", {
    ...logInput, mentionedUserIds: [userId("ops")],
  }).expect(201);
  const id: string = created.body.id;
  const path = `/api/interactions/${id}/ack`;
  await get("field", unacknowledged).expect(403);
  await request(app).get(unacknowledged).expect(401);
  expect((await get("outsider", unacknowledged).expect(200)).body.items).toEqual([]);
  expect((await get("partnership", unacknowledged).expect(200)).body.items).toEqual([]);
  expect((await get("ops", unacknowledged).expect(200)).body.items).toEqual([created.body]);
  await post("outsider", path, {}).expect(403);
  await post("partnership", path, {}).expect(403);
  await post("admin", path, {}).expect(403);
  await post("ops", path, { userId: userId("outsider") }).expect(400);

  const member = await prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId: userId("ops") } } });
  try {
    expect((await get("ops", unacknowledged).expect(200)).body.items).toEqual([]);
    await post("ops", path, {}).expect(403);
  } finally {
    await prisma.projectMember.create({ data: member });
  }
  const acks = await Promise.all([post("ops", path, {}).expect(200), post("ops", path, {}).expect(200)]);
  expect(acks[0].body).toMatchObject({ interactionId: id, userId: userId("ops"), acknowledgedAt: expect.any(String) });
  expect(acks[0].body).toEqual(acks[1].body);
  expect((await get("ops", unacknowledged).expect(200)).body.items).toEqual([]);
  expect(await prisma.auditLog.count({ where: { entityId: id, action: "acknowledge" } })).toBe(1);
});

it("signs a read-only link only for an attachment on a visible interaction", async () => {
  const created = await post("partnership", "/api/interactions", { ...logInput, attachments: [attachment] }).expect(201);
  const path = `/api/interactions/${created.body.id}/attachments/read-url`;
  vi.stubEnv("AZURE_STORAGE_CONNECTION_STRING", `AccountName=testaccount;AccountKey=${Buffer.alloc(32).toString("base64")}`);
  vi.stubEnv("AZURE_STORAGE_PUBLIC_ENDPOINT", "");
  try {
    const signed = await get("ops", `${path}?blobName=${attachment}`).expect(200);
    const url = new URL(signed.body.readUrl);
    expect(url.pathname.endsWith(attachment)).toBe(true);
    expect(url.searchParams.get("sp")).toBe("r");
    expect(Date.parse(signed.body.expiresAt)).toBeGreaterThan(Date.now());
    await get("admin", `${path}?blobName=${attachment}`).expect(200);
    await get("field", `${path}?blobName=${attachment}`).expect(403);
    await get("outsider", `${path}?blobName=${attachment}`).expect(403);
    await get("ops", `${path}?blobName=uploads/other/site.png`).expect(404);
    await get("ops", `${path}?blobName=${attachment}&extra=true`).expect(400);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("allows either active project team to raise an escalation and notifies scoped recipients", async () => {
  await post("admin", "/api/escalations", escalationInput).expect(403);
  await post("outsider", "/api/escalations", { projectId }).expect(403);
  await post("viewer", "/api/escalations", escalationInput).expect(403);
  await post("ops", "/api/escalations", {
    ...escalationInput, linkedRecord: { type: "ACTIVITY", id: "r3-other-activity" },
  }).expect(400);

  const linkedRecord = { type: "ACTIVITY", id: activityId };
  const created = await post("ops", "/api/escalations", { ...escalationInput, linkedRecord }).expect(201);
  const id: string = created.body.id;
  expect(created.body).toMatchObject({
    ...escalationInput, linkedRecord, raisedById: userId("ops"), status: "OPEN",
    resolution: null, resolvedById: null, resolvedAt: null,
  });
  await post("partnership", "/api/escalations", { ...escalationInput, againstRole: "ops" }).expect(201);
  expect((await prisma.notification.findMany({
    where: { dedupeKey: `escalation:${id}:OPEN` }, orderBy: { userId: "asc" },
  })).map(({ userId }) => userId)).toEqual([userId("admin"), userId("ops"), userId("partnership")]);
  expect(await prisma.auditLog.findFirst({ where: { entityId: id, action: "create" } }))
    .toMatchObject({ actorId: userId("ops"), entityType: "escalation" });
});

it("keeps the global escalation inbox admin-only and the project history member-only", async () => {
  const created = await post("ops", "/api/escalations", escalationInput).expect(201);
  const elsewhere = await post("outsider", "/api/escalations", {
    ...escalationInput, againstRole: "ops", projectId: otherProjectId,
  }).expect(201);
  const inbox = await get("admin", `/api/escalations?projectId=${projectId}&status=OPEN&q=site`).expect(200);
  expect(inbox.body).toEqual({ items: [created.body], page: { total: 1, limit: 50, nextCursor: null } });
  expect((await get("admin", "/api/escalations").expect(200)).body.items).toEqual(
    expect.arrayContaining([created.body, elsewhere.body]),
  );
  expect((await get("partnership", projectEscalations).expect(200)).body.items).toEqual([created.body]);
  expect((await get("admin", projectEscalations).expect(200)).body.items).toEqual([created.body]);
  await get("field", projectEscalations).expect(403);
  await get("outsider", projectEscalations).expect(403);
  await get("partnership", `${projectEscalations}?projectId=${otherProjectId}`).expect(400);
  await get("ops", "/api/escalations?status=invalid").expect(403);
  await get("outsider", "/api/escalations").expect(403);
  await get("admin", "/api/escalations?status=invalid").expect(400);
});

it("allows only Admin to record one resolution, preserves the original and alerts both teams", async () => {
  const created = await post("ops", "/api/escalations", escalationInput).expect(201);
  const id: string = created.body.id;
  const path = `/api/escalations/${id}/resolve`;
  await post("partnership", path, {}).expect(403);
  await post("outsider", path, {}).expect(403);
  await post("admin", path, { resolution: " " }).expect(400);
  const resolution = "Agree on the site plan in the next review.";
  const responses = await Promise.all([
    post("admin", path, { resolution }),
    post("admin", path, { resolution }),
  ]);
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  const resolved = responses.find(({ status }) => status === 200)!.body;
  expect(resolved).toMatchObject({
    ...escalationInput, status: "RESOLVED", resolution, raisedById: userId("ops"), resolvedById: userId("admin"),
    createdAt: created.body.createdAt, resolvedAt: expect.any(String),
  });
  expect((await get("ops", `${projectEscalations}?status=RESOLVED`).expect(200)).body.items).toEqual([resolved]);
  expect(await prisma.auditLog.count({ where: { entityId: id, action: "resolve" } })).toBe(1);
  expect((await prisma.notification.findMany({
    where: { dedupeKey: `escalation:${id}:RESOLVED` }, orderBy: { userId: "asc" },
  })).map(({ userId }) => userId)).toEqual([userId("ops"), userId("partnership")]);
  await expect(prisma.escalation.update({ where: { id }, data: { reason: "Changed" } })).rejects.toThrow(/immutable/i);
});
