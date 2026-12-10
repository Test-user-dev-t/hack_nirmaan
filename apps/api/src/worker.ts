/**
 * Reminders worker: a separate process (and container), never part of the API.
 *   node dist/worker.js          runs daily at REMINDER_CRON (default 07:00) in APP_TIME_ZONE
 *   node dist/worker.js --once   runs today's job once and exits
 */
import cron from "node-cron";
import { prisma } from "@/lib/db";
import { baseLogger, log, newRequestId, withRequestContext } from "@/lib/logger";
import { deliverPending } from "@/modules/notifications/deliver";
import { runReminders } from "@/modules/notifications/reminders";
import { today } from "@/modules/projects/today";

const schedule = process.env.REMINDER_CRON || "0 7 * * *";
const timezone = process.env.APP_TIME_ZONE || "Asia/Kolkata";

/** Each job run gets its own correlation id, exactly as a request does. */
async function runOnce(): Promise<void> {
  await withRequestContext({ requestId: newRequestId() }, async () => {
    const result = await runReminders(today(), (line) => log().debug(line));
    log().info(
      {
        date: result.date,
        digestsWritten: result.written,
        alreadyDone: result.alreadyDone,
        projectsNeedingAttention: result.alerts,
      },
      "reminders complete"
    );
    await deliver();
  });
}

/** Send what the inbox holds by push and email. Cheap when nothing is waiting or nothing is set up. */
async function deliver(): Promise<void> {
  const sent = await deliverPending();
  if (sent.pushSent || sent.emailSent || sent.failed) {
    log().info({ pushSent: sent.pushSent, emailSent: sent.emailSent, failed: sent.failed }, "notifications delivered");
  }
}

if (process.argv.includes("--once")) {
  runOnce()
    .catch((error: unknown) => {
      baseLogger.error({ err: error }, "reminder job failed");
      process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
} else {
  if (!cron.validate(schedule)) throw new Error(`REMINDER_CRON is not a valid cron expression: ${schedule}`);
  const task = cron.schedule(schedule, () => runOnce().catch((error: unknown) => baseLogger.error({ err: error }, "reminder job failed")), {
    timezone,
    noOverlap: true,
  });
  const deliverySchedule = process.env.DELIVERY_CRON || "* * * * *";
  if (!cron.validate(deliverySchedule)) throw new Error(`DELIVERY_CRON is not a valid cron expression: ${deliverySchedule}`);
  const deliveryTask = cron.schedule(deliverySchedule, () => deliver().catch((error: unknown) => baseLogger.error({ err: error }, "notification delivery failed")), {
    timezone,
    noOverlap: true,
  });
  baseLogger.info({ schedule, timezone, deliverySchedule }, "reminders worker started");
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      void task.stop();
      void deliveryTask.stop();
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  }
}
