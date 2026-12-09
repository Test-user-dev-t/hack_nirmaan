/**
 * Demo data for the field coordinator and funder roles. Called at the end of seed-demo-progress.ts.
 * Insert-only and idempotent: every row has a fixed id and is created once, so the append-only
 * triggers hold. Dates are relative to today.
 *
 * - Two field coordinators on NIR-2026-01, one at Hadapsar school and one at Wagholi school, each
 *   with three activities at their site. Three months of verified site updates each, with photos
 *   (some with consent, some without) and a few spending lines.
 *   Hadapsar: last month is still due, and one earlier update had changes asked for, then corrected.
 *   Wagholi: last month was sent and changes were asked for; no correction yet.
 * - A new indicator, "Parents reached", only the coordinators report, with one target change.
 * - Funder contacts: Sahyog Foundation (may see money) and Lakshya Trust (may not). Lakshya Trust is
 *   a new demo partner that co-funds NIR-2026-04.
 * - A sent report for NIR-2026-01 and its earlier finalised version for portal access checks.
 */
import { randomUUID } from "node:crypto";
import { deflateSync } from "node:zlib";
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { toDateOnly, type AuthenticatedUser, type ExpenseCategory, type Role } from "@nirman/shared";
import { encodeExpense } from "../src/modules/money/encoding";
import { advanceReport, draftReport } from "../src/modules/reports/workflow";
import { uploadBlob } from "../src/modules/storage/blob";

const PASSWORD = process.env.SEED_PASSWORD?.trim() || "NirmanDemo123!";
const PROJECT = "seed-project-nir-2026-01";
const DAY = 24 * 60 * 60 * 1000;

const dateOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const today = dateOnly(new Date());
const monthStart = (offset: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
const monthEnd = (offset: number) => new Date(monthStart(offset + 1).getTime() - DAY);

// ---------------------------------------------------------------------------------------------
// A tiny PNG encoder, so the demo has real images in storage without shipping binary files.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A soft landscape-like picture: sky, ground and a few round shapes, in the given palette. */
function demoPng(seed: number, palette: [number, number, number][]): Buffer {
  const width = 480;
  const height = 320;
  const [sky, ground, accent] = palette as [[number, number, number], [number, number, number], [number, number, number]];
  const circles = Array.from({ length: 4 }, (_, i) => ({
    x: ((seed * 97 + i * 131) % width),
    y: height * 0.55 + ((seed * 31 + i * 57) % 60),
    r: 26 + ((seed + i * 13) % 30),
  }));
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const horizon = height * 0.6 + Math.sin((x + seed * 40) / 60) * 12;
      const t = y / height;
      let rgb = y < horizon
        ? sky.map((c) => Math.round(c * (1 - t * 0.35) + 255 * t * 0.35))
        : ground.map((c) => Math.round(c * (0.85 + 0.15 * Math.sin(x / 23))));
      for (const c of circles) {
        if ((x - c.x) ** 2 + (y - c.y) ** 2 < c.r ** 2) rgb = accent.map((v) => Math.round(v * (0.9 + 0.1 * Math.cos(y / 9))));
      }
      const at = y * (width * 3 + 1) + 1 + x * 3;
      raw[at] = rgb[0]!;
      raw[at + 1] = rgb[1]!;
      raw[at + 2] = rgb[2]!;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const PALETTES: [number, number, number][][] = [
  [[147, 197, 253], [134, 179, 104], [251, 191, 36]],
  [[186, 230, 253], [163, 142, 105], [29, 78, 216]],
  [[254, 215, 170], [120, 160, 90], [220, 38, 38]],
];

// ---------------------------------------------------------------------------------------------

async function user(
  prisma: PrismaClient,
  email: string,
  name: string,
  role: Role,
  suspension?: { disabledAt: Date; disabledReason: string; disabledById: string }
): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing.id;
  const id = randomUUID();
  await prisma.user.create({
    data: { id, email, name, role, emailVerified: true, ...suspension },
  });
  await prisma.account.create({
    data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD) },
  });
  return id;
}

