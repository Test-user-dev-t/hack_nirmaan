import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { formatDate } from "@nirman/shared";
import { EVIDENCE, USERS, signIn } from "./helpers";

function localTime(): string {
  const date = new Date(Date.now() - 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

async function download(page: Page, control: Locator, extension: string): Promise<void> {
  const [file] = await Promise.all([page.waitForEvent("download"), control.click()]);
  expect(file.suggestedFilename().endsWith(extension)).toBe(true);
  expect(await file.failure()).toBeNull();
}

const viewport = { width: 390, height: 844 };
test.use({ viewport, actionTimeout: 15_000 });

test("donor requirement to sent report and resolved escalation", async ({ page: partnership, browser, baseURL }) => {
  test.setTimeout(180_000);
  const ops = await browser.newPage({ baseURL, viewport });
  const admin = await browser.newPage({ baseURL, viewport });
  try {
    const code = `R6-${randomUUID().slice(0, 8).toUpperCase()}`;
    const title = `Digital classrooms ${code}`;
    const milestone = "Classrooms ready for launch";
    const proposedItem = "Prepare the classroom network";
    const item = "Install classroom equipment";
    const notes = "Equipment was installed and checked against the handover list.";
    const reason = `Replace two damaged adapters on ${code}.`;
    const blocker = `Confirm who owns the equipment handover on ${code}.`;
    const resolution = "Operations will lead the handover and Partnerships will notify the donor.";
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
    const start = `${today.slice(0, 8)}01`;
    const end = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

    const opportunity = await test.step("1. Partnerships records the donor requirement", async () => {
      await signIn(partnership, "partnership");
      await partnership.goto("/pipeline");
      await partnership.locator("summary").filter({ hasText: "Record a donor requirement" }).click();
      const titleField = partnership.getByLabel("Opportunity title");
      const regionField = partnership.getByLabel("Region");
      await titleField.fill(title);
      await titleField.press("Tab");
      await expect(regionField).toBeFocused();
      await regionField.fill("Pune");
      await partnership.getByLabel("Funder").selectOption({ label: "Sahyog Foundation" });
      await partnership.getByLabel("Programme").selectOption({ label: "Demo school digital learning" });
      await partnership.getByLabel("Target quantity").fill("50");
      await partnership.getByLabel("Target unit").fill("students");
      await partnership.getByLabel("Period in months").fill("2");
      await partnership.getByLabel("Donor requirement").fill("Set up equipment for 50 students in Pune.");
      await partnership.getByRole("button", { name: "Create opportunity" }).click();
      await expect(partnership).toHaveURL(/\/opportunities\/[^/]+$/);
      await expect(partnership.getByRole("heading", { name: title })).toBeVisible();
      return new URL(partnership.url()).pathname;
    });

    await test.step("2. Partnerships requests feasibility and Operations replies", async () => {
      await partnership.locator("summary").filter({ hasText: "Request a feasibility round" }).click();
      await partnership.getByLabel("Assign to Operations").selectOption({ label: USERS.ops.name });
      await partnership.getByLabel("Plan-of-action request").fill("Confirm equipment needs and delivery dates.");
      await partnership.getByRole("button", { name: "Send feasibility request" }).click();
      await expect(partnership.getByText("Confirm equipment needs and delivery dates.")).toBeVisible();

      await signIn(ops, "ops");
      await ops.goto("/feasibility");
      const round = ops.getByRole("article").filter({ has: ops.getByRole("heading", { name: title, exact: false }) });
      await round.getByLabel("Feasible target quantity").fill("45");
      await round.getByLabel("Budget estimate (INR)").fill("25000");
      await round.getByLabel("Timeline in months").fill("2");
      await round.getByLabel("Resources needed").fill("Two coordinators and a set of classroom adapters.");
      await round.getByLabel("Feasibility response and proposed changes").fill("We can equip the classroom for 45 students.");
      await round.getByRole("button", { name: "Submit response" }).click();
      await expect(round.getByText("We can equip the classroom for 45 students.")).toBeVisible();
    });

    await test.step("3. Partnerships saves negotiated proposal versions and exports the latest", async () => {
      await partnership.goto(opportunity);
      const editor = partnership.locator("summary").filter({ hasText: "Draft a new proposal version" });
      await editor.click();
      await partnership.getByLabel("Need assessment").fill("The school needs working equipment for digital lessons.");
      await partnership.getByLabel("Timeline start").fill(start);
      await partnership.getByLabel("Timeline end").fill(end);
      await partnership.getByRole("button", { name: "Add milestone", exact: true }).click();
      const milestoneFields = partnership.getByRole("group", { name: "Milestone 1", exact: true });
      await milestoneFields.getByLabel("Title").fill(milestone);
      await milestoneFields.getByLabel("Target date").fill(end);
      await partnership.getByRole("button", { name: "Add line item", exact: true }).click();
      const itemFields = partnership.getByRole("group", { name: "Line item 1", exact: true });
      await itemFields.getByLabel("Milestone").selectOption({ label: milestone });
      await itemFields.getByLabel("Operations owner (optional)").selectOption({ label: USERS.ops.name });
      await itemFields.getByLabel("Title").fill(proposedItem);
      await itemFields.getByLabel("Start date").fill(start);
      await itemFields.getByLabel("Due date").fill(end);
      await itemFields.getByLabel("Budget (INR)").fill("10000");
      await partnership.getByRole("button", { name: "Add instalment" }).click();
      const instalment = partnership.getByRole("group", { name: "Instalment 1", exact: true });
      await instalment.getByLabel("Label").fill("Initial payment");
      await instalment.getByLabel("Amount (INR)").fill("10000");
      await instalment.getByLabel("Due date").fill(end);
      await partnership.getByRole("button", { name: "Save new proposal version" }).click();
      await expect(partnership.getByRole("heading", { name: "Version 1" })).toBeVisible();

      await editor.click();
      await partnership.getByLabel("Target quantity").fill("48");
      await partnership.getByLabel("Total budget (INR)").fill("28000");
      await partnership.getByRole("button", { name: "Save new proposal version" }).click();
      await expect(partnership.getByRole("heading", { name: "Version 2" })).toBeVisible();
      await expect(partnership.getByText("45 students", { exact: true })).toBeVisible();
      await expect(partnership.getByText("48 students", { exact: true })).toBeVisible();
      await download(partnership, partnership.getByRole("button", { name: "Export version 2 as PDF" }), ".pdf");
      await download(partnership, partnership.getByRole("button", { name: "Export version 2 as DOCX" }), ".docx");
    });

    await test.step("4. Partnerships marks the proposal sent", async () => {
      await partnership.getByLabel("Date and time sent (local time)").fill(localTime());
      await partnership.getByRole("button", { name: "Mark as sent" }).click();
      await expect(partnership.getByText("Proposal sent", { exact: true })).toBeVisible();
    });

    await test.step("5. Partnerships records the donor approval and uploads evidence", async () => {
      await partnership.locator("summary").filter({ hasText: "Record the donor’s decision" }).click();
      await partnership.getByLabel("Donor decision", { exact: true }).selectOption("APPROVED");
      await partnership.getByLabel("Decision date").fill(today);
      await partnership.getByLabel("Donor decision maker").fill("Donor representative");
      await partnership.getByLabel(/^Evidence screenshot or photo/).setInputFiles(EVIDENCE);
      await partnership.getByRole("button", { name: "Record donor decision" }).click();
      await expect(partnership.getByText("Approved by donor", { exact: true })).toBeVisible();
      await partnership.waitForLoadState("networkidle");
      await partnership.getByRole("button", { name: "Get evidence link" }).click();
      const evidence = partnership.getByRole("link", { name: "Open evidence (new tab)" });
      await expect(evidence).toBeVisible();
      const url = await evidence.getAttribute("href");
      expect(url).toBeTruthy();
      await expect(await partnership.request.get(url!)).toBeOK();
    });

    const project = await test.step("6. Partnerships converts the approved plan into a funded project", async () => {
      await partnership.getByLabel("Project code").fill(code);
      await partnership.getByRole("button", { name: "Convert to project" }).click();
      await expect(partnership).toHaveURL(/\/projects\/[^/]+$/);
      await expect(partnership.getByRole("heading", { name: title })).toBeVisible();
      await expect(partnership.getByText(code, { exact: true })).toBeVisible();
      await expect(partnership.getByText("INR 28,000", { exact: true })).toBeVisible();
      return new URL(partnership.url()).pathname;
    });

    await test.step("7. Operations adds a line item with dates, an owner and a budget", async () => {
      await ops.goto(`${project}?tab=milestones`);
      const addActivity = ops.locator("details").filter({ has: ops.locator("summary").filter({ hasText: "Add activity" }) });
      await addActivity.locator("summary").click();
      await addActivity.getByLabel("Activity", { exact: true }).fill(item);
      await addActivity.getByLabel("Owner", { exact: true }).selectOption({ label: USERS.ops.name });
      await addActivity.getByLabel("Start date (optional)").fill(start);
      await addActivity.getByLabel("Due date (optional)").fill(end);
      await addActivity.getByLabel("Budget (INR, optional)").fill("15000");
      await addActivity.getByRole("button", { name: "Add activity" }).click();
      await expect(ops.getByRole("button", { name: item })).toBeVisible();

      await ops.goto(`${project}?tab=line-items`);
      await expect(ops.getByRole("heading", { name: "Line items timeline" })).toBeVisible();
      await expect(ops.getByRole("heading", { name: proposedItem })).toBeVisible();
      const row = ops.getByRole("listitem").filter({ has: ops.getByRole("heading", { name: item }) });
      await expect(row).toContainText(`${formatDate(start)} · ${formatDate(end)}`);
      await ops.goto(`${project}?tab=budget`);
      const budget = ops.getByRole("listitem").filter({ has: ops.getByRole("heading", { name: item }) });
      await expect(budget).toContainText("₹15,000.00");
      await expect.poll(() => ops.evaluate<number>("document.documentElement.scrollWidth - document.documentElement.clientWidth")).toBe(0);
    });

    const submission = await test.step("8. Operations submits completion with consented evidence", async () => {
      await ops.goto(`${project}?tab=progress`);
      await ops.waitForLoadState("networkidle");
      await ops.getByLabel("Period start").fill(start);
      await ops.getByLabel("Period end").fill(today);
      const next = ops.getByRole("button", { name: "Continue" });
      await next.click();
      await next.click();
      await ops.getByRole("group", { name: item }).getByLabel("Status").selectOption("COMPLETED");
      await next.click();
      await ops.getByLabel("Notes (optional)", { exact: true }).fill(notes);
      await ops.getByLabel(/^Add photos/).setInputFiles(EVIDENCE);
      await ops.getByLabel("Consent to use in reports").check();
      await next.click();
      await ops.getByRole("button", { name: "Submit progress" }).click();
      await expect(ops).toHaveURL(/\/submissions\/[^/]+$/);
      await expect(ops.getByRole("img", { name: EVIDENCE.name })).toHaveJSProperty("naturalWidth", 1);
      return new URL(ops.url()).pathname;
    });

    await test.step("9. Partnerships accepts the update for the donor report", async () => {
      await partnership.goto("/reviews");
      const submissionId = submission.split("/").at(-1);
      await partnership.locator(`a[href="/reviews?id=${submissionId}"]`).click();
      await expect(partnership.getByRole("heading", { name: title, level: 2 })).toBeVisible();
      await partnership.getByLabel(/^Accept for donor report/).check();
      await partnership.getByRole("button", { name: "Save decision" }).click();
      await expect(partnership.getByText("Decision saved")).toBeVisible();
      await partnership.goto(submission);
      await expect(partnership.getByText("Approved (current)")).toBeVisible();
    });

    await test.step("10. Operations raises a change and Partnerships records donor approval", async () => {
      const projectId = project.split("/").at(-1);
      await ops.goto(`/requests?projectId=${projectId}`);
      await ops.getByLabel("Request type").selectOption("EXTRA_FUNDS");
      await ops.getByLabel("Line item", { exact: true }).selectOption({ label: item });
      await ops.getByLabel("Amount requested (INR)").fill("1500.50");
      await ops.getByLabel("Reason", { exact: true }).fill(reason);
      await ops.getByRole("button", { name: "Send to Partnerships" }).click();
      await expect(ops).toHaveURL(/\/requests\/[^/?]+\?projectId=/);
      await expect(ops.getByText(reason, { exact: true })).toBeVisible();
      await partnership.goto(ops.url());
      await partnership.getByRole("button", { name: "Mark forwarded to donor" }).click();
      await partnership.getByLabel("Donor decision", { exact: true }).selectOption("APPROVED");
      await partnership.getByLabel("Decision date").fill(today);
      await partnership.getByLabel("Donor decision maker").fill("Donor representative");
      await partnership.getByLabel("Decision evidence").setInputFiles(EVIDENCE);
      await partnership.getByRole("button", { name: "Save donor decision" }).click();
      await expect(partnership.getByText("Approved by donor", { exact: true })).toBeVisible();

      await ops.goto(`${project}?tab=budget`);
      const budget = ops.getByRole("listitem").filter({ has: ops.getByRole("heading", { name: item }) });
      await expect(budget).toContainText("₹16,500.50");
    });

    await test.step("11. Operations drafts and Partnerships finalises and marks the report sent", async () => {
      await ops.goto(`${project}?tab=reports`);
      await ops.getByLabel("Period start").fill(start);
      await ops.getByLabel("Period end").fill(today);
      await ops.getByRole("button", { name: "Save draft" }).click();
      await expect(ops.getByRole("heading", { name: /Donor report, version \d+/ })).toBeVisible({ timeout: 15_000 });
      await expect(ops.getByText(notes, { exact: true })).toBeVisible();
      await expect(ops.getByRole("img", { name: EVIDENCE.name })).toHaveJSProperty("naturalWidth", 1);
      await ops.getByRole("button", { name: "Submit to Partnerships" }).click();
      await expect(ops.getByText("Submitted to Partnerships", { exact: true })).toBeVisible();
      await partnership.goto(ops.url());
      await partnership.getByRole("button", { name: "Finalise report" }).click();
      await download(partnership, partnership.getByRole("link", { name: /as PDF$/ }), ".pdf");
      await partnership.getByLabel("Sent at (local time)").fill(localTime());
      await partnership.getByRole("button", { name: "Mark sent to donor" }).click();
      await expect(partnership.getByText("Sent to donor", { exact: true })).toBeVisible();
      await expect(partnership.getByRole("button", { name: "Issue to funder" })).toHaveCount(0);
    });

    await test.step("12. Operations escalates a blocker and Admin records the resolution", async () => {
      await ops.goto(`${project}?tab=conversation`);
      await ops.getByRole("button", { name: "Escalate", exact: true }).click();
      await ops.getByLabel("Reason for escalating").fill(blocker);
      await ops.getByRole("button", { name: "Send to Admin" }).click();
      await expect(ops.getByText("Escalation sent to Admin.")).toBeVisible();
      await signIn(admin, "admin");
      await admin.goto("/admin/escalations");
      const open = admin.getByRole("region", { name: "Open", exact: true }).getByRole("listitem").filter({ hasText: blocker });
      await open.getByLabel("Resolution note").fill(resolution);
      await open.getByRole("button", { name: "Resolve escalation" }).click();
      const resolved = admin.getByRole("region", { name: "Resolved", exact: true }).getByRole("listitem").filter({ hasText: blocker });
      await expect(resolved).toContainText(resolution);
      await expect(open).toHaveCount(0);
    });
  } finally {
    await ops.close();
    await admin.close();
  }
});
