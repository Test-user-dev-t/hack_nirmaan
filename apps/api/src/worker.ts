/**
 * Reminders worker: a separate process (and container), never part of the API.
 *   node dist/worker.js          runs daily at REMINDER_CRON (default 07:00) in APP_TIME_ZONE
 *   node dist/worker.js --once   runs today's job once and exits
 */
import cron from "node-cron";
import { prisma } from "@/lib/db";
import { runReminders } from "@/modules/notifications/reminders";
import { today } from "@/modules/projects/today";

const schedule = process.env.REMINDER_CRON || "0 7 * * *";
const timezone = process.env.APP_TIME_ZONE || "Asia/Kolkata";

async function runOnce(): Promise<void> {
  const result = await runReminders(today());
  console.log(
    `Reminders for ${result.date}: ${result.written} digest(s) written, ${result.alreadyDone} already done, ${result.alerts} project(s) need attention.`
  );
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
  console.log(`Reminders worker started: "${schedule}" (${timezone}).`);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      void task.stop();
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  }
}
