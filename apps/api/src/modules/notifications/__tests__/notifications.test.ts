import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@nirman/shared";
import { isAllowedPushEndpoint } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, routeRefusal, type AuthenticatedUser } from "@/lib/permissions";
import { createSubmissionCheck } from "@/modules/reviews/checks";
import { createReview } from "@/modules/reviews/service";
import { raiseFieldBlocker } from "@/modules/field/service";
import { resolveComment } from "@/modules/reviews/comments";
import { askAboutReport, replyToFunder } from "@/modules/donor/feedback";
import { deliverPending } from "../deliver";
import { notify } from "../service";
import {
  getPreferences,
  listNotifications,
  markAllRead,
  markRead,
  setPreferences,
  subscribePush,
  unreadCount,
  unsubscribePush,
} from "../service";

const { sendMail, sendNotification } = vi.hoisted(() => ({
  sendMail: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({})),
  sendNotification: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({})),
}));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("web-push", () => ({ setVapidDetails: vi.fn(), sendNotification }));

const u = (id: string, role: Role): AuthenticatedUser => ({ id, role, name: id, email: `${id}@nirman.org` });
const admin = u("nt-admin", "admin");
const ops = u("nt-ops", "ops");
const pm = u("nt-pm", "partnership");
const field = u("nt-field", "field");
const donor = u("nt-donor", "donor");
const donorB = u("nt-donor-b", "donor");
const P = "nt-project";
const PUSH = "https://fcm.googleapis.com/fcm/send/abc123";
const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };

const inbox = async (user: AuthenticatedUser) => (await listNotifications(user, {})).notifications;
const settle = async () => {}; // events are saved before the action returns

async function truncateAll() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