async function once(exists: Promise<unknown>, create: () => Promise<unknown>): Promise<void> {
  if (!(await exists)) await create();
}

interface SiteUpdate {
  id: string;
  offset: number;
  students: string;
  parents: string;
  outcomes: ("COMPLETED" | "IN_PROGRESS" | "NOT_STARTED")[];
  notes: string[];
  photos: { consent: boolean }[];
  expenses: { amount: string; category: ExpenseCategory; note: string }[];
  review: { decision: "APPROVED" | "CHANGES_REQUESTED"; comment: string } | null;
  supersedesId?: string;
  text: string;
}

async function siteUpdate(
  prisma: PrismaClient,
  coordinatorId: string,
  reviewerId: string,
  site: { id: string; name: string },
  activityIds: string[],
  u: SiteUpdate
): Promise<void> {
  if (await prisma.submission.findUnique({ where: { id: u.id } })) return;
  const end = monthEnd(u.offset);
  const submittedAt = new Date(end.getTime() + (u.supersedesId ? 9 : 3) * DAY);
  const evidence = await Promise.all(
    u.photos.map(async (photo, i) => {
      const blobKey = `uploads/${coordinatorId}/seed-${u.id}-${i + 1}.png`;
      const png = demoPng(u.offset * 7 + i * 3 + site.name.length, PALETTES[(i + Math.abs(u.offset)) % PALETTES.length]!);
      await uploadBlob(blobKey, png, "image/png");
      return {
        blobKey,
        fileName: `${site.name.toLowerCase().replace(/\W+/g, "-")}-${i + 1}.png`,
        contentType: "image/png",
        sizeBytes: png.length,
        consentForReports: photo.consent,
        uploadedById: coordinatorId,
        createdAt: submittedAt,
      };
    })
  );
  await prisma.submission.create({
    data: {
      id: u.id,
      projectId: PROJECT,
      siteId: site.id,
      periodStart: monthStart(u.offset),
      periodEnd: end,
      submittedAt,
      submittedById: coordinatorId,
      supersedesId: u.supersedesId ?? null,
      notes: u.text,
      kpiValues: {
        create: [
          { kpiId: "seed-kpi-students", siteId: site.id, value: u.students },
          { kpiId: "roles-kpi-parents", siteId: site.id, value: u.parents },
        ],
      },
      activityStates: {
        create: activityIds.map((activityId, i) => ({ activityId, state: u.outcomes[i] ?? "COMPLETED", note: u.notes[i] ?? null })),
      },
      evidence: { create: evidence },
      reviews: u.review
        ? { create: { reviewerId, decision: u.review.decision, comment: u.review.comment, decidedAt: new Date(submittedAt.getTime() + 2 * DAY) } }
        : undefined,
    },
  });
  for (const [i, e] of u.expenses.entries()) {
    await prisma.expenseEntry.create({
      data: {
        id: `${u.id}-exp-${i + 1}`,
        projectId: PROJECT,
        siteId: site.id,
        submissionId: u.id,
        amount: e.amount,
        spentOn: end,
        description: encodeExpense(e.category, e.note),
        recordedById: coordinatorId,
        createdAt: submittedAt,
      },
    });
  }
}

const SITES = {
  hadapsar: { id: "seed-site-hadapsar", name: "Hadapsar school" },
  wagholi: { id: "seed-site-wagholi", name: "Wagholi school" },
};

