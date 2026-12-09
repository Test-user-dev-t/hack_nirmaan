import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { PROJECT, PROJECT_NAME, signIn, signOut, submitOpsProgress } from "./helpers";

/* The demo path from an Operations progress update to a donor report. */
test.describe.configure({ mode: "serial" });

async function studentsAchieved(page: Page): Promise<number> {
  await page.goto("/dashboard");
  const card = page.locator("li", { hasText: "Students enrolled" }).filter({ hasText: " of 500 students" }).first();
  const text = await card.innerText();
  const match = /([\d.]+) of 500 students/.exec(text);
  if (!match) throw new Error(`No students figure in: ${text}`);
  return Number(match[1]);
}

test("Operations submits progress and Partnerships accepts it for a donor report", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, "partnership");
  const before = await studentsAchieved(page);
  await signOut(page);

  // 1. Ops submits progress for this month.
  const notes = `Saturday lab attendance checked. ${randomUUID()}`;
  await signIn(page, "ops");
  await page.goto(`${PROJECT}?tab=progress`);
  const { monthStart, today, submissionUrl } = await submitOpsProgress(page, notes);
  await signOut(page);

  // 2. Partnerships accepts the update from the review queue.
  await signIn(page, "partnership");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Review queue" }).click();
  const submissionId = new URL(submissionUrl).pathname.split("/").pop() ?? "";
  await page.locator(`a[href="/reviews?id=${submissionId}"]`).click();
  await expect(page).toHaveURL(new RegExp(`id=${submissionId}`));
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: PROJECT_NAME, level: 2 })).toBeVisible();
  await page.getByLabel(/^Accept for donor report/).check();
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Decision saved")).toBeVisible();
  // The decided update leaves the queue; its own page shows the decision.
  await page.goto(submissionUrl);
  await expect(page.getByText("Approved (current)")).toBeVisible();

  // 3. The dashboard counts the approved value.
  await expect.poll(() => studentsAchieved(page)).toBe(before + 10);

  // R4 supplies these endpoints. Keep checking the full progress journey when testing before R4 merges.
  const workflow = await page.request.get(`/api${PROJECT}/reports/workflow`);
  if (workflow.status() === 404) return;
  await expect(workflow).toBeOK();

  // 4. Operations drafts from the accepted progress and submits the draft.
  await signOut(page);
  await signIn(page, "ops");
  await page.goto(`${PROJECT}?tab=reports`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Period start").fill(monthStart);
  await page.getByLabel("Period end").fill(today);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("heading", { name: /Donor report, version \d+/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(notes, { exact: true })).toBeVisible();
  const draftId = new URL(page.url()).pathname.split("/").at(-1);
  expect(draftId).toBeTruthy();
  expect((await page.request.post(`/api/reports/${draftId}/finalise`, { data: {} })).status()).toBe(403);
  await page.getByRole("button", { name: "Submit to Partnerships" }).click();
  await expect(page.getByText("Submitted to Partnerships", { exact: true })).toBeVisible();
  const submittedUrl = new URL(page.url()).pathname;
  expect(submittedUrl).not.toContain(draftId);

  // 5. Partnerships finalises, downloads and marks the report sent.
  await signOut(page);
  await signIn(page, "partnership");
  await page.goto(submittedUrl);
  await page.getByRole("button", { name: "Finalise report" }).click();
  await expect(page.getByRole("button", { name: "Mark sent to donor" })).toBeVisible();

  for (const [format, extension] of [["PDF", ".pdf"], ["Excel", ".xlsx"]] as const) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: new RegExp(`as ${format}$`) }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`^NIR-2026-01-report-.*\\${extension}$`));
    const file = await download.path();
    expect(file).toBeTruthy();
  }
  const sentAt = await page.evaluate(() => {
    const local = new Date(Date.now() - 60_000);
    local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
    return local.toISOString().slice(0, 16);
  });
  await page.getByLabel("Sent at (local time)").fill(sentAt);
  await page.getByRole("button", { name: "Mark sent to donor" }).click();
  await expect(page.getByText("Sent to donor", { exact: true })).toBeVisible();
});
