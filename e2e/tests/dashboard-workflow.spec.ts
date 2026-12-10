import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { auditPage, tabTo } from "./accessibility";
import { signIn, USERS } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("partnership opens a specific review from Your work", async ({ page }) => {
  await signIn(page, "partnership");
  const work = page.getByRole("region", { name: "Your work" });
  const review = work.getByRole("link", { name: /^Review update for / }).first();
  const href = await review.getAttribute("href");
  expect(href).toMatch(/^\/reviews\?id=.+/);

  const navigation = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(navigation.getByRole("group", { name: "My work" })).toBeVisible();
  await expect(navigation.getByRole("link", { name: /^Review queue \d+ waiting$/ })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Administration" })).toHaveCount(0);
  await auditPage(page, "partnership dashboard");

  await tabTo(page, review);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(href!);
  await expect(page.getByRole("heading", { name: "Review queue" })).toBeVisible();
  await expect(navigation.getByRole("link", { name: /^Review queue/ })).toHaveAttribute("aria-current", "page");
});

test("operations uses the dashboard, a first check and the menu by keyboard at 390 px", async ({ page, browser, baseURL }) => {
  const fieldPage = await browser.newPage({ baseURL });
  let submissionId: string;
  try {
    await signIn(fieldPage, "field");
    const date = new Date().toISOString().slice(0, 10);
    const response = await fieldPage.request.post("/api/field/submissions", { data: {
      siteId: "seed-site-hadapsar",
      periodStart: `${date.slice(0, 8)}01`,
      periodEnd: date,
      values: [{ kpiId: "seed-kpi-students", value: "499" }],
      activities: [], expenses: [], evidence: [],
      notes: "Dashboard first-check test update",
      clientId: randomUUID(),
    } });
    expect(response.ok(), await response.text()).toBe(true);
    ({ id: submissionId } = await response.json());
  } finally {
    await fieldPage.close();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "ops");
  await expect(page.getByTestId("user-role-badge")).toHaveText("Operations Manager");
  await expect(page.getByRole("table", { name: "Projects and their status" })).toHaveCount(0);

  const bottomBar = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bottomBar.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  const more = bottomBar.getByRole("button", { name: "More" });
  await tabTo(page, more);
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("group", { name: "Projects" }).getByRole("link", { name: /^Operations/ })).toBeVisible();
  await expect(menu.getByRole("group", { name: "Funders" })).toHaveCount(0);
  await auditPage(page, "390 px operations menu");
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();

  const work = page.getByRole("region", { name: "Your work" });
  const check = work.getByRole("button", { name: /^Check field update for / }).first();
  await tabTo(page, check);
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: /^Check field update/ });
  const evidence = drawer.getByRole("link", { name: "Open full update and evidence" });
  await expect(evidence).toHaveAttribute("href", new RegExp(`/submissions/${submissionId}$`));
  await expect(drawer.getByRole("radio", { name: "Pass to final review" })).not.toBeChecked();
  await auditPage(page, "390 px operations first-check drawer");
  await page.keyboard.press("Escape");
  await expect(check).toBeFocused();

  await auditPage(page, "390 px operations dashboard");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.keyboard.press("Enter");
  await drawer.getByRole("radio", { name: "Request changes" }).check();
  await drawer.getByLabel("Note (required)").fill("Please check the enrolment figures against the register.");
  await drawer.getByRole("button", { name: "Save first check" }).click();
  await expect(page.getByText("Update returned for changes.")).toBeVisible();
  await expect(check).toHaveCount(0);
});

test("admin retains identity and labelled navigation when collapsed", async ({ page }) => {
  await signIn(page, "admin");
  await expect(page.getByText(USERS.admin.email)).toBeVisible();
  await expect(page.getByTestId("user-role-badge")).toHaveText("System Admin");
  await expect(page.getByText("Projects needing attention", { exact: true })).toBeVisible();

  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  await collapse.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(navigation.getByRole("link", { name: "Administration" })).toBeVisible();
  await auditPage(page, "admin dashboard with collapsed sidebar");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  await auditPage(page, "dark admin dashboard with collapsed sidebar");
  await navigation.getByRole("link", { name: "Administration" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(navigation.getByRole("link", { name: "Administration" })).toHaveAttribute("aria-current", "page");
});
