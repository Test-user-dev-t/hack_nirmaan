import nodemailer from "nodemailer";
import webpush from "web-push";
import type { NotificationChannel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { appUrl, emailConfig, pushConfig } from "./config";

const MAX_ATTEMPTS = 3;
const LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;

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

async function sendPush(row: Pending, config: NonNullable<ReturnType<typeof pushConfig>>): Promise<"sent" | "failed" | "skipped"> {
  const pref = row.user.notificationPreference;
  if ((pref && !pref.pushEnabled) || row.user.pushSubscriptions.length === 0) {
    await record(row.id, "PUSH", "SKIPPED");
    return "skipped";
  }
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  // Money and names stay out of the push itself: only the title, a short line and where to go.
  const payload = JSON.stringify({ title: row.title, body: row.body, url: row.url, id: row.id });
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
    await record(row.id, "EMAIL", "SKIPPED");
    return "skipped";
  }
  const base = appUrl();
  const text = `${row.body}\n\n${base ? `${base}${row.url}` : "Open the app to see more."}\n\nYou can turn email off in your notification settings.`;
  try {
    await nodemailer.createTransport(config.smtpUrl).sendMail({ from: config.from, to: row.user.email, subject: row.title, text });
    await record(row.id, "EMAIL", "SENT");
    return "sent";
  } catch (error) {
    await record(row.id, "EMAIL", "FAILED", error instanceof Error ? error.message : "email failed");
    return "failed";
  }
}

/**
 * Send what the inbox already holds by push and email, for recent messages not yet sent on a
 * channel. A channel that is not configured is left alone (nothing is marked), so turning it on
 * later sends what is still recent. Run by the worker every minute; safe to run twice.
 */
export async function deliverPending(limit = 200): Promise<DeliveryRun> {
  const push = pushConfig();
  const email = emailConfig();
  const run: DeliveryRun = { considered: 0, pushSent: 0, emailSent: 0, failed: 0 };
  if (!push && !email) return run;
  for (const row of await loadPending(limit)) {
    if (row.user.disabledAt) continue;
    run.considered += 1;
    if (push && !settled(row, "PUSH")) {
      const result = await sendPush(row, push);
      if (result === "sent") run.pushSent += 1;
      if (result === "failed") run.failed += 1;
    }
    if (email && !settled(row, "EMAIL")) {
      const result = await sendEmail(row, email);
      if (result === "sent") run.emailSent += 1;
      if (result === "failed") run.failed += 1;
    }
  }
  return run;
}
