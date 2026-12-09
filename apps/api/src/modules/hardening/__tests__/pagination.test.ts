import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { parsePage, type PageRequest } from "@/lib/pagination";
import { countPartners, listPartners } from "@/modules/partners/service";
import { countProjects, listProjects } from "@/modules/projects/queries";
import { countSubmissions, listSubmissions } from "@/modules/submissions/queries";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { countCheckQueue, listCheckQueue } from "@/modules/reviews/checks";
import { countFieldUpdates, listFieldUpdates } from "@/modules/field/queries";

const u = (id: string, role: Role): AuthenticatedUser => ({ id, role, name: id, email: `${id}@nirman.org` });
const admin = u("pg-admin", "admin");
const partnership = u("pg-partnership", "partnership");
const ops = u("pg-ops", "ops");
const outsider = u("pg-out", "ops");
const field = u("pg-field", "field");
const P = "pg-p1";

async function truncateAll() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

/** Walk every page of a list and return what came back, page by page. */
async function walk<T>(limit: number, fetch: (page: PageRequest) => Promise<T[]>, count: () => Promise<number>) {
  const total = await count();
  const pages: T[][] = [];
  for (let offset = 0; ; offset += limit) {
    const rows = await fetch({ limit, offset, q: undefined });
    if (rows.length === 0) break;
    pages.push(rows);
  }
  return { total, pages };
}

describe("paged lists (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({ data: [admin, partnership, ops, outsider, field].map((x) => ({ ...x, emailVerified: true })) });
    for (let i = 1; i <= 5; i += 1) {
      await prisma.project.create({
        data: { id: i === 1 ? P : `pg-p${i}`, code: `PG-${i}`, name: i === 3 ? "Library Revival" : `Project ${i}`, startDate: new Date("2026-01-01"), endDate: new Date("2027-01-01"), createdById: partnership.id },
      });
    }
    await prisma.projectMember.create({ data: { projectId: P, userId: ops.id, role: "OPS_MANAGER" } });
    await prisma.projectMember.create({ data: { projectId: "pg-p2", userId: ops.id, role: "OPS_MANAGER" } });
    await prisma.site.create({ data: { id: "pg-site", projectId: P, name: "Site" } });
    await prisma.projectMember.create({ data: { projectId: P, userId: field.id, role: "FIELD", siteId: "pg-site" } });
    for (let i = 1; i <= 7; i += 1) {
      await prisma.submission.create({
        data: {
          id: `pg-s${i}`, projectId: P, siteId: "pg-site", periodStart: new Date("2026-04-01"), periodEnd: new Date("2026-04-30"),
          submittedById: field.id, submittedAt: new Date(Date.now() - i * 86_400_000 * 5),
        },
      });
    }
    for (let i = 1; i <= 4; i += 1) await prisma.partner.create({ data: { id: `pg-f${i}`, name: i === 2 ? "Sahyog Trust" : `Funder ${i}` } });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("pages through projects with no repeats or gaps, and the total matches", async () => {
    const { total, pages } = await walk(2, (p) => listProjects(admin, undefined, p), () => countProjects(admin));
    expect(total).toBe(5);
    expect(pages.map((p) => p.length)).toEqual([2, 2, 1]);
    expect(pages.flat().map((p) => p.code)).toEqual(["PG-1", "PG-2", "PG-3", "PG-4", "PG-5"]);
  });

  it("pages only what the person may see, so the total never counts other projects", async () => {
    expect(await countProjects(ops)).toBe(2);
    expect((await listProjects(ops, undefined, { limit: 1, offset: 0, q: undefined })).length).toBe(1);
    expect((await listProjects(ops, undefined, { limit: 50, offset: 0, q: undefined })).map((p) => p.code)).toEqual(["PG-1", "PG-2"]);
    expect(await countProjects(outsider)).toBe(0);
    expect(await listProjects(outsider, undefined, { limit: 50, offset: 0, q: undefined })).toEqual([]);
  });

  it("searches by name or code, case-insensitively, inside what the person may see", async () => {
    const q = (text: string) => ({ ...parsePage({ q: text }) });
    expect((await listProjects(admin, undefined, q("library"))).map((p) => p.code)).toEqual(["PG-3"]);
    expect(await countProjects(admin, "library")).toBe(1);
    expect(await countProjects(admin, "pg-4")).toBe(1);
    // ops cannot find a project they are not on, even by exact name.
    expect(await countProjects(ops, "library")).toBe(0);
    // Search text is plain text, not a pattern.
    expect(await countProjects(admin, "%")).toBe(0);
  });

  it("pages funders and searches them", async () => {
    const { total, pages } = await walk(3, (p) => listPartners(admin, p), () => countPartners(admin));
    expect(total).toBe(4);
    expect(pages.map((p) => p.length)).toEqual([3, 1]);
    expect((await listPartners(admin, parsePage({ q: "sahyog" }))).map((p) => p.name)).toEqual(["Sahyog Trust"]);
    await expect(countPartners(field)).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("pages a project's updates newest first and keeps the project check", async () => {
    const { total, pages } = await walk(3, (p) => listSubmissions(admin, P, p), () => countSubmissions(admin, P));
    expect(total).toBe(7);
    expect(pages.map((p) => p.length)).toEqual([3, 3, 1]);
    const ids = pages.flat().map((s) => s.id);
    expect(ids).toEqual(["pg-s1", "pg-s2", "pg-s3", "pg-s4", "pg-s5", "pg-s6", "pg-s7"]);
    // A user outside the project is refused, for the list and for the count.
    await expect(listSubmissions(outsider, "pg-p3", { limit: 5, offset: 0, q: undefined })).rejects.toBeInstanceOf(AuthorizationError);
    await expect(countSubmissions(outsider, "pg-p3")).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("pages the first-check queue and the field agent's own updates", async () => {
    const { total, pages } = await walk(4, (p) => listCheckQueue(ops, p), () => countCheckQueue(ops));
    expect(total).toBe(7);
    expect(pages.map((p) => p.length)).toEqual([4, 3]);
    expect(new Set(pages.flat().map((i) => i.submissionId)).size).toBe(7);
    // The outsider's queue is empty: they are on no project.
    expect(await countCheckQueue(outsider)).toBe(0);
    expect(await countFieldUpdates(field)).toBe(7);
    const own = await listFieldUpdates(field, { limit: 5, offset: 5, q: undefined });
    expect(own.map((x) => x.id)).toEqual(["pg-s6", "pg-s7"]);
  });

  it("changes nothing for callers that do not page", async () => {
    expect((await listProjects(admin)).length).toBe(5);
    expect((await listPartners(admin)).length).toBe(4);
    expect((await listSubmissions(admin, P)).length).toBe(7);
  });
});
