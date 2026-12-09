import { expect, test } from "@playwright/test";
import { PROJECT, PROJECT_NAME, USERS, signIn, signOut, type DemoRole } from "./helpers";

for (const role of Object.keys(USERS) as DemoRole[]) {
  test(`${role} can sign in and out`, async ({ page }) => {
    await signIn(page, role);
    await expect(page.getByRole("heading", { name: { admin: "Accounts", ops: "Tasks", partnership: "Dashboard" }[role] })).toBeVisible();
    await expect(page.locator("aside").first().getByText(USERS[role].email, { exact: true })).toBeVisible();
    await signOut(page);
  });
}

test("a wrong password is refused with a visible message", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(USERS.ops.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("ops does not see the create project button", async ({ page }) => {
  await signIn(page, "ops");
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "New project" })).toHaveCount(0);
  await page.goto("/projects/new");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});

test("admin can inspect projects and partners without operational controls", async ({ page }) => {
  await signIn(page, "admin");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Review history" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Review queue" })).toHaveCount(0);

  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "New project" })).toHaveCount(0);
  await page.goto(PROJECT);
  await expect(page.getByRole("heading", { name: PROJECT_NAME, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Generate donor report" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Log commitment change" })).toHaveCount(0);
  await page.goto(`${PROJECT}?tab=milestones`);
  await expect(page.getByText("Comments and blockers", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add comment" })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/partners");
  await expect(page.getByRole("heading", { name: "CSR partnerships" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New partnership" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create partnership" })).toHaveCount(0);
});

test("partnership sees the create project button", async ({ page }) => {
  await signIn(page, "partnership");
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "New project" })).toBeVisible();
});

test("the sidebar stays mounted while navigating between signed-in pages", async ({ page }) => {
  await signIn(page, "ops");
  const sidebar = page.locator("aside").first();
  await expect(sidebar).toBeVisible();
  await sidebar.evaluate((element) => element.setAttribute("data-persisted-sidebar", "true"));

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator('aside[data-persisted-sidebar="true"]')).toBeVisible();
});

test("a non-member is blocked from a project URL", async ({ page }) => {
  // Ops is not a member of NIR-2026-05 (seeded by db:seed:demo).
  await signIn(page, "ops");
  await page.goto("/projects/demo-project-health");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("Community Health Camps")).toHaveCount(0);
  const api = await page.request.get("/api/projects/demo-project-health");
  expect(api.status()).toBe(403);
});