async function fieldTeam(prisma: PrismaClient, ids: { adminId: string; partnershipId: string }): Promise<void> {
  // A KPI only the coordinators report, so their figures never double-count the ops team's.
  await once(prisma.kpi.findUnique({ where: { id: "roles-kpi-parents" } }), () =>
    prisma.kpi.create({
      data: {
        id: "roles-kpi-parents",
        projectId: PROJECT,
        name: "Parents reached",
        unit: "parents",
        type: "OUTPUT",
        aggregation: "INCREMENTAL",
        commitments: {
          create: [
            { version: 1, targetValue: "600", deadline: new Date("2027-03-31"), reason: "Initial donor agreement", changedById: ids.adminId, createdAt: monthStart(-5) },
            {
              version: 2,
              targetValue: "720",
              deadline: new Date("2027-03-31"),
              reason: "Parent meetings drew more families than planned; Sahyog Foundation asked for a higher target.",
              changedById: ids.partnershipId,
              createdAt: new Date(monthStart(-2).getTime() + 6 * DAY),
            },
          ],
        },
        planned: { create: { periodStart: monthStart(0), plannedValue: "360" } },
      },
    })
  );

  const coordinators = [
    {
      email: "field.hadapsar@nirman.org",
      name: "Sunita Jadhav",
      site: SITES.hadapsar,
      activities: [
        { id: "roles-act-h-lab", title: "Run Saturday computer lab sessions" },
        { id: "roles-act-h-parents", title: "Hold the monthly parents' meeting" },
        { id: "roles-act-h-check", title: "Check tablets and the projector each week" },
      ],
    },
    {
      email: "field.wagholi@nirman.org",
      name: "Imran Shaikh",
      site: SITES.wagholi,
      activities: [
        { id: "roles-act-w-lab", title: "Run Saturday computer lab sessions" },
        { id: "roles-act-w-parents", title: "Hold the monthly parents' meeting" },
      ],
    },
  ];

  const coordinatorIds: Record<string, string> = {};
  for (const c of coordinators) {
    const id = await user(prisma, c.email, c.name, "field");
    coordinatorIds[c.site.id] = id;
    await once(prisma.projectMember.findFirst({ where: { projectId: PROJECT, userId: id } }), () =>
      prisma.projectMember.create({ data: { projectId: PROJECT, userId: id, role: "FIELD", siteId: c.site.id } })
    );
    for (const [i, a] of c.activities.entries()) {
      await once(prisma.activity.findUnique({ where: { id: a.id } }), () =>
        prisma.activity.create({ data: { ...a, milestoneId: "seed-ms-2", siteId: c.site.id, ownerId: id, sortOrder: 10 + i } })
      );
    }
  }

  const ok = (comment: string) => ({ decision: "APPROVED" as const, comment });
  const hId = coordinatorIds[SITES.hadapsar.id]!;
  const hActs = coordinators[0]!.activities.map((a) => a.id);
  const hadapsar: SiteUpdate[] = [
    {
      id: "roles-sub-h-1", offset: -4, students: "130", parents: "42",
      outcomes: ["COMPLETED", "COMPLETED", "COMPLETED"], notes: [],
      photos: [{ consent: true }, { consent: false }],
      expenses: [{ amount: "2400", category: "Materials", note: "Chart paper and markers for the lab" }],
      review: ok("Matches the attendance register."),
      text: "Lab ran every Saturday. Good turnout at the first parents' meeting.",
    },
    {
      id: "roles-sub-h-2", offset: -3, students: "150", parents: "55",
      outcomes: ["COMPLETED", "COMPLETED", "IN_PROGRESS"], notes: ["", "", "Projector bulb is dim; asked the school to replace it."],
      photos: [{ consent: true }, { consent: true }, { consent: false }],
      expenses: [{ amount: "1850", category: "Travel", note: "Auto fare for parents' meeting materials" }],
      review: ok("Checked with the headmistress."),
      text: "Second batch joined the lab.",
    },
    {
      id: "roles-sub-h-3", offset: -2, students: "165", parents: "48",
      outcomes: ["COMPLETED", "IN_PROGRESS", "COMPLETED"], notes: ["", "Meeting held but only one session, Diwali week.", ""],
      photos: [{ consent: false }],
      expenses: [],
      review: { decision: "CHANGES_REQUESTED", comment: "The parents figure looks low against the sign-in sheet you photographed. Please recount and send a correction." },
      text: "Diwali week: one parents' meeting instead of two.",
    },
    {
      id: "roles-sub-h-3b", offset: -2, students: "165", parents: "62", supersedesId: "roles-sub-h-3",
      outcomes: ["COMPLETED", "IN_PROGRESS", "COMPLETED"], notes: ["", "Meeting held but only one session, Diwali week.", ""],
      photos: [{ consent: true }, { consent: true }],
      expenses: [{ amount: "3200", category: "Materials", note: "Snacks and printouts for the parents' meeting" }],
      review: ok("Recount matches the sign-in sheet. Thank you."),
      text: "Recounted from the sign-in sheet: 62 parents, not 48.",
    },
  ];
  const wId = coordinatorIds[SITES.wagholi.id]!;
  const wActs = coordinators[1]!.activities.map((a) => a.id);
  const wagholi: SiteUpdate[] = [
    {
      id: "roles-sub-w-1", offset: -4, students: "125", parents: "35",
      outcomes: ["COMPLETED", "COMPLETED"], notes: [],
      photos: [{ consent: true }],
      expenses: [{ amount: "1500", category: "Materials", note: "Notebooks for the lab register" }],
      review: ok("Looks right."), text: "First month at Wagholi went smoothly.",
    },
    {
      id: "roles-sub-w-2", offset: -3, students: "140", parents: "38",
      outcomes: ["COMPLETED", "COMPLETED"], notes: [],
      photos: [{ consent: false }, { consent: true }],
      expenses: [], review: ok("Checked."), text: "Lab attendance steady.",
    },
    {
      id: "roles-sub-w-3", offset: -2, students: "150", parents: "44",
      outcomes: ["IN_PROGRESS", "COMPLETED"], notes: ["Lab closed one week for roof repairs.", ""],
      photos: [{ consent: true }, { consent: false }],
      expenses: [{ amount: "2750", category: "Equipment", note: "Extension boards after the repairs" }],
      review: ok("Confirmed with the school."), text: "Roof repairs closed the lab for a week.",
    },
    {
      id: "roles-sub-w-4", offset: -1, students: "165", parents: "51",
      outcomes: ["COMPLETED", "COMPLETED"], notes: [],
      photos: [{ consent: false }],
      expenses: [],
      review: { decision: "CHANGES_REQUESTED", comment: "Please add a photo of the parents' meeting sign-in sheet, and tick consent only if the parents agreed." },
      text: "Lab back to normal after the repairs.",
    },
  ];
  for (const u of hadapsar) await siteUpdate(prisma, hId, ids.partnershipId, SITES.hadapsar, hActs, u);
  for (const u of wagholi) await siteUpdate(prisma, wId, ids.partnershipId, SITES.wagholi, wActs, u);
}

