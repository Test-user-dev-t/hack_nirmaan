import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { PROJECT, PROJECT_NAME, signIn, signOut, submitOpsProgress } from "./helpers";

/* The demo path: ops submits, partnership approves, the dashboard moves, a report is generated. */
test.describe.configure({ mode: "serial" });

async function studentsAchieved(page: Page): Promise<number> {
  await page.goto("/dashboard");
  const card = page.locator("li", { hasText: "Students enrolled" }).filter({ hasText: " of 500 students" }).first();
  const text = await card.innerText();
  const match = /([\d.]+) of 500 students/.exec(text);
  if (!match) throw new Error(`No students figure in: ${text}`);
  return Number(match[1]);
}

test("ops submits, partnership approves, dashboard and report follow", async ({ page }) => {
  await signIn(page, "partnership");
  const before = await studentsAchieved(page);
  await signOut(page);

  // 1. Ops submits progress for this month.
  const notes = `Saturday lab attendance checked. ${randomUUID()}`;
  await signIn(page, "ops");
  await page.goto(`${PROJECT}?tab=progress`);
  const { monthStart, today, submissionUrl } = await submitOpsProgress(page, notes);
  await signOut(page);

  // 2. Partnership opens it from the review queue (split view) and approves it.
  await signIn(page, "partnership");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Review queue" }).click();
  const submissionId = new URL(submissionUrl).pathname.split("/").pop() ?? "";
  await page.locator(`a[href="/reviews?id=${submissionId}"]`).click();
  await expect(page).toHaveURL(new RegExp(`id=${submissionId}`));
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: PROJECT_NAME, level: 2 })).toBeVisible();
  await page.getByLabel(/^Approve/).check();
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Decision saved")).toBeVisible();
  // The decided update leaves the queue; its own page shows the decision.
  await page.goto(submissionUrl);
  await expect(page.getByText("Approved (current)")).toBeVisible();

  // 3. The dashboard counts the approved value.
  await expect.poll(() => studentsAchieved(page)).toBe(before + 10);

  // 4. Generate a donor report for the month and download both files.
  await page.goto(`${PROJECT}?tab=reports`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Period start").fill(monthStart);
  await page.getByLabel("Period end").fill(today);
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(notes, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page).toHaveURL(/\/reports\/[^/?]+$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: /Donor report, version \d+/ })).toBeVisible();

  for (const [format, extension] of [["PDF", ".pdf"], ["Excel", ".xlsx"]] as const) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: new RegExp(`as ${format}$`) }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`^NIR-2026-01-report-.*\\${extension}$`));
    const file = await download.path();
    expect(file).toBeTruthy();
  }
});
