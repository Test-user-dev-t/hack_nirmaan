/// <reference lib="dom" />

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { JOURNEY_USERS, PROJECT, PROJECT_ID, PROJECT_NAME, signIn, type JourneyRole } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const PHONE = { width: 320, height: 740 };
const PROJECT_TABS = ["overview", "commitments", "milestones", "kpis", "progress", "evidence", "funds", "reports", "history", "team"];

type Screen = readonly [path: string, heading: string | RegExp];
const SCREENS: Record<JourneyRole, Screen[]> = {
  admin: [
    ["/admin/accounts", "Accounts"], ["/admin", "Organisation portfolio oversight"],
    ["/admin/account-requests", "Account requests"], ["/admin/requests", "Change requests"], ["/admin/audit", "Audit log"],
    ["/dashboard", "Dashboard"],
  ],
  partnership: [
    ["/dashboard", "Partnership manager dashboard"], ["/projects", "Project portfolio"],
    ["/projects/new", "Create project & digital handover"],
    ...PROJECT_TABS.map((tab): Screen => [`${PROJECT}?tab=${tab}`, PROJECT_NAME]),
    [`${PROJECT}/submissions`, "Submission history & evidence"], [`${PROJECT}/submissions/evidence`, "Project evidence library"],
    ["/reviews", "Progress review & verification"], ["/reviews/history", "Review history"],
    ["/partners", "CSR partnerships"], ["/partners/seed-partner-sahyog", "Sahyog Foundation"],
    ["/partners/seed-partner-sahyog/report", "Report for Sahyog Foundation"],
    ["/grants/seed-grant-digital-fy26", "Digital Classrooms Grant FY26"], ["/grants/expenses", "Expense checks"],
    ["/requests", "Requests"], ["/tasks", "Tasks"], ["/report-calendar", "Report calendar"],
    ["/calendar", "Calendar"], ["/notifications", "Notification center"], ["/projects/unknown-project", "Page not found"],
  ],
  ops: [
    ["/tasks", "Tasks"], ["/progress", "Operations workspace"],
    [`/progress?projectId=${PROJECT_ID}`, "Submit progress update"],
    ["/field-requests", "Field staff account requests"], ["/calendar", "Calendar"],
  ],
  field: [
    ["/field", /^Hi /], ["/field/tasks", "Tasks"], ["/field/submit", "Submit progress"],
    ["/field/alerts", "Alerts"], ["/field/tasks/seed-task-hadapsar-devices", "Task details"],
    ["/field/tasks/unassigned-task", "Task details"], ["/field/activities/seed-workflow-activity", "Activity details"],
    ["/field/updates/roles-sub-h-1", /^[A-Za-z]+ \d{4}$/],
  ],
  donor: [
    ["/donor", "Funded projects"], [`/donor/projects/${PROJECT_ID}`, PROJECT_NAME], ["/donor/reports", "Issued donor reports"],
  ],
};

test.use({ reducedMotion: "reduce" });

async function audit(page: Page, label: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .options({ resultTypes: ["violations"] })
    .withTags(TAGS)
    .analyze();
  const findings = violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => `${id} (${target.join(" ")}): ${failureSummary ?? ""}`));
  expect.soft(findings, label).toEqual([]);
}

async function auditScreen(page: Page, screen: Screen): Promise<void> {
  const [path, heading] = screen;
  await test.step(path, async () => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL((url) => url.pathname + url.search === path);
    const main = page.getByRole("main");
    await expect(main).toHaveCount(1);
    await expect(main.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(main.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
    const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect.soft(overflows, `${path} should fit the viewport without horizontal page scrolling`).toBe(false);
    await audit(page, path);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} color scheme`, () => {
    test.use({ colorScheme });

    test("sign in", async ({ page }) => {
      await page.setViewportSize(PHONE);
      await auditScreen(page, ["/login", "Sign in to ImpactHub"]);
    });

    for (const role of Object.keys(JOURNEY_USERS) as JourneyRole[]) {
      test(`${role} pages`, async ({ page }) => {
        test.setTimeout(240_000);
        if (role === "field") await page.setViewportSize(PHONE);
        await signIn(page, role);

        for (const screen of SCREENS[role]) await auditScreen(page, screen);

        if (role === "partnership") {
          await page.goto(`${PROJECT}/submissions`);
          const detail = await page.getByRole("table", { name: "Progress updates and supporting evidence" })
            .locator(`a[href^="${PROJECT}/submissions/"]`).first().getAttribute("href");
          expect(detail).toBeTruthy();
          await auditScreen(page, [detail!, / to /]);
        }

        if (role === "donor") {
          await page.goto("/admin/accounts");
          await expect(page).toHaveURL(/\/forbidden$/);
          await expect(page.getByRole("heading", { name: "You do not have access to this page", level: 1 })).toBeVisible();
          await audit(page, "Donor access denied");
          await page.getByRole("link", { name: "Return to your workspace" }).click();
          await expect(page).toHaveURL(/\/donor$/);
        }
      });
    }
  });
}

test("login skip link and validation work from the keyboard", async ({ page }) => {
  await page.goto("/login");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const email = page.getByRole("textbox", { name: "Work email" });
  await expect(email).toBeFocused();
  await expect(email).toHaveCSS("outline-style", "solid");

  await page.getByRole("button", { name: "Sign in to workspace" }).press("Enter");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(/email/i);
  await expect(page.locator("#email-error")).toHaveAttribute("aria-live", "polite");
});

test("admin uses one navigation and its account dialog returns focus", async ({ page }) => {
  await signIn(page, "admin");
  const sidebar = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(sidebar.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/admin");
  await expect(page.getByRole("navigation", { name: "Administration" })).toHaveCount(0);
  const create = page.getByRole("button", { name: "Create account" });
  await create.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Create account" });
  const name = dialog.getByRole("textbox", { name: "Full name" });
  await expect(name).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Create account" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(name).toBeFocused();
  await audit(page, "Admin create account dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(create).toBeFocused();
});

test("staff search and mobile navigation trap and restore focus", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, "partnership");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const search = page.getByRole("button", { name: "Search", exact: true });
  await search.press("Enter");
  const palette = page.getByRole("dialog", { name: "Search and jump" });
  const input = palette.getByRole("combobox");
  await expect(input).toBeFocused();
  await input.fill("Calendar");
  await page.keyboard.press("ArrowDown");
  await expect(palette.getByRole("option", { selected: true })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(palette.getByRole("button", { name: "Close search" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  await audit(page, "Staff search dialog");
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(search).toBeFocused();

  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.press("Enter");
  const navigation = page.getByRole("dialog", { name: "Menu", exact: true });
  await expect(navigation.getByRole("button", { name: "Close menu" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(menu).toBeFocused();
});

test("field controls fit a 320px phone and have 44px touch targets", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, "field");
  await page.goto("/field/submit");
  await expect(page.getByLabel("Reporting period")).toBeVisible();

  const smallControls = await page.locator("header, main, nav").evaluateAll((landmarks) => {
    const controls = new Set(landmarks.flatMap((landmark) =>
      Array.from(landmark.querySelectorAll("a[href], button, input, select, textarea, summary"))));
    return [...controls].flatMap((control) => {
      const target = control.matches("input.sr-only, input[type=checkbox]") ? control.closest("label") ?? control : control;
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height || (box.width >= 44 && box.height >= 44)) return [];
      return [control.getAttribute("aria-label") || control.textContent?.trim() || control.id || control.tagName];
    });
  });
  expect(smallControls).toEqual([]);
});
