import { expect, test } from "@playwright/test";
import { USERS, signIn, signOut, type DemoRole } from "./helpers";

for (const role of Object.keys(USERS) as DemoRole[]) {
  test(`${role} can sign in and out`, async ({ page }) => {
    await signIn(page, role);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText(USERS[role].email)).toBeVisible();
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

test("partnership sees the create project button", async ({ page }) => {
  await signIn(page, "partnership");
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "New project" })).toBeVisible();
});

test("admin can open a project for oversight but cannot start operational work", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "New project" })).toHaveCount(0);

  const project = "/api/projects/demo-project-health";
  expect((await page.request.get(project)).status()).toBe(200);
  expect((await page.request.get(`${project}/money`)).status()).toBe(200);
  const denied = await page.request.post(`${project}/submissions`, { data: {} });
  expect(denied.status()).toBe(403);
  expect(await denied.json()).toMatchObject({ error: { code: "forbidden" } });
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
  await expect(page).toHaveURL(/\/forbidden$/);
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await expect(page.getByText("Community Health Camps")).toHaveCount(0);
  const api = await page.request.get("/api/projects/demo-project-health");
  expect(api.status()).toBe(403);
});
