import { parseDateOnly, type FieldSubmissionInput } from "@nirman/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const projectId = "field-project";
const eastSite = "field-east";
const westSite = "field-west";
const eastActivity = "field-east-activity";
const westActivity = "field-west-activity";
const eastUser = "field-east-agent";
const westUser = "field-west-agent";
const staffId = "field-staff";
const kpiId = "field-kpi";
const submissions = "/api/field/submissions";
const blockers = "/api/field/blockers";
const capturedAt = "2025-03-01T09:30:00.000Z";

const update: FieldSubmissionInput = {
  siteId: eastSite,
  periodStart: "2025-02-01",
  periodEnd: "2025-02-28",
  activities: [{ activityId: eastActivity, outcome: "done" }],
  values: [{ kpiId, value: "12" }],
  expenses: [],
  evidence: [],
  clientId: "field-update-01",
  capturedAt,
  notes: "Original update",
};

describe("field routes (HTTP and Postgres)", () => {
  let east: SignedInClient;
  let west: SignedInClient;
  let outsider: SignedInClient;
  let staff: SignedInClient;
  const projectDates = { startDate: parseDateOnly("2025-01-01"), endDate: parseDateOnly("2027-12-31") };

  beforeAll(async () => {
    await truncateFixtures();
    const eastLogin = await createLogin("field", eastUser);
    const westLogin = await createLogin("field", westUser);
    const outsideLogin = await createLogin("field", "field-outside-agent");
    const staffLogin = await createLogin("partnership", staffId);
    const project = await prisma.project.create({
      data: {
        id: projectId, code: "FIELD-1", name: "Field work", createdById: staffId, ...projectDates,
        sites: { create: [{ id: eastSite, name: "East site" }, { id: westSite, name: "West site" }] },
        milestones: { create: { title: "Visit schools", targetDate: projectDates.endDate } },
        kpis: { create: { id: kpiId, name: "Students", unit: "students", type: "OUTPUT", aggregation: "CUMULATIVE" } },
      },
      include: { milestones: true },
    });
    const otherProject = await prisma.project.create({
      data: {
        code: "FIELD-2", name: "Other field project", createdById: staffId, ...projectDates,
        sites: { create: { id: "field-other-site", name: "Other site" } },
      },
    });
    await prisma.projectMember.createMany({ data: [
      { projectId, userId: staffId, role: "PARTNERSHIP_MANAGER" },
      { projectId, userId: eastUser, role: "FIELD", siteId: eastSite },
      { projectId, userId: westUser, role: "FIELD", siteId: westSite },
      { projectId: otherProject.id, userId: outsideLogin.id, role: "FIELD", siteId: "field-other-site" },
    ] });
    const milestoneId = project.milestones[0]!.id;
    await prisma.activity.createMany({ data: [
      { id: eastActivity, siteId: eastSite, milestoneId, title: "East visit" },
      { id: westActivity, siteId: westSite, milestoneId, title: "West visit" },
    ] });
    for (const site of [
      { siteId: eastSite, submittedById: eastUser, value: "10" },
      { siteId: westSite, submittedById: westUser, value: "99" },
    ]) {
      await prisma.submission.create({
        data: {
          id: `${site.siteId}-verified`, projectId, siteId: site.siteId, submittedById: site.submittedById,
          periodStart: parseDateOnly("2025-01-01"), periodEnd: parseDateOnly("2025-01-31"),
          kpiValues: { create: { kpiId, siteId: site.siteId, value: site.value } },
          reviews: { create: { reviewerId: staffId, decision: "APPROVED" } },
        },
      });
    }
    east = await signedIn(app, eastLogin.email);
    west = await signedIn(app, westLogin.email);
    outsider = await signedIn(app, outsideLogin.email);
    staff = await signedIn(app, staffLogin.email);
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("scopes activities, verified baselines, history and corrections to the field coordinator's site", async () => {
    const today = await east.get("/api/field/today").expect(200);
    expect(today.body).toMatchObject({
      site: { id: eastSite },
      project: { id: projectId },
      activities: [{ id: eastActivity }],
      baselines: [{ kpiId, siteId: eastSite, value: "10" }],
      kpis: [{ id: kpiId, lastVerified: "10" }],
    });
    const history = await east.get(submissions).expect(200);
    expect(history.body.updates.map((row: { id: string }) => row.id)).toEqual([`${eastSite}-verified`]);
    await east.get(`${submissions}/${eastSite}-verified`).expect(200);
    await east.get(`${submissions}/${westSite}-verified`).expect(403);
    await east.post(`${submissions}/${westSite}-verified/correct`).send(update).expect(403);

    const invalid = await east.post(submissions).send({
      ...update, activities: [{ activityId: westActivity, outcome: "done" }],
    }).expect(400);
    expect(invalid.body.error.fieldErrors["activities.0.outcome"]).toMatch(/not assigned/);
    await east.post(submissions).send({ siteId: westSite }).expect(403);
    const outside = await outsider.post(submissions).send(update).expect(403);
    expect(outside.body.error.code).toBe("forbidden");
    await outsider.get(`${submissions}/${eastSite}-verified`).expect(403);
    await outsider.post(`${submissions}/${eastSite}-verified/correct`).send(update).expect(403);
    await staff.get("/api/field/today").expect(403);
  });

  it("replays updates and corrections by clientId without inserting another submission or audit entry", async () => {
    const created = await east.post(submissions).send(update).expect(201);
    const id: string = created.body.id;
    expect(created.body).toEqual({ id, duplicate: false });
    const changedRetry = { ...update, notes: "Different retry text" };
    await east.post(submissions).send(changedRetry).expect(200, { id, duplicate: true });
    await outsider.post(submissions).send(changedRetry).expect(403);

    const correctionPath = `${submissions}/${id}/correct`;
    const correction = { ...update, clientId: "field-correction-01", notes: "Corrected update" };
    const corrected = await east.post(correctionPath).send(correction).expect(201);
    const correctionId: string = corrected.body.id;
    expect(correctionId).not.toBe(id);
    await east.post(correctionPath).send(correction).expect(200, { id: correctionId, duplicate: true });
    const rows = await prisma.submission.findMany({
      where: { submittedById: eastUser, clientId: { not: null } },
    });
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id, siteId: eastSite, notes: update.notes, supersedesId: null,
        clientCapturedAt: new Date(capturedAt),
      }),
      expect.objectContaining({ id: correctionId, supersedesId: id, notes: correction.notes }),
    ]));
    const audit = await prisma.auditLog.findMany({
      where: { actorId: eastUser, entityType: "submission", entityId: { in: [id, correctionId] } },
    });
    expect(audit.map((entry) => entry.action).sort()).toEqual(["correct", "submit"]);
  });

  it("creates a site blocker once and shows its resolution only to the coordinator who raised it", async () => {
    const input = { body: "The school gate is locked", activityId: eastActivity, clientId: "field-blocker-01" };
    const invalid = await west.post(blockers).send(input).expect(400);
    expect(invalid.body.error.fieldErrors.activityId).toMatch(/not assigned/);
    await outsider.post(blockers).send(input).expect(400);

    const created = await east.post(blockers).send(input).expect(201);
    const id: string = created.body.id;
    await east.post(blockers).send({ ...input, body: "Retry text" }).expect(200, { id, duplicate: true });
    const list = await east.get(blockers).expect(200);
    expect(list.body.blockers).toMatchObject([{ id, body: input.body, resolved: false }]);
    expect((await west.get(blockers).expect(200)).body.blockers).toEqual([]);
    expect((await outsider.get(blockers).expect(200)).body.blockers).toEqual([]);
    expect(await prisma.comment.findMany({ where: { authorId: eastUser, isBlocker: true } })).toMatchObject([
      { id, projectId, siteId: eastSite, activityId: eastActivity, body: input.body },
    ]);

    await staff.post(`/api/projects/${projectId}/comments/${id}/resolve`).expect(200);
    expect((await east.get(blockers).expect(200)).body.blockers).toMatchObject([
      { id, resolved: true, resolvedAt: expect.any(String) },
    ]);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "comment", entityId: id } });
    expect(audit.map((entry) => entry.action).sort()).toEqual(["create", "resolve"]);
  });
});
