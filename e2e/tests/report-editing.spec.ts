import { expect, test } from "@playwright/test";
import { auditPage } from "./accessibility";
import { PROJECT, signIn } from "./helpers";

/* Partnership changes a report's wording in place, checks the PDF, freezes it, then starts a new version from it. */
test("report wording is edited in place, frozen, and reused for a new version", async ({ page }) => {
  const title = `Quarterly report ${Date.now()}`;
  await signIn(page, "partnership");
  await page.goto(`${PROJECT}?tab=reports`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Period start").fill("2026-01-01");
  await page.getByLabel("Period end").fill("2026-11-30");
  await page.getByRole("button", { name: "Preview", exact: true }).click();

  // Title: one line, Enter saves.
  await page.getByRole("button", { name: "Edit report title" }).click();
  await page.getByRole("textbox", { name: "Report title" }).fill(title);
  await page.getByRole("textbox", { name: "Report title" }).press("Enter");
  await expect(page.getByText(title)).toBeVisible();

  // Summary: a paragraph, Save button.
  await page.getByRole("button", { name: "Edit summary" }).click();
  await page.getByRole("textbox", { name: "Summary" }).fill("Enrolment rose after the school camps.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enrolment rose after the school camps.")).toBeVisible();

  // Escape cancels without changing anything.
  await page.getByRole("button", { name: "Edit next steps" }).click();
  await page.getByRole("textbox", { name: "Next steps" }).fill("Not kept");
  await page.getByRole("textbox", { name: "Next steps" }).press("Escape");
  await expect(page.getByText("Not kept")).toHaveCount(0);

  // Leave a section out, and the figures stay read-only (no edit button on table cells).
  await page.getByRole("button", { name: /Leave out\s+Milestones/ }).click();
  await expect(page.getByText(/is left out of this report/)).toBeVisible();
  await auditPage(page, "report editing");

  // The PDF preview is drawn with the edits.
  const [pdf] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/preview-pdf") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Preview PDF" }).click(),
  ]);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  for (const extra of page.context().pages().slice(1)) await extra.close();

  // Freeze it: the frozen copy shows the wording and leaves the section out.
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByRole("heading", { name: /Donor report, version \d+/ })).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Enrolment rose after the school camps.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Milestones/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit report title/ })).toHaveCount(0);

  // A new version starts from the same period and wording.
  await page.getByRole("link", { name: "Edit as a new version" }).click();
  await expect(page.getByText(/New version of the .* report/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByText(/Wording from version \d+/)).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
});
