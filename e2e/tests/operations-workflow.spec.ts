import { randomUUID } from "node:crypto";
import { expect, request, test, type Locator, type Page } from "@playwright/test";
import type { FieldToday } from "@nirman/shared";
import { auditPage, tabTo } from "./accessibility";
import { PASSWORD, PROJECT, USERS, signIn, type DemoRole } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

const projectApi = `/api${PROJECT}`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDioAAAAASUVORK5CYII=", "base64");

async function asRole(page: Page, role: DemoRole) {
  const client = await request.newContext({ baseURL: new URL(page.url()).origin });
  const response = await client.post("/api/auth/sign-in/email", {
    headers: { Origin: new URL(page.url()).origin },
    data: { email: USERS[role].email, password: PASSWORD },
  });
  expect(response.status()).toBe(200);
  return client;
}

async function activate(page: Page, button: Locator) {
  await tabTo(page, button);
  await page.keyboard.press("Enter");
}

async function fitsPhone(page: Page) {
  expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(390);
}

test("operations triages field work from the mobile queue", async ({ page }) => {
  await signIn(page, "ops");
  const field = await asRole(page, "field");
  const marker = `Projector repair ${randomUUID().slice(0, 8)}`;
  const blocker = await field.post("/api/field/blockers", { data: { body: marker } });
  expect(blocker.status()).toBe(201);
  const today: FieldToday = await (await field.get("/api/field/today")).json();
  const month = today.months[0]!;
  const update = await field.post("/api/field/submissions", { data: {
    siteId: today.site.id, periodStart: month.start, periodEnd: month.end, notes: marker,
    activities: [{ activityId: today.activities[0]!.id, outcome: "done" }], values: [], expenses: [], evidence: [],
  } });
  expect(update.status()).toBe(201);
  const { id }: { id: string } = await update.json();
  await field.dispose();

  await page.goto("/ops");
  await fitsPhone(page);
  const checks = page.getByRole("listitem").filter({ hasText: today.site.name })
    .filter({ has: page.getByRole("button", { name: "Inspect & check" }) });
  const inspect = checks.last().getByRole("button", { name: "Inspect & check" });
  await activate(page, inspect);
  const drawer = page.getByRole("dialog", { name: /^First check/ });
  await expect(drawer.getByText(marker)).toBeVisible();
  await expect(drawer.getByRole("radio", { name: "Pass first check" })).not.toBeChecked();
  await auditPage(page, "operations first-check drawer at 390 px");
  await drawer.getByRole("radio", { name: "Pass first check" }).check();
  await drawer.getByRole("button", { name: "Save check" }).click();
  await expect(drawer).toBeHidden();
  await expect.poll(async () => (await page.request.get("/api/checks/queue").then((r) => r.json())).queue
    .some((row: { submissionId: string }) => row.submissionId === id)).toBe(false);

  await activate(page, page.getByRole("button", { name: /^Field blockers/ }));
  const row = page.getByRole("listitem").filter({ hasText: marker });
  await expect(row).toBeVisible();
  await auditPage(page, "operations field blockers at 390 px");
  await row.getByRole("button", { name: "Resolve blocker" }).click();
  await expect(page.getByText("Blocker resolved", { exact: true })).toBeVisible();

  await activate(page, page.getByRole("button", { name: /^Overdue work/ }));
  await expect(page.getByRole("heading", { name: "Overdue milestones and activities" })).toBeVisible();
  await page.getByRole("link", { name: /^Open milestone/ }).first().click();
  await expect(page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Plan" }))
    .toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Milestones" })).toBeVisible();
  await fitsPhone(page);
  await auditPage(page, "project plan at 390 px");

  await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "What changed since last week" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open blockers" })).toBeVisible();

  const siteName = `Training centre ${randomUUID().slice(0, 8)}`;
  const sitesPath = "/api/projects/demo-project-skilling/sites";
  const site = await page.request.post(sitesPath, { data: { name: siteName } });
  expect(site.status()).toBe(201);
  const { id: siteId }: { id: string } = await site.json();
  await page.goto("/ops");
  await activate(page, page.getByRole("button", { name: /^Unassigned sites/ }));
  await activate(page, page.getByRole("button", { name: `Assign coordinator · ${siteName}` }));
  const assignment = page.getByRole("dialog", { name: `Assign coordinator · ${siteName}` });
  await assignment.getByLabel("Find a coordinator by name or email").fill(USERS.field.email);
  const person = assignment.getByRole("combobox", { name: "Field coordinator" });
  const option = person.getByRole("option", { name: /field\.hadapsar@nirman\.org/ });
  await person.selectOption((await option.getAttribute("value"))!);
  await auditPage(page, "operations coordinator assignment at 390 px");
  await assignment.getByRole("button", { name: "Assign coordinator" }).click();
  await expect(assignment).toBeHidden();
  const updated = await page.request.get(sitesPath);
  const { sites } = await updated.json();
  expect(sites.find((row: { id: string }) => row.id === siteId)?.coordinators).toHaveLength(1);
});

test("operations restores a draft, explains a lower total and uploads a consented photo", async ({ page }) => {
  await signIn(page, "ops");
  await page.goto(`${PROJECT}?tab=progress`);
  await page.waitForLoadState("networkidle");
  const today = (await page.getByLabel("Period end").getAttribute("max"))!;
  await page.getByLabel("Period start").fill(`${today.slice(0, 8)}01`);
  await page.getByLabel("Period end").fill(today);
  await expect(page.getByText(/Draft saved on this device/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Draft restored")).toBeVisible();
  await expect(page.getByLabel("Period end")).toHaveValue(today);

  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  const value = page.getByLabel("Students enrolled, Hadapsar school");
  await value.fill("0");
  await expect(page.getByText(/Warning: this is lower/)).toBeVisible();
  await next.click();
  const reason = page.getByLabel("Why is it lower?");
  await expect(reason).toBeFocused();
  await reason.fill("Removed duplicate totals from the paper registers.");
  await auditPage(page, "project progress figures at 390 px");
  await next.click();
  await next.click();
  await page.getByLabel(/^Add photos/).setInputFiles({ name: "classroom.png", mimeType: "image/png", buffer: png });
  const consent = page.getByRole("switch", { name: "Consent to use in reports" });
  await expect(consent).not.toBeChecked();
  await tabTo(page, consent);
  await page.keyboard.press("Space");
  await expect(consent).toBeChecked();
  await auditPage(page, "project photo consent at 390 px");
  await next.click();
  await page.getByRole("button", { name: "Submit progress" }).click();
  await expect(page).toHaveURL(/\/submissions\//);
  await expect(page.getByText("classroom.png", { exact: true })).toBeVisible();
  await fitsPhone(page);
});

test("operations records a bill and responds to finance with a new expense", async ({ page }) => {
  await signIn(page, "ops");
  await page.goto(`${PROJECT}?tab=funds`);
  await fitsPhone(page);
  await activate(page, page.getByRole("button", { name: "Record expense", exact: true }));
  const drawer = page.getByRole("dialog", { name: "Record project expense" });
  const description = `Projector freight ${randomUUID().slice(0, 8)}`;
  await drawer.getByLabel("Category").selectOption({ label: "Travel" });
  await drawer.getByLabel("Amount spent").fill("120");
  await drawer.getByLabel("Date spent").fill("2026-05-03");
  await drawer.getByLabel("What was it for?").fill(description);
  await drawer.getByLabel("Receipt or bill (optional)").setInputFiles({ name: "bill.png", mimeType: "image/png", buffer: png });
  await auditPage(page, "record expense drawer at 390 px");
  const saving = page.waitForResponse((response) => response.request().method() === "POST" &&
    new URL(response.url()).pathname === `${projectApi}/money/expenses`);
  await drawer.getByRole("button", { name: "Record expense" }).click();
  const saved = await saving;
  expect(saved.status()).toBe(201);
  const { id }: { id: string } = await saved.json();
  await page.goto(`${PROJECT}?tab=funds`);
  const original = page.locator(`#expense-${id}`);
  await expect(original.getByText("Waiting for bill check")).toBeVisible();
  const bill = await page.request.get(`${projectApi}/money/expenses/${id}/bill`);
  expect(bill.status()).toBe(200);
  expect(await bill.body()).toEqual(png);

  const checker = await asRole(page, "partnership");
  const query = await checker.post(`${projectApi}/money/expenses/${id}/checks`, { data: { decision: "QUERIED", note: "Use the amount on the freight bill." } });
  expect(query.status()).toBe(201);
  await checker.dispose();

  await page.goto("/ops");
  await page.getByRole("button", { name: /^Queried expenses/ }).click();
  await page.getByRole("link", { name: `Open expense · ${description}` }).click();
  await expect(original.getByText("Finance asked for changes")).toBeVisible();
  await original.getByRole("button", { name: /^Respond with a correction/ }).click();
  await original.getByLabel("Amount spent").fill("125");
  const correcting = page.waitForResponse((response) => response.request().method() === "POST" &&
    new URL(response.url()).pathname === `${projectApi}/money/expenses`);
  await original.getByRole("button", { name: "Save correction" }).click();
  const corrected = await correcting;
  expect(corrected.status()).toBe(201);
  const replacement = await corrected.json() as { id: string };
  await page.goto(`${PROJECT}?tab=funds`);
  await expect(original.getByText(/Replaced by a correction/)).toBeVisible();
  await expect(page.locator(`#expense-${replacement.id}`).getByText("Waiting for bill check")).toBeVisible();
  await auditPage(page, "project expense history at 390 px");
});
