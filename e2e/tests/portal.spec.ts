import { expect, test, type Locator, type Page } from "@playwright/test";
import { auditPage, tabTo } from "./accessibility";
import { signIn } from "./helpers";

const project = "demo-project-skilling";
const partner = "roles-partner-lakshya";

async function activate(page: Page, target: Locator) {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}

async function expectMobileWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
}

test("funder reads an issued report, acknowledges it and follows a reply at 390 px", async ({ page, browser }) => {
  const staffContext = await browser.newContext();
  try {
    const staff = await staffContext.newPage();
    await signIn(staff, "partnership");
    const title = `Youth employment progress ${Date.now()}`;
    const created = await staff.request.post(`/api/projects/${project}/reports`, {
      data: {
        periodStart: "2026-01-01", periodEnd: "2026-11-30",
        edits: { title, summary: "Verified progress from the training programme." },
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const { id } = await created.json() as { id: string };
    const reportApi = `/api/reports/${id}`;
    const issued = await staff.request.post(`${reportApi}/issue`, { data: {} });
    expect(issued.ok(), await issued.text()).toBeTruthy();

    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, "donor");
    const attention = page.getByRole("region", { name: "For your attention" });
    const reviewLink = page.getByRole("link", { name: /Review report/ }).and(page.locator(`[href="/portal/reports/${id}"]`));
    await expect(attention.getByRole("listitem").filter({ has: reviewLink }).getByText("Acknowledgement needed")).toBeVisible();
    await auditPage(page, "funder home with actions");
    await expectMobileWidth(page);

    await activate(page, reviewLink);
    await expect(page).toHaveURL(`/portal/reports/${id}`);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Verified progress from the training programme.")).toBeVisible();
    await expect(page.getByText(/₹|\bINR\b|Funds received and spent|Spending by category/)).toHaveCount(0);
    await auditPage(page, "funder report reader");
    await expectMobileWidth(page);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      activate(page, page.getByRole("link", { name: "Download PDF" })),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);

    const note = page.getByLabel("Acknowledgement note (optional)");
    await tabTo(page, note);
    await note.fill("Received, thank you.");
    const confirm = page.getByRole("button", { name: "Confirm report received" });
    await activate(page, confirm);
    await expect(page.getByText("Acknowledged", { exact: true })).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByText("Received, thank you.")).toBeVisible();

    await page.getByLabel("Ask a question").fill("When will the next verified update be ready?");
    await activate(page, page.getByRole("button", { name: "Send message" }));
    await expect(page.getByText("Waiting for Nirmaan")).toBeVisible();
    await expect(page.getByText("When will the next verified update be ready?")).toBeVisible();

    const reply = await staff.request.post(`${reportApi}/replies`, {
      data: { partnerId: partner, body: "The next verified update will be ready next month." },
    });
    expect(reply.status(), await reply.text()).toBe(201);

    await page.goto("/portal");
    const replyLink = page.getByRole("link", { name: /Read reply/ }).and(page.locator(`[href="/portal/reports/${id}#questions"]`));
    await expect(attention.getByRole("listitem").filter({ has: replyLink }).getByText("Reply from Nirmaan")).toBeVisible();
    await activate(page, replyLink);
    await expect(page).toHaveURL(`/portal/reports/${id}#questions`);
    await expect(page.getByText("The next verified update will be ready next month.")).toBeVisible();
    await expect(page.getByText("Nirmaan team", { exact: true })).toBeVisible();
    await auditPage(page, "funder report with a reply");

    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    await page.emulateMedia({ media: "print" });
    const printHeading = page.getByRole("heading", { level: 1, name: title });
    await expect(printHeading).toBeVisible();
    await expect(printHeading).toHaveCSS("color", "rgb(0, 0, 0)");
    await expect(page.getByRole("heading", { name: "Questions for Nirmaan" })).toBeHidden();

    await page.emulateMedia({ media: "screen" });
    await page.goto("/portal/reports/unshared-report");
    await expect(page).toHaveURL("/forbidden");
    await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  } finally {
    await staffContext.close();
  }
});
