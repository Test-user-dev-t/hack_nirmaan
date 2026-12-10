import { expect, test } from "@playwright/test";
import { USERS, signIn, signOut, type DemoRole } from "./helpers";

for (const role of Object.keys(USERS) as DemoRole[]) {
  test(`${role} can sign in and out`, async ({ page }) => {
    await signIn(page, role);
    await expect(page.getByText(USERS[role].email)).toBeVisible();
    await signOut(page);
  });
}

const deniedScreens: Record<DemoRole, readonly [path: string, destination: string][]> = {
  admin: [["/field", "/dashboard"], ["/portal", "/dashboard"]],
  partnership: [["/admin", "/forbidden"]],
  ops: [["/admin", "/forbidden"]],
  field: [["/admin", "/forbidden"], ["/portal", "/field"], ["/inbox", "/field"], ["/calendar", "/field"]],
  donor: [["/admin", "/forbidden"], ["/field", "/portal"], ["/ops", "/portal"], ["/programs", "/portal"]],
};

for (const role of Object.keys(USERS) as DemoRole[]) {
  test(`${role} is refused on restricted screens`, async ({ page }) => {
    await signIn(page, role);
    for (const [path, destination] of deniedScreens[role]) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page).toHaveURL(destination);
        const heading = destination === "/forbidden"
          ? "You do not have access to this page"
          : USERS[role].heading;
        await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      });
    }
  });
}

test("a wrong password is refused with a visible message", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(USERS.ops.email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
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
