import nodemailer from "nodemailer";
import * as webpush from "web-push";
import type { NotificationChannel } from "@prisma/client";
import { EMAIL_KINDS, IN_APP_NOTIFICATION_KINDS, type NotificationKind } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { renderEmail } from "./email-template";
import { appUrl, emailConfig, pushConfig } from "./config";

const MAX_ATTEMPTS = 3;
// Only fresh messages are sent. A message older than this stays in the inbox, so switching push or
// email on later never sends a backlog, and a long worker outage does not send stale alerts.
const LOOKBACK_MS = 60 * 60 * 1000;

export interface DeliveryRun {
  considered: number;
  pushSent: number;
  emailSent: number;
  failed: number;
}

type Pending = Awaited<ReturnType<typeof loadPending>>[number];

async function loadPending(limit: number) {
  return prisma.notification.findMany({
    where: { createdAt: { gte: new Date(Date.now() - LOOKBACK_MS) } },
    orderBy: { createdAt: "asc" },
    take: limit,
    include: {
      deliveries: true,
      user: {
        select: {
          name: true,
          email: true,
          disabledAt: true,
          notificationPreference: true,
          pushSubscriptions: { where: { revokedAt: null } },
        },
      },
    },
  });
}

/** Has this channel reached a final state for this message (sent, skipped on purpose, or out of attempts)? */
function settled(row: Pending, channel: NotificationChannel): boolean {
  const done = row.deliveries.find((d) => d.channel === channel);
  return !!done && (done.status !== "FAILED" || done.attempts >= MAX_ATTEMPTS);
}

async function record(notificationId: string, channel: NotificationChannel, status: "SENT" | "FAILED" | "SKIPPED", error?: string) {
  await prisma.notificationDelivery.upsert({
    where: { notificationId_channel: { notificationId, channel } },
    create: { notificationId, channel, status, error: error?.slice(0, 300) ?? null },
    update: { status, error: error?.slice(0, 300) ?? null, attempts: { increment: 1 } },
  });
}

/** Mark a channel as deliberately not used for this message, so it is never reconsidered. */
async function skip(row: Pending, channel: NotificationChannel, why: string) {
  await record(row.id, channel, "SKIPPED", why);
}

async function sendPush(row: Pending, config: NonNullable<ReturnType<typeof pushConfig>>): Promise<"sent" | "failed" | "skipped"> {
  const pref = row.user.notificationPreference;
  if ((pref && !pref.pushEnabled) || row.user.pushSubscriptions.length === 0) {
    await record(row.id, "PUSH", "SKIPPED");
    return "skipped";
  }
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  // Money and names stay out of the push itself: only the title, a short line and where to go.
  const payload = JSON.stringify({ title: row.title, body: row.body.split("\n")[0], url: row.url, id: row.id });
  let delivered = 0;
  let lastError = "";
  for (const sub of row.user.pushSubscriptions) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 24 * 60 * 60, timeout: 10_000 });
      delivered += 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // The browser says this device is gone: stop sending to it.
      if (status === 404 || status === 410) {
        await prisma.pushSubscription.update({ where: { id: sub.id }, data: { revokedAt: new Date() } });
      } else {
        lastError = error instanceof Error ? error.message : "push failed";
      }
    }
  }
  if (delivered > 0 || !lastError) {
    await record(row.id, "PUSH", delivered > 0 ? "SENT" : "SKIPPED");
    return delivered > 0 ? "sent" : "skipped";
  }
  await record(row.id, "PUSH", "FAILED", lastError);
  return "failed";
}

async function sendEmail(row: Pending, config: NonNullable<ReturnType<typeof emailConfig>>): Promise<"sent" | "failed" | "skipped"> {
  const pref = row.user.notificationPreference;
  if (pref && !pref.emailEnabled) {
    await skip(row, "EMAIL", "turned off by the person");
    return "skipped";
  }
  const mail = renderEmail({ kind: row.kind, title: row.title, body: row.body, url: row.url, recipientName: row.user.name, appBase: appUrl() });
  try {
    await nodemailer.createTransport(config.smtpUrl).sendMail({ from: config.from, to: row.user.email, ...mail });
    await record(row.id, "EMAIL", "SENT");
    return "sent";
  } catch (error) {
    await record(row.id, "EMAIL", "FAILED", error instanceof Error ? error.message : "email failed");
    return "failed";
  }
}

/**
 * Send what the inbox holds, for fresh messages only.
 * - Push goes to every message when the person has a registered device.
 * - Email goes only for the important kinds, and only when push did not reach the person (no
 *   device, push off, or push failed for good), so nobody gets the same thing twice.
 * - A channel that is not configured is marked skipped, so turning it on later never sends a backlog.
 * Run by the worker every minute; safe to run twice.
 */
export async function deliverPending(limit = 200): Promise<DeliveryRun> {
  const push = pushConfig();
  const email = emailConfig();
  const run: DeliveryRun = { considered: 0, pushSent: 0, emailSent: 0, failed: 0 };
  for (const row of await loadPending(limit)) {
    if (row.user.disabledAt) continue;
    run.considered += 1;

    if (!settled(row, "PUSH")) {
      if (IN_APP_NOTIFICATION_KINDS.some((kind) => kind === row.kind)) {
        await skip(row, "PUSH", "in-app message");
      } else if (!push) {
        await skip(row, "PUSH", "push not set up");
      } else {
        const result = await sendPush(row, push);
        if (result === "sent") run.pushSent += 1;
        if (result === "failed") run.failed += 1;
      }
    }
    if (settled(row, "EMAIL")) continue;

    const pushDelivery = await prisma.notificationDelivery.findUnique({
      where: { notificationId_channel: { notificationId: row.id, channel: "PUSH" } },
    });
    // Wait for push to finish (including its retries) before deciding whether email is needed.
    if (pushDelivery?.status === "FAILED" && pushDelivery.attempts < MAX_ATTEMPTS) continue;
    if (!EMAIL_KINDS.includes(row.kind as NotificationKind)) {
      await skip(row, "EMAIL", "not an email kind");
    } else if (pushDelivery?.status === "SENT") {
      await skip(row, "EMAIL", "reached by push");
    } else if (!email) {
      await skip(row, "EMAIL", "email not set up");
    } else {
      const result = await sendEmail(row, email);
      if (result === "sent") run.emailSent += 1;
      if (result === "failed") run.failed += 1;
    }
  }
  return run;
}
