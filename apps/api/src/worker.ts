/**
 * Reminders worker: a separate process (and container), never part of the API.
 *   node dist/worker.js          runs daily at REMINDER_CRON (default 07:00) in APP_TIME_ZONE
 *   node dist/worker.js --once   runs today's job once and exits
 */
import cron from "node-cron";
import { prisma } from "@/lib/db";
import { deliverPending } from "@/modules/notifications/deliver";
import { runReminders } from "@/modules/notifications/reminders";
import { today } from "@/modules/projects/today";
import { cleanAbandonedUploads } from "@/modules/storage/cleanup";

const schedule = process.env.REMINDER_CRON || "0 7 * * *";
const timezone = process.env.APP_TIME_ZONE || "Asia/Kolkata";

async function runOnce(): Promise<void> {
  const result = await runReminders(today());
  console.log(
    `Reminders for ${result.date}: ${result.written} digest(s) written, ${result.alreadyDone} already done, ${result.alerts} project(s) need attention.`
  );
  await deliver();
}

/** Send what the inbox holds by push and email. Cheap when nothing is waiting or nothing is set up. */
async function deliver(): Promise<void> {
  const sent = await deliverPending();
  if (sent.pushSent || sent.emailSent || sent.failed) {
    console.log(`Notifications: ${sent.pushSent} push, ${sent.emailSent} email, ${sent.failed} failed.`);
  }
}

async function cleanUploads(): Promise<void> {
  if (!process.env.AZURE_STORAGE_CONNECTION_STRING?.trim()) return;
  const counts = await cleanAbandonedUploads();
  console.log(
    `Upload cleanup: ${counts.checked} checked, ${counts.deleted} deleted, ${counts.expiredWithoutBlob} unused links expired, ${counts.failed} failed.`
  );
  if (counts.failed) throw new Error("Some uploads could not be cleaned up.");
}

if (process.argv.includes("--once")) {
  Promise.allSettled([runOnce(), cleanUploads()])
    .then(([reminders, cleanup]) => {
      if (reminders.status === "rejected") console.error("Reminder job failed:", reminders.reason);
      if (cleanup.status === "rejected") console.error("Upload cleanup failed:", cleanup.reason);
      if (reminders.status === "rejected" || cleanup.status === "rejected") process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
} else {
  if (!cron.validate(schedule)) throw new Error(`REMINDER_CRON is not a valid cron expression: ${schedule}`);
  const task = cron.schedule(schedule, () => runOnce().catch((error: unknown) => console.error("Reminder job failed:", error)), {
    timezone,
    noOverlap: true,
  });
  const deliverySchedule = process.env.DELIVERY_CRON || "* * * * *";
  if (!cron.validate(deliverySchedule)) throw new Error(`DELIVERY_CRON is not a valid cron expression: ${deliverySchedule}`);
  const deliveryTask = cron.schedule(deliverySchedule, () => deliver().catch((error: unknown) => console.error("Notification delivery failed:", error)), {
    timezone,
    noOverlap: true,
  });
  const cleanupTask = cron.schedule("0 * * * *", () => cleanUploads().catch((error: unknown) => console.error("Upload cleanup failed:", error)), {
    noOverlap: true,
  });
  console.log(`Reminders worker started: "${schedule}" (${timezone}); notification delivery: "${deliverySchedule}".`);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      void task.stop();
      void deliveryTask.stop();
      void cleanupTask.stop();
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  }
}