const LAKSHYA_PARTNER = "roles-partner-lakshya";
const LAKSHYA_GRANT = "roles-grant-lakshya";

async function funders(prisma: PrismaClient, adminId: string): Promise<void> {
  const partner = { name: "Lakshya Trust", contactName: "Kavita Menon", contactEmail: "programmes@lakshya.example.org" };
  await once(prisma.partner.findUnique({ where: { id: LAKSHYA_PARTNER } }), () =>
    prisma.partner.create({ data: { id: LAKSHYA_PARTNER, ...partner } })
  );
  await once(prisma.donorGrant.findUnique({ where: { id: LAKSHYA_GRANT } }), () =>
    prisma.donorGrant.create({
      data: {
        id: LAKSHYA_GRANT,
        partnerId: LAKSHYA_PARTNER,
        title: "Youth Skills Grant FY26",
        totalAmount: "800000.00",
        startDate: new Date("2026-06-01"),
        endDate: new Date("2027-05-31"),
        funding: { create: { projectId: "demo-project-skilling", amount: "400000.00" } },
      },
    })
  );

  const contacts = [
    { email: "donor.sahyog@example.org", name: "Meera Kulkarni", partnerId: "seed-partner-sahyog", canSeeFinancials: true },
    { email: "donor.lakshya@example.org", name: "Kavita Menon", partnerId: LAKSHYA_PARTNER, canSeeFinancials: false },
  ];
  for (const c of contacts) {
    const id = await user(prisma, c.email, c.name, "donor");
    await once(prisma.partnerContact.findUnique({ where: { partnerId_userId: { partnerId: c.partnerId, userId: id } } }), () =>
      prisma.partnerContact.create({ data: { partnerId: c.partnerId, userId: id, canSeeFinancials: c.canSeeFinancials, invitedById: adminId } })
    );
  }
}

