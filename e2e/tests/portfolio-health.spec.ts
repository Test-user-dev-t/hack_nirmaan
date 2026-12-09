import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { PortfolioRagResponse } from "@nirman/shared";
import { PROJECT_ID, PROJECT_NAME, USERS, signInViaApi } from "./helpers";

test("filters portfolio health and opens the overdue reasons using the keyboard on a phone", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInViaApi(page.request, baseURL, USERS.ops.email);

  const endpoint = "/api/portfolio/rag";
  const baseline = await page.request.get(endpoint);
  await expect(baseline).toBeOK();
  const data: PortfolioRagResponse = await baseline.json();
  const project = data.projects.find(({ id }) => id === PROJECT_ID);
  if (!project?.donors[0]) throw new Error("Run the demo seed to create a funded project.");

  const dueDate = new Date(`${data.asOf}T00:00:00Z`);
  dueDate.setUTCDate(dueDate.getUTCDate() - 1);
  const title = "Portfolio check sample line item";
  const activities = `/api/projects/${PROJECT_ID}/activities`;
  const created = await page.request.post(`/api/projects/${PROJECT_ID}/milestones/seed-ms-2/activities`, {
    data: { title, dueDate: dueDate.toISOString().slice(0, 10) },
  });
  expect(created.status()).toBe(201);
  const { id }: { id: string } = await created.json();

  try {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Portfolio health" }).click();
    await expect(page.getByRole("heading", { name: "Portfolio health" })).toBeVisible();

    await page.getByLabel("Donor", { exact: true }).selectOption(project.donors[0].id);
    const district = project.districts[0];
    if (district) await page.getByLabel("District", { exact: true }).selectOption(district);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("donor") === project.donors[0]?.id);

    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: project.vertical, exact: true }) });
    const red = card.getByRole("link", { name: /red project/i });
    await red.focus();
    await expect(red).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Red projects" })).toBeVisible();
    await expect(page.getByLabel("Vertical", { exact: true })).toHaveValue(project.vertical);
    const item = page.getByRole("listitem").filter({ hasText: title }).filter({ hasText: "Didn't end on time" });
    await expect(item.last()).toBeVisible();
    await expect(page.getByRole("link", { name: PROJECT_NAME })).toBeVisible();

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations, colorScheme).toEqual([]);
    }
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const pageWidth = await page.locator("html").evaluate((root: { scrollWidth: number }) => root.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(width);
    }
  } finally {
    await expect(await page.request.post(`${activities}/${id}/archive`)).toBeOK();
  }
});
