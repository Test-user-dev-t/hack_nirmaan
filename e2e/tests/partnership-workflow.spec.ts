import { expect, test, type Page } from "@playwright/test";
import { formatDate, type ReportDueRow, type ReportListItem, type SubmissionFormContext } from "@nirman/shared";
import { auditPage, tabTo } from "./accessibility";
import { PASSWORD, PROJECT, signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

const PROJECT_ID = PROJECT.split("/").pop()!;
const FUNDER = "/partners/seed-partner-sahyog";
const GRANT_ID = "seed-grant-digital-fy26";

async function expectMobileWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
}

async function availableReportDay(page: Page) {
  const [history, schedule] = await Promise.all([
    page.request.get(`/api${PROJECT}/reports?limit=100`),
    page.request.get(`/api${PROJECT}/reports/dues`),
  ]);
  expect(history.ok()).toBeTruthy();
  expect(schedule.ok()).toBeTruthy();
  const { reports } = (await history.json()) as { reports: ReportListItem[] };
  const { dues } = (await schedule.json()) as { dues: ReportDueRow[] };
  const day = Array.from({ length: 30 }, (_, index) => `2026-11-${String(index + 1).padStart(2, "0")}`).find((day) =>
    !dues.some((due) => due.periodStart === day && due.periodEnd === day) &&
    !reports.some((report) =>
      (report.issue && report.periodStart <= day && report.periodEnd >= day) ||
      (report.periodStart === day && report.periodEnd === day)
    )
  );
  if (!day) throw new Error("The seeded project needs an unused November reporting date.");
  return day;
}

test("partnership records a payment, prepares a due report, issues it and replies to the funder on mobile", async ({ page, playwright, baseURL }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "partnership");
  await page.goto("/partners");
  await expect(page).toHaveTitle(/Nirmaan ImpactHub/);
  await expect(page.getByRole("heading", { name: "Partners", exact: true })).toBeVisible();
  await auditPage(page, "partnership directory at 390 px");
  await page.getByRole("link", { name: "Sahyog Foundation", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Funder timeline" })).toBeVisible();
  await page.getByRole("link", { name: "Digital Classrooms Grant FY26", exact: true }).click();

  const paymentLabel = `Progress payment ${Date.now()}`;
  const dueDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const receivedOn = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await page.getByRole("button", { name: "Add instalment", exact: true }).click();
  await page.getByLabel("Instalment label").fill(paymentLabel);
  await page.getByLabel("Expected on").fill(dueDate);
  await page.getByLabel("Amount", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Save instalment" }).click();
  const instalment = page.getByRole("listitem").filter({ hasText: paymentLabel });
  await expect(instalment).toBeVisible();
  await expectMobileWidth(page);
  await page.getByRole("link", { name: "Sahyog Foundation", exact: true }).click();
  const timelinePayment = page.getByRole("listitem").filter({ hasText: paymentLabel });
  await expect(timelinePayment).toContainText("Instalment due");
  await timelinePayment.getByRole("link", { name: "Open instalment schedule" }).click();

  await instalment.getByRole("button", { name: /Record payment/ }).click();
  const payment = page.getByRole("dialog", { name: "Record instalment payment" });
  await payment.getByLabel("Project receiving the payment").selectOption(PROJECT_ID);
  await payment.getByLabel("Date received").fill(receivedOn);
  await auditPage(page, "grant payment drawer at 390 px");
  await payment.getByRole("button", { name: "Save payment" }).click();
  await expect(payment).toBeHidden();
  await expect(instalment.getByText("Received", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: /Project reports for NIR-2026-01/ }).click();

  const periodStart = await availableReportDay(page);
  const periodEnd = periodStart;
  await page.getByRole("button", { name: "Schedule due report" }).click();
  await page.getByLabel("Report type").selectOption("PROGRESS");
  await page.getByLabel("Grant (optional)").selectOption(GRANT_ID);
  const dueForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Save due date" }) });
  await dueForm.getByLabel("Period start").fill(periodStart);
  await dueForm.getByLabel("Period end").fill(periodEnd);
  await dueForm.getByLabel("Due to donor on").fill(dueDate);
  await dueForm.getByRole("button", { name: "Save due date" }).click();
  await expect(page.getByText("Reporting obligation scheduled.")).toBeVisible();
  await page.getByRole("link", { name: "Reports due across projects" }).click();
  const due = page.getByRole("listitem")
    .filter({ hasText: /Progress report · Digital Learning Centres/ })
    .filter({ hasText: `${formatDate(periodStart)} to ${formatDate(periodEnd)}` });
  await expect(due).toBeVisible();
  await auditPage(page, "reports due at 390 px");
  await expectMobileWidth(page);
  await due.getByRole("link", { name: "Open generator" }).click();
  await expect(page.getByLabel("Period start")).toHaveValue(periodStart);
  await expect(page.getByLabel("Period end")).toHaveValue(periodEnd);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const reportTitle = `November progress ${Date.now()}`;
  await page.getByRole("button", { name: "Edit report title" }).click();
  await page.getByRole("textbox", { name: "Report title" }).fill(reportTitle);
  await page.getByRole("textbox", { name: "Report title" }).press("Enter");
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByRole("heading", { name: /Donor report, version/ })).toBeVisible();
  await expect(page.getByText(reportTitle)).toBeVisible();
  const snapshotId = new URL(page.url()).pathname.split("/").pop()!;

  await page.goto("/partners/reports");
  await due.getByRole("link", { name: "Review and issue" }).click();
  await page.getByRole("button", { name: "Share with funder" }).click();
  await page.getByRole("button", { name: "Issue snapshot to funder portal" }).click();
  const distribution = page.getByRole("dialog", { name: /Funder distribution/ });
  await expect(distribution.getByText(/^Issued /)).toBeVisible();

  const donor = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } });
  const question = "Can we discuss the November figures at our next meeting?";
  try {
    expect((await donor.post("/api/auth/sign-in/email", { data: { email: "donor.sahyog@example.org", password: PASSWORD } })).ok()).toBeTruthy();
    expect((await donor.post(`/api/donor/reports/${snapshotId}/messages`, { data: { body: question } })).status()).toBe(201);
    await distribution.getByRole("link", { name: "Funder timeline for Sahyog Foundation" }).click();
    await expect(page.getByText("Instalment payment received").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /Questions waiting for a reply/ })).toBeVisible();
    await expect(page.getByText("Report issued", { exact: true }).first()).toBeVisible();
    await auditPage(page, "funder timeline with next actions at 390 px");
    await expectMobileWidth(page);

    const waiting = page.getByRole("listitem")
      .filter({ has: page.getByRole("button", { name: "Reply to funder" }) })
      .filter({ hasText: `${formatDate(periodStart)} to ${formatDate(periodEnd)}` });
    const reply = waiting.getByRole("button", { name: "Reply to funder" });
    await tabTo(page, reply);
    await page.keyboard.press("Enter");
    const thread = page.getByRole("dialog", { name: /Funder question/ });
    await expect(thread.getByText(question)).toBeVisible();
    await auditPage(page, "funder question drawer at 390 px");
    const replyText = "Yes, we can walk through the approved figures.";
    await thread.getByLabel("Reply to Sahyog Foundation").fill(replyText);
    await thread.getByRole("button", { name: "Send reply" }).click();
    await expect(thread.getByText(replyText)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(waiting).toHaveCount(0);
    const timeline = await page.request.get(`/api${FUNDER}/timeline`);
    expect(await timeline.json()).toMatchObject({ issued: expect.arrayContaining([expect.objectContaining({ id: snapshotId, waitingSince: null })]) });
    const donorThread = await donor.get(`/api/donor/reports/${snapshotId}/thread`);
    expect(await donorThread.json()).toMatchObject({ messages: expect.arrayContaining([expect.objectContaining({ body: replyText })]) });
  } finally {
    await donor.dispose();
  }
});