async function reports(prisma: PrismaClient, ops: AuthenticatedUser, partnership: AuthenticatedUser): Promise<void> {
  const period = { periodStart: toDateOnly(monthStart(-4)), periodEnd: toDateOnly(monthEnd(-2)) };
  const existing = await prisma.reportSnapshot.findMany({
    where: { projectId: PROJECT, periodStart: monthStart(-4), periodEnd: monthEnd(-2) },
    orderBy: { versionNo: "desc" },
    include: { issue: true },
  });
  if (existing.some(({ issue }) => issue) && existing.some(({ issue, status }) => !issue && status === "FINALISED")) return;

  let report = existing.find(({ draftedById }) => draftedById) ?? await draftReport(ops, PROJECT, period, {});
  if (report.status === "DRAFT") report = await advanceReport(ops, report.id, "submit", {}, {}, {});
  if (report.status === "SUBMITTED") report = await advanceReport(partnership, report.id, "finalise", {}, {}, {});
  if (report.status === "FINALISED") {
    await advanceReport(partnership, report.id, "sent", {}, { sentToDonorAt: new Date().toISOString() }, {});
  }
}

async function governance(prisma: PrismaClient, adminId: string): Promise<void> {
  const complianceId = await user(prisma, "compliance@nirman.org", "Compliance Lead", "partnership");
  const disabledAt = new Date(today.getTime() - 14 * DAY);
  const formerOpsId = await user(prisma, "former.ops@nirman.org", "Rohan Kulkarni (Former)", "ops", {
    disabledAt,
    disabledReason: "Left organisation; access revoked during handover.",
    disabledById: adminId,
  });

  const auditEntries = [
    {
      id: "gov-audit-create-compliance",
      actorId: adminId,
      entityType: "user",
      entityId: complianceId,
      action: "create",
      afterJson: { email: "compliance@nirman.org", name: "Compliance Lead", role: "partnership" },
      ipAddress: "127.0.0.1",
      createdAt: new Date(today.getTime() - 21 * DAY),
    },
    {
      id: "gov-audit-disable-former-ops",
      actorId: adminId,
      entityType: "user",
      entityId: formerOpsId,
      action: "disable",
      beforeJson: { disabledAt: null },
      afterJson: {
        disabledAt: disabledAt.toISOString(),
        reason: "Left organisation; access revoked during handover.",
        email: "former.ops@nirman.org",
      },
      ipAddress: "127.0.0.1",
      createdAt: disabledAt,
    },
  ];
  for (const entry of auditEntries) {
    await once(prisma.auditLog.findUnique({ where: { id: entry.id } }), () =>
      prisma.auditLog.create({ data: entry })
    );
  }
}

export async function seedFieldAndDonorDemo(prisma: PrismaClient): Promise<void> {
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@nirman.org" } });
  const partnership = await prisma.user.findUniqueOrThrow({ where: { email: "partnership@nirman.org" } });
  const ops = await prisma.user.findUniqueOrThrow({ where: { email: "ops@nirman.org" } });
  await fieldTeam(prisma, { adminId: admin.id, partnershipId: partnership.id });
  await funders(prisma, admin.id);
  await reports(
    prisma,
    { id: ops.id, email: ops.email, name: ops.name, role: "ops" },
    { id: partnership.id, email: partnership.email, name: partnership.name, role: "partnership" },
  );
  await governance(prisma, admin.id);
  console.log(
    "Seeded field coordinators (field.hadapsar@nirman.org, field.wagholi@nirman.org), funder contacts " +
      "(donor.sahyog@example.org, donor.lakshya@example.org), and governance demo accounts " +
      "(compliance@nirman.org, disabled former.ops@nirman.org), plus finalised and sent report versions."
  );
}