describe("notifications (real Postgres)", () => {
  beforeEach(async () => {
    sendMail.mockClear();
    sendNotification.mockClear();
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.SMTP_URL;
    await truncateAll();
    await prisma.user.createMany({ data: [admin, ops, pm, field, donor, donorB].map((x) => ({ ...x, emailVerified: true })) });
    await prisma.partner.createMany({ data: [{ id: "nt-fa", name: "Funder A" }, { id: "nt-fb", name: "Funder B" }] });
    await prisma.donorGrant.createMany({
      data: [
        { id: "nt-ga", partnerId: "nt-fa", title: "A", totalAmount: "1000", startDate: new Date("2026-01-01") },
        { id: "nt-gb", partnerId: "nt-fb", title: "B", totalAmount: "1000", startDate: new Date("2026-01-01") },
      ],
    });
    await prisma.partnerContact.createMany({ data: [{ partnerId: "nt-fa", userId: donor.id }, { partnerId: "nt-fb", userId: donorB.id }] });
    await prisma.project.create({
      data: { id: P, code: "NT-1", name: "Project", startDate: new Date("2026-01-01"), endDate: new Date("2027-01-01"), createdById: admin.id },
    });
    await prisma.site.create({ data: { id: "nt-site", projectId: P, name: "Site" } });
    await prisma.projectMember.createMany({
      data: [
        { projectId: P, userId: ops.id, role: "OPS_MANAGER" },
        { projectId: P, userId: pm.id, role: "PARTNERSHIP_MANAGER" },
        { projectId: P, userId: field.id, role: "FIELD", siteId: "nt-site" },
      ],
    });
    await prisma.projectFunding.createMany({ data: [{ projectId: P, grantId: "nt-ga", amount: "100" }] });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  describe("the inbox", () => {
    it("is private to each person, counts unread, and never repeats the same event", async () => {
      expect(await notify(prisma, { userIds: [ops.id, pm.id], kind: "daily_digest", title: "t", body: "b", url: "/dashboard", dedupeKey: "k1" })).toBe(2);
      expect(await notify(prisma, { userIds: [ops.id], kind: "daily_digest", title: "t", body: "b", url: "/dashboard", dedupeKey: "k1" })).toBe(0);
      expect((await inbox(ops)).length).toBe(1);
      expect((await inbox(field)).length).toBe(0);
      expect((await unreadCount(ops)).unreadCount).toBe(1);
      const id = (await inbox(ops))[0]!.id;
      // Someone else cannot mark it, and cannot tell it exists.
      await expect(markRead(pm, id)).rejects.toMatchObject({ status: 404 });
      await expect(markRead(field, id)).rejects.toMatchObject({ status: 404 });
      expect((await unreadCount(ops)).unreadCount).toBe(1);
      await markRead(ops, id);
      expect((await unreadCount(ops)).unreadCount).toBe(0);
      await markAllRead(pm);
    });

    it("refuses links that leave the app and skips disabled accounts", async () => {
      for (const url of ["https://evil.example/x", "//evil.example", "javascript:alert(1)", "relative"]) {
        await expect(notify(prisma, { userIds: [ops.id], kind: "daily_digest", title: "t", body: "b", url, dedupeKey: `u-${url}` })).rejects.toThrow();
      }
      await prisma.user.update({ where: { id: ops.id }, data: { disabledAt: new Date() } });
      expect(await notify(prisma, { userIds: [ops.id], kind: "daily_digest", title: "t", body: "b", url: "/x", dedupeKey: "d" })).toBe(0);
    });

    it("pages with before and catches up with since", async () => {
      for (let i = 0; i < 3; i += 1) {
        await prisma.notification.create({
          data: { userId: ops.id, kind: "daily_digest", title: `n${i}`, body: "b", url: "/x", dedupeKey: `p${i}`, createdAt: new Date(Date.now() - (3 - i) * 60_000) },
        });
      }
      const first = await listNotifications(ops, { limit: "2" });
      expect(first.notifications.map((n) => n.title)).toEqual(["n2", "n1"]);
      expect(first.nextBefore).not.toBeNull();
      const second = await listNotifications(ops, { limit: "2", before: first.nextBefore! });
      expect(second.notifications.map((n) => n.title)).toEqual(["n0"]);
      expect(second.nextBefore).toBeNull();
      const catchUp = await listNotifications(ops, { since: first.notifications[1]!.createdAt });
      expect(catchUp.notifications.map((n) => n.title)).toEqual(["n2"]);
    });
  });

  it("removes project alerts from the inbox when project access is withdrawn", async () => {
    await notify(prisma, {
      userIds: [ops.id],
      kind: "PLAN",
      title: "Project activity",
      body: "Activity details",
      url: `/projects/${P}`,
      projectId: P,
      dedupeKey: "scope-test",
    });
    const [item] = await inbox(ops);
    expect(item).toMatchObject({ href: `/projects/${P}`, projectCode: "NT-1" });

    await prisma.projectMember.deleteMany({ where: { userId: ops.id, projectId: P } });
    expect(await inbox(ops)).toEqual([]);
    expect(await unreadCount(ops)).toEqual({ unreadCount: 0 });
    await expect(markRead(ops, item!.id)).rejects.toMatchObject({ status: 404 });
    expect(await markAllRead(ops)).toEqual({ marked: 0 });
  });

  describe("route boundary", () => {
    it("gives every role an inbox, and lets a funder change only their own notification settings", () => {
      expect(routeRefusal("field", "GET", "/api/notifications")).toBeNull();
      expect(routeRefusal("donor", "GET", "/api/notifications")).toBeNull();
      expect(routeRefusal("donor", "POST", "/api/notifications/read-all")).toBeNull();
      expect(routeRefusal("donor", "PUT", "/api/notifications/preferences")).toBeNull();
      expect(routeRefusal("donor", "POST", "/api/notifications/abc/read")).toBeNull();
      expect(routeRefusal("donor", "POST", "/api/notifications/something-else")).not.toBeNull();
      expect(routeRefusal("donor", "PUT", "/api/projects/x")).not.toBeNull();
    });
  });

  describe("who is told what", () => {
    it("tells ops when a field agent raises a blocker, and the agent when it is sorted", async () => {
      const raised = await raiseFieldBlocker(field, { body: "Projector missing" });
      await settle();
      expect((await inbox(ops)).map((n) => n.kind)).toEqual(["blocker_raised"]);
      expect((await inbox(pm)).map((n) => n.kind)).toEqual(["blocker_raised"]);
      expect((await inbox(field)).length).toBe(0);
      await resolveComment(ops, P, raised.id);
      await settle();
      expect((await inbox(field)).map((n) => n.kind)).toEqual(["blocker_resolved"]);
    });

    it("moves a field update through check and review, telling the right person each time, without money in the text", async () => {
      await prisma.submission.create({
        data: { id: "nt-s", projectId: P, siteId: "nt-site", periodStart: new Date("2026-04-01"), periodEnd: new Date("2026-04-30"), submittedById: field.id },
      });
      await createSubmissionCheck(ops, "nt-s", { decision: "PASSED" });
      await settle();
      expect((await inbox(pm)).map((n) => n.kind)).toEqual(["update_ready_for_review"]);
      await createReview(pm, "nt-s", { decision: "APPROVED" });
      await settle();
      const mine = await inbox(field);
      expect(mine.map((n) => n.kind)).toEqual(["update_verified"]);
      for (const n of [...(await inbox(pm)), ...mine]) expect(`${n.title} ${n.body}`).not.toMatch(/\d{3,}|₹|Rs/);
    });

    it("keeps funder conversations to the right funder", async () => {
      await prisma.reportSnapshot.create({
        data: {
          id: "nt-snap", projectId: P, periodStart: new Date("2026-04-01"), periodEnd: new Date("2026-04-30"), versionNo: 1,
          dataJson: {}, templateVersion: "1", pdfBlobKey: "x", generatedById: pm.id, issue: { create: { issuedById: pm.id } },
        },
      });
      await askAboutReport(donor, "nt-snap", { body: "Why the dip?" });
      await settle();
      expect((await inbox(pm)).map((n) => n.kind)).toEqual(["funder_question"]);
      await replyToFunder(pm, "nt-snap", { partnerId: "nt-fa", body: "Holiday." });
      await settle();
      expect((await inbox(donor)).map((n) => n.kind)).toEqual(["funder_reply"]);
      expect((await inbox(donorB)).length).toBe(0);
      await expect(replyToFunder(ops, "nt-snap", { partnerId: "nt-fa", body: "x" })).rejects.toBeInstanceOf(AuthorizationError);
    });
  });

  describe("the real sending libraries", () => {
    it("have the exports deliver.ts uses (the mocks above would hide a wrong import style)", async () => {
      const push = await vi.importActual<Record<string, unknown>>("web-push");
      expect(typeof push.sendNotification).toBe("function");
      expect(typeof push.setVapidDetails).toBe("function");
      const mail = await vi.importActual<{ default: { createTransport: unknown } }>("nodemailer");
      expect(typeof mail.default.createTransport).toBe("function");
    });
  });

  describe("devices and delivery", () => {
    it("accepts only browser push services, limits devices, and lets only the owner remove one", async () => {
      expect(isAllowedPushEndpoint(PUSH)).toBe(true);
      for (const bad of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://10.0.0.1/x", "https://user:pw@fcm.googleapis.com/x"]) {
        expect(isAllowedPushEndpoint(bad)).toBe(false);
        await expect(subscribePush(ops, { endpoint: bad, keys })).rejects.toThrow();
      }
      await subscribePush(ops, { endpoint: PUSH, keys });
      expect((await getPreferences(ops)).pushDevices).toBe(1);
      expect((await unsubscribePush(pm, { endpoint: PUSH })).removed).toBe(0);
      expect((await unsubscribePush(ops, { endpoint: PUSH })).removed).toBe(1);
      for (let i = 0; i < 10; i += 1) await subscribePush(ops, { endpoint: `https://fcm.googleapis.com/fcm/send/d${i}`, keys });
      await expect(subscribePush(ops, { endpoint: "https://fcm.googleapis.com/fcm/send/extra", keys })).rejects.toThrow();
    });

    it("sends nothing when push and email are not set up, and does not send a backlog when they are switched on later", async () => {
      await notify(prisma, { userIds: [ops.id], kind: "daily_digest", title: "t", body: "b", url: "/x", dedupeKey: "n1" });
      expect(await deliverPending()).toMatchObject({ pushSent: 0, emailSent: 0 });
      expect((await prisma.notificationDelivery.findMany()).every((d) => d.status === "SKIPPED")).toBe(true);
      process.env.SMTP_URL = "smtp://localhost:2525";
      process.env.MAIL_FROM = "no-reply@example.org";
      expect(await deliverPending()).toMatchObject({ pushSent: 0, emailSent: 0 });
      expect(sendMail).not.toHaveBeenCalled();
    });

    it("pushes to devices, emails only important messages to people push did not reach, and never both", async () => {
      process.env.VAPID_PUBLIC_KEY = "pub";
      process.env.VAPID_PRIVATE_KEY = "priv";
      process.env.VAPID_SUBJECT = "mailto:ops@example.org";
      process.env.SMTP_URL = "smtp://localhost:2525";
      process.env.MAIL_FROM = "Nirmaan <no-reply@example.org>";
      await subscribePush(ops, { endpoint: PUSH, keys });
      // ops has a device; pm has none; field turned email off.
      await setPreferences(field, { emailEnabled: false, pushEnabled: true });
      await notify(prisma, { userIds: [ops.id, pm.id, field.id], kind: "daily_digest", title: "Hello", body: "Body", url: "/dashboard", dedupeKey: "n2" });
      await notify(prisma, { userIds: [ops.id, pm.id], kind: "field_update_received", title: "Small step", body: "b", url: "/x", dedupeKey: "n2b" });
      const run = await deliverPending();
      // Push: ops got both messages. Email: only pm, only for the important one.
      expect(run).toMatchObject({ pushSent: 2, emailSent: 1 });
      expect(sendNotification).toHaveBeenCalledTimes(2);
      expect(JSON.parse(String((sendNotification.mock.calls[0] as unknown[])[1]))).toMatchObject({ title: "Hello", url: "/dashboard" });
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(sendMail.mock.calls[0])).toContain(pm.email);
      const sent = (sendMail.mock.calls[0] as unknown[])[0] as { html: string; text: string; subject: string };
      expect(sent.subject).toBe("Hello");
      expect(sent.html).toContain("<table");
      expect(sent.text).toContain("Body");
      // A second run does not send again.
      expect(await deliverPending()).toMatchObject({ pushSent: 0, emailSent: 0 });
    });

    it("falls back to email when the browser says the device is gone", async () => {
      process.env.VAPID_PUBLIC_KEY = "pub";
      process.env.VAPID_PRIVATE_KEY = "priv";
      process.env.VAPID_SUBJECT = "mailto:ops@example.org";
      process.env.SMTP_URL = "smtp://localhost:2525";
      process.env.MAIL_FROM = "no-reply@example.org";
      await subscribePush(ops, { endpoint: PUSH, keys });
      sendNotification.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
      await notify(prisma, { userIds: [ops.id], kind: "report_issued", title: "Again", body: "b", url: "/x", dedupeKey: "n3" });
      expect(await deliverPending()).toMatchObject({ pushSent: 0, emailSent: 1 });
      expect((await prisma.pushSubscription.findUnique({ where: { endpoint: PUSH } }))?.revokedAt).not.toBeNull();
    });

    it("does not send old messages", async () => {
      process.env.SMTP_URL = "smtp://localhost:2525";
      process.env.MAIL_FROM = "no-reply@example.org";
      await prisma.notification.create({
        data: { userId: ops.id, kind: "daily_digest", title: "Old", body: "b", url: "/x", dedupeKey: "old", createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
      });
      expect(await deliverPending()).toMatchObject({ considered: 0, emailSent: 0 });
    });

    it("retries a failed email a few times, then stops", async () => {
      process.env.SMTP_URL = "smtp://localhost:2525";
      process.env.MAIL_FROM = "no-reply@example.org";
      sendMail.mockRejectedValue(new Error("smtp down"));
      await notify(prisma, { userIds: [ops.id], kind: "daily_digest", title: "t", body: "b", url: "/x", dedupeKey: "n4" });
      for (let i = 0; i < 5; i += 1) await deliverPending();
      expect(sendMail).toHaveBeenCalledTimes(3);
      expect((await prisma.notificationDelivery.findFirst({ where: { channel: "EMAIL" } }))?.status).toBe("FAILED");
      sendMail.mockResolvedValue({});
    });
  });
});