test("partnership filters the review queue and uses shortcuts to decide only the selected update", async ({ page, playwright, baseURL }) => {
  const ops = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } });
  const ids: string[] = [];
  try {
    expect((await ops.post("/api/auth/sign-in/email", { data: { email: "ops@nirman.org", password: PASSWORD } })).ok()).toBeTruthy();
    const response = await ops.get(`/api${PROJECT}/submissions/form`);
    const context = (await response.json()) as SubmissionFormContext;
    const kpi = context.kpis.find((row) => row.name === "Students enrolled")!;
    const site = context.sites[0]!;
    const value = Number(context.baselines.find((row) => row.kpiId === kpi.id && row.siteId === site.id)?.value ?? 0) + 1;
    for (const label of ["Accept this update", "Send this update back"]) {
      const created = await ops.post(`/api${PROJECT}/submissions`, { data: {
        periodStart: context.today, periodEnd: context.today, notes: label,
        values: [{ kpiId: kpi.id, siteId: site.id, value: String(value) }], activities: [], evidence: [],
      } });
      expect(created.status(), await created.text()).toBe(201);
      ids.push((await created.json()).id as string);
    }
  } finally {
    await ops.dispose();
  }
  await signIn(page, "partnership");
  await page.goto("/reviews");
  await page.getByLabel("Project", { exact: true }).selectOption(PROJECT_ID);
  await page.getByLabel("Time waiting").selectOption("recent");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/age=recent/);
  const queue = page.getByRole("region", { name: "Updates to review" });
  const first = queue.locator(`a[href*="id=${ids[0]}"]`);
  await first.click();
  await expect(page).toHaveURL(new RegExp(`id=${ids[0]}`));
  await expect(page.getByText("Accept this update")).toBeVisible();
  await expect(page.getByText("Last approved", { exact: true }).first()).toBeVisible();
  await auditPage(page, "filtered review queue");

  await queue.focus();
  await page.keyboard.press("j");
  await expect(page.getByText("Send this update back")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByLabel(/^Ask for changes/)).toBeChecked();
  await expect(page.getByLabel(/^Comment/)).toBeFocused();
  await queue.focus();
  await page.keyboard.press("k");
  await expect(page.getByText("Accept this update")).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByLabel(/^Accept for donor report/)).toBeChecked();
  const save = page.getByRole("button", { name: "Save decision" });
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Decision saved")).toBeVisible();
  await expect(page.getByText("Send this update back")).toBeVisible();
  await expect(page.getByLabel(/^Accept for donor report/)).not.toBeChecked();
  await expect(page.getByLabel(/^Ask for changes/)).not.toBeChecked();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: "Back to the queue" })).toBeVisible();
  await expectMobileWidth(page);
  await auditPage(page, "open review at 390 px");
});
