import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PROJECT, USERS, signIn, type DemoRole } from "./helpers";

const PROJECT_TABS = ["overview", "milestones", "kpis", "progress", "funds", "reports", "team"] as const;

async function collectViolations(page: Page, label: string, blockingFailures: string[]): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("main").waitFor({ state: "visible" });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  for (const violation of results.violations) {
    const impact = violation.impact ?? "unknown";
    const summary = violation.nodes
      .map((n) => `${n.target.join(" ")} :: ${n.failureSummary ?? ""}`)
      .join(" | ");
    console.info(`[a11y:${label}] (${impact}) ${violation.id} (${violation.help}): ${summary}`);
    if (impact === "serious" || impact === "critical") {
      blockingFailures.push(`[${label}] (${impact}) ${violation.id}: ${summary}`);
    }
  }
}

test("login page passes WCAG A/AA serious and critical checks", async ({ page }) => {
  const failures: string[] = [];
  await page.goto("/login");
  await collectViolations(page, "anonymous /login", failures);
  expect(failures, failures.join("\n")).toEqual([]);
});

for (const role of Object.keys(USERS) as DemoRole[]) {
  test(`${role} role pages pass WCAG A/AA serious and critical checks`, async ({ page }) => {
    test.slow();
    const failures: string[] = [];
    await signIn(page, role);

    await page.goto("/dashboard");
    await collectViolations(page, `${role} /dashboard`, failures);

    await page.goto("/projects");
    await collectViolations(page, `${role} /projects`, failures);

    for (const tab of PROJECT_TABS) {
      await page.goto(`${PROJECT}?tab=${tab}`);
      await collectViolations(page, `${role} ${PROJECT}?tab=${tab}`, failures);
    }

    await page.goto(`${PROJECT}?tab=progress`);
    const submissionLink = page.locator(`a[href^="${PROJECT}/submissions/"]`).first();
    const submissionHref = await submissionLink.getAttribute("href");
    expect(submissionHref, "Expected at least one seeded submission link on progress tab").toBeTruthy();
    await page.goto(submissionHref!);
    await collectViolations(page, `${role} submission detail`, failures);

    if (role === "ops") {
      await page.goto("/forbidden");
      await collectViolations(page, `${role} /forbidden`, failures);
    } else {
      await page.goto("/reviews");
      await collectViolations(page, `${role} /reviews`, failures);

      await page.goto("/partners");
      await collectViolations(page, `${role} /partners`, failures);

      await page.goto("/partners/seed-partner-sahyog");
      await collectViolations(page, `${role} /partners/seed-partner-sahyog`, failures);

      await page.goto("/grants/seed-grant-digital-fy26");
      await collectViolations(page, `${role} /grants/seed-grant-digital-fy26`, failures);

      const permittedPage = role === "partnership" ? "/projects/new" : "/reviews/history";
      await page.goto(permittedPage);
      await expect(page).toHaveURL((url) => url.pathname === permittedPage);
      await collectViolations(page, `${role} ${permittedPage}`, failures);
    }

    expect(failures, `Serious/critical a11y violations for ${role}:\n${failures.join("\n")}`).toEqual([]);
  });
}
