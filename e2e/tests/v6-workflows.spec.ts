import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { auditPage, tabTo } from "./accessibility";
import { PASSWORD, PROJECT, signIn } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

test("admin invites staff, assigns a project, changes access and exports the filtered audit log", async ({ page }) => {
  const name = "V6 project colleague";
  const email = `v6-${randomUUID()}@example.org`;
  await signIn(page, "admin");
  await page.goto("/admin");
  const invite = page.getByRole("button", { name: "Invite person" });
  await tabTo(page, invite);
  await page.keyboard.press("Enter");

  const invitation = page.getByRole("dialog", { name: "Invite someone to Nirmaan" });
  await invitation.getByLabel("Full name").fill(name);
  await invitation.getByLabel("Work email").fill(email);
  await invitation.getByLabel(/Temporary password/).fill(PASSWORD);
  await invitation.getByRole("button", { name: "Create account" }).click();
  await expect(invitation).toBeHidden();

  await page.getByLabel("Search people").fill(email);
  await page.getByLabel("Role", { exact: true }).selectOption("ops");
  await page.getByLabel("Status", { exact: true }).selectOption("active");
  const peopleCards = page.getByRole("list", { name: "People matches" });
  await expect(peopleCards.getByText(email, { exact: true })).toBeVisible();
  await auditPage(page, "admin people at 390 px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto(`${PROJECT}?tab=team`);
  await expect(page.getByRole("heading", { name: /Field coordinators by site/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hadapsar school" })).toBeVisible();
  await page.getByRole("button", { name: "Assign member" }).click();
  const assignment = page.getByRole("dialog", { name: "Assign member" });
  await assignment.getByLabel("Search people").fill(email);
  const options = assignment.getByLabel("Person", { exact: true });
  await expect(options).toBeEnabled();
  const option = options.getByRole("option", { name: `${name} (${email})` });
  await expect(option).toHaveCount(1);
  const value = await option.getAttribute("value");
  expect(value).toBeTruthy();
  await options.selectOption(value!);
  await auditPage(page, "team assignment at 390 px");
  await assignment.getByRole("button", { name: "Add to project" }).click();
  await expect(page.getByRole("region", { name: /Operations manager/i }).getByText(email)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/admin");
  await page.getByLabel("Search people").fill(email);
  await page.getByRole("button", { name: `View projects for ${name}` }).click();
  const projects = page.getByRole("dialog", { name: `Projects · ${name}` });
  await expect(projects.getByRole("link", { name: /Digital Learning Centres/ })).toHaveAttribute("href", `${PROJECT}?tab=team`);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Change role" }).click();
  const change = page.getByRole("dialog", { name: `Change role · ${name}` });
  await change.getByLabel("New role").selectOption("partnership");
  await change.getByRole("button", { name: "Save role" }).click();
  await expect(peopleCards.getByText("Partnership manager", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Disable", exact: true }).click();
  const disable = page.getByRole("dialog", { name: `Disable account · ${name}` });
  await expect(disable.getByRole("button", { name: "Disable account" })).toBeDisabled();
  await disable.getByLabel("Reason for disabling").fill("Temporary project assignment ended.");
  await disable.getByRole("button", { name: "Disable account" }).click();
  await expect(peopleCards.getByText(/Temporary project assignment ended/)).toBeVisible();

  await page.getByRole("tab", { name: "Audit", exact: true }).click();
  await page.getByLabel("Action", { exact: true }).fill("disable");
  await page.getByLabel("Entity ID", { exact: true }).fill(value!);
  await page.getByRole("button", { name: "Apply filters" }).click();
  const exportLink = page.getByRole("link", { name: "Export filtered CSV" });
  await expect(exportLink).toHaveAttribute("href", /action=disable/);
  await page.getByRole("button", { name: "Inspect diff" }).click();
  const changeDetails = page.getByRole("dialog", { name: "Audit: user · disable" });
  await expect(changeDetails.getByLabel("After changes")).toContainText("Temporary project assignment ended.");
  await auditPage(page, "audit detail at 390 px");
  await page.keyboard.press("Escape");
  const downloadEvent = page.waitForEvent("download");
  await exportLink.click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("audit-log.csv");
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain(email);
  expect(csv).not.toContain("former.ops@nirman.org");
});

test("operations inbox opens an alert for the right project and marks it read", async ({ page }) => {
  await signIn(page, "field");
  const raised = await page.request.post("/api/field/blockers", { data: { body: "V6 test: a delivery needs coordination." } });
  expect(raised.status()).toBe(201);
  await page.context().clearCookies();
  await signIn(page, "ops");
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Alerts feed" }).click();
  const alert = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "A blocker was raised" }) }).first();
  await expect(alert.getByRole("link")).toHaveAttribute("href", PROJECT);
  await auditPage(page, "action inbox at 390 px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const markRead = alert.getByRole("button", { name: "Mark read: A blocker was raised" });
  await tabTo(page, markRead);
  await page.keyboard.press("Enter");
  await expect(alert.getByText("Unread", { exact: true })).toHaveCount(0);
});

test("calendar shows a dated activity in the project’s agenda and mobile month", async ({ page }) => {
  await signIn(page, "admin");
  const schedule = await page.request.get("/api/notifications/calendar");
  expect(schedule.ok()).toBeTruthy();
  const { today } = await schedule.json() as { today: string };
  const title = `V6 equipment visit ${Date.now()}`;
  const created = await page.request.post(`/api${PROJECT}/milestones/seed-ms-2/activities`, { data: { title, dueDate: today } });
  expect(created.status()).toBe(201);

  await page.goto("/calendar");
  await page.getByLabel("Project", { exact: true }).selectOption("seed-project-nir-2026-01");
  await page.getByLabel("Event type").selectOption("activity");
  await expect(page.getByRole("link", { name: title })).toHaveAttribute("href", `${PROJECT}?tab=milestones`);
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await auditPage(page, "filtered calendar at 390 px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
