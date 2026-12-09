/**
 * Reminders worker: a separate process (and container), never part of the API.
 *   node dist/worker.js          runs daily at REMINDER_CRON (default 07:00) in APP_TIME_ZONE
 *   node dist/worker.js --once   runs today's job once and exits
 */
import cron from "node-cron";
import { prisma } from "@/lib/db";
import { deliverPending } from "@/modules/notifications/deliver";
import { runReportReminders } from "@/modules/notifications/report-reminders";
import { runReminders } from "@/modules/notifications/reminders";
import { today } from "@/modules/projects/today";

const schedule = process.env.REMINDER_CRON || "0 7 * * *";
const timezone = process.env.APP_TIME_ZONE || "Asia/Kolkata";

async function runOnce(): Promise<void> {
  const date = today();
  const result = await runReminders(date);
  const reportReminders = await runReportReminders(date);
  console.log(
    `Reminders for ${result.date}: ${result.written} digest(s) written, ${result.alreadyDone} already done, ${result.alerts} project(s) need attention, ${reportReminders} report reminder(s) written.`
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

if (process.argv.includes("--once")) {
  runOnce()
    .catch((error: unknown) => {
      console.error("Reminder job failed:", error);
      process.exitCode = 1;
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
  console.log(`Reminders worker started: "${schedule}" (${timezone}); notification delivery: "${deliverySchedule}".`);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      void task.stop();
      void deliveryTask.stop();
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  }
}
