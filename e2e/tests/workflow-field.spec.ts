import { expect, test, type Page } from "@playwright/test";
import { auditPage } from "./accessibility";
import { PASSWORD, signIn } from "./helpers";

// Run the field writes after the seeded screen checks. These tests create real staff notifications.
const photo = {
  name: "site.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVbsAAAAASUVORK5CYII=", "base64"),
};

async function continueUpdate(page: Page) {
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

test.use({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });

test("field drafts retain photos offline and send exactly once after reopening online", async ({ page, context }) => {
  const notes = `Offline field update ${Date.now()}`;
  await signIn(page, "field");
  await expect(page.getByRole("heading", { name: "Due this week" })).toBeVisible();
  // Earlier specs may have sent or returned this site's latest update, so accept any status label.
  await expect(page.getByText(/^(Approved|Waiting for review|Changes asked for)$/).first()).toBeVisible();
  await auditPage(page, "field Today at 360 px");

  await page.getByRole("button", { name: "Send update", exact: true }).click();
  await expect(page.getByText(/Last approved:/).first()).toBeVisible();
  await continueUpdate(page);
  const activity = page.getByRole("group", { name: "Run Saturday computer lab sessions" });
  await activity.getByText("Partly done", { exact: true }).click();
  await activity.getByLabel("What happened? (required)").fill("One session was postponed.");
  await continueUpdate(page);
  await page.getByLabel("Notes (optional)").fill(notes);
  await continueUpdate(page);

  // Fail one direct PUT and let the retry use real Azurite.
  await page.route("**/devstoreaccount1/**", async (route) => {
    if (route.request().method() === "PUT") await route.abort("failed");
    else await route.continue();
  }, { times: 1 });
  await page.getByLabel("Choose photo").setInputFiles(photo);
  await expect(page.getByText("Upload failed")).toBeVisible();
  await page.getByRole("button", { name: "Retry upload" }).click();
  await expect(page.getByText("Uploaded", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: /Consent to share in reports/ }).check();

  await context.setOffline(true);
  await expect(page.getByText("You’re offline")).toBeVisible();
  await page.getByLabel("Choose photo").setInputFiles({ ...photo, name: "offline.png" });
  await expect(page.getByText("Ready to upload")).toBeVisible();
  await auditPage(page, "field photo step at 360 px");
  await continueUpdate(page);
  await expect(page.getByRole("heading", { name: "Review update" })).toBeFocused();
  await expect(page.getByText("offline.png · Private to staff")).toBeVisible();
  await page.getByRole("button", { name: "Send when online" }).click();
  await expect(page.getByText("Will send when online")).toBeVisible();

  await page.close();
  await context.setOffline(false);
  const reopened = await context.newPage();
  const sent = reopened.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/field/submissions" && response.request().method() === "POST");
  await reopened.goto("/field");
  const response = await sent;
  expect(response.status()).toBe(201);
  const payload = response.request().postDataJSON();
  expect(payload.evidence).toEqual([
    expect.objectContaining({ fileName: "site.png", consentForReports: true }),
    expect.objectContaining({ fileName: "offline.png", consentForReports: false }),
  ]);
  expect((await reopened.request.post("/api/field/submissions", { data: payload })).status()).toBe(200);
  await expect(reopened.getByRole("heading", { name: "My updates" })).toBeVisible();
  await expect(reopened.getByText(notes, { exact: true })).toHaveCount(1);
  await expect(reopened.getByText("Waiting for review").first()).toBeVisible();
  await auditPage(reopened, "field sent history at 360 px");
  expect(await reopened.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("field coordinator corrects a returned update and raises a blocker with a private photo", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("field.wagholi@nirman.org");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Wagholi school", level: 1 })).toBeVisible();

  const returned = page.getByRole("button", { name: "Correct update", exact: true });
  await expect(page.getByText(/Please add a photo of the parents/)).toBeVisible();
  await returned.click();
  await expect(page.getByText(/Please add a photo of the parents/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Month" })).toBeDisabled();
  await continueUpdate(page);
  await continueUpdate(page);
  const correction = `Corrected Wagholi update ${Date.now()}`;
  await page.getByLabel("Notes (optional)").fill(correction);
  await continueUpdate(page);
  await page.getByLabel("Choose photo").setInputFiles(photo);
  await continueUpdate(page);
  await auditPage(page, "field correction review at 360 px");
  await page.getByRole("button", { name: "Send correction" }).click();
  await expect(page.getByText(correction, { exact: true })).toBeVisible();
  await expect(page.getByText("Correction sent", { exact: true })).toBeVisible();

  await page.getByRole("navigation", { name: "Field sections" }).getByRole("button", { name: "Blockers" }).click();
  const blocker = `Projector needs a replacement cable ${Date.now()}`;
  await page.getByLabel("What is stuck?").fill(blocker);
  await page.getByLabel("Choose photo").setInputFiles(photo);
  await page.getByRole("button", { name: "Send blocker" }).click();
  const card = page.getByRole("listitem").filter({ hasText: blocker });
  await expect(card.getByText("Open", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "View photo" }).click();
  const drawer = page.getByRole("dialog", { name: "Blocker photo" });
  const image = drawer.getByRole("img", { name: "Photo attached to this blocker" });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  await auditPage(page, "field blocker photo drawer at 360 px");
});
