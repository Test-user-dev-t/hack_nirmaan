import { expect, test } from "@playwright/test";
import { auditPage } from "./accessibility";
import { PROJECT, signIn, STAFF_ROLES } from "./helpers";

const PROJECT_TABS = ["overview", "milestones", "kpis", "progress", "funds", "reports", "team"] as const;

test.use({ reducedMotion: "reduce" });

test("login page passes WCAG 2.1 A/AA checks", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await auditPage(page, "/login");
});

for (const role of STAFF_ROLES) {
  test(`${role} existing screens pass WCAG 2.1 A/AA checks`, async ({ page }) => {
    await signIn(page, role);
    const routes = [
      "/dashboard",
      "/projects",
      ...PROJECT_TABS.map((tab) => `${PROJECT}?tab=${tab}`),
      ...(role === "ops"
        ? ["/forbidden"]
        : ["/reviews", "/partners", "/partners/seed-partner-sahyog", "/grants/seed-grant-digital-fy26", "/projects/new"]),
    ];

    for (const route of routes) {
      await page.goto(route);
      await expect(page).toHaveURL(route);
      await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
      await auditPage(page, `${role} ${route}`);
    }

    await page.goto(`${PROJECT}?tab=progress`);
    const submissionLink = page.locator(`a[href^="${PROJECT}/submissions/"]`).first();
    const submissionHref = await submissionLink.getAttribute("href");
    expect(submissionHref, "Expected a seeded submission link on the progress tab").toBeTruthy();
    await page.goto(submissionHref!);
    await expect(page).toHaveURL(submissionHref!);
    await auditPage(page, `${role} submission detail`);
  });
}
