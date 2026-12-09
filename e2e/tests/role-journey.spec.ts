import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import type { DonorReportItem, PeopleOptions, ProjectMemberDto, ReportListItem } from "@nirman/shared";
import {
  EVIDENCE, JOURNEY_USERS, PROJECT, PROJECT_ID, PROJECT_NAME, ROLE_PAGES, USERS, signIn, signInViaApi, signOut, submitOpsProgress,
} from "./helpers";

const SITE = { id: "seed-site-hadapsar", name: "Hadapsar school" };
const PROJECT_API = `/api${PROJECT}`;

interface Task {
  id: string;
  title: string;
  assignee: { id: string };
}

async function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(path);
  await expect(response).toBeOK();
  return await response.json() as T;
}

async function submit<T>(page: Page, button: Locator, path: string, data: Record<string, unknown>): Promise<T> {
  const [response] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === path),
    button.click(),
  ]);
  expect(response.ok(), `${path} responded with ${response.status()}`).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject(data);
  return await response.json() as T;
}

async function projectMember(request: APIRequestContext, email: string): Promise<ProjectMemberDto> {
  const { members } = await getJson<{ members: ProjectMemberDto[] }>(request, `${PROJECT_API}/members`);
  const member = members.find((item) => item.email === email);
  if (!member) throw new Error(`Missing seeded project member ${email}`);
  return member;
}

async function createTask(request: APIRequestContext, title: string, assigneeId: string, dueDate: string): Promise<Task> {
  const response = await request.post("/api/tasks", {
    data: { projectId: PROJECT_ID, title, assigneeId, dueDate, priority: "NORMAL" },
  });
  await expect(response).toBeOK();
  return await response.json() as Task;
}

async function reportPair(request: APIRequestContext): Promise<{ issued: ReportListItem; unissued: ReportListItem }> {
  const { reports } = await getJson<{ reports: ReportListItem[] }>(request, `${PROJECT_API}/reports`);
  for (const issued of reports.filter((report) => report.issue && report.versionNo === 1)) {
    const unissued = reports.find((report) => !report.issue && report.versionNo === 2 &&
      report.periodStart === issued.periodStart && report.periodEnd === issued.periodEnd);
    if (unissued) return { issued, unissued };
  }
  throw new Error("Expected the seeded issued v1 and unissued v2 report for the same period. Run npm run db:seed:demo.");
}

test("partnership opens the detailed project view from Projects", async ({ page }) => {
  await signIn(page, "partnership");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: PROJECT_NAME, exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === PROJECT);
  await expect(page.getByRole("heading", { name: PROJECT_NAME, level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Overview" })).toBeVisible();
});

test("admin creates a staff account and deactivation revokes its session", async ({ page, request, baseURL }) => {
  const email = `l10-ops-${randomUUID()}@example.org`;
  const name = "Demo Operations Coordinator";
  await signIn(page, "admin");
  await page.goto(ROLE_PAGES.people);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("dialog").getByLabel("Role", { exact: true }).selectOption("ops");
  const [createResponse] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/people"),
    page.getByRole("dialog").getByRole("button", { name: "Create account" }).click(),
  ]);
  expect(createResponse.ok()).toBe(true);
  const account = await createResponse.json() as { id: string };
  const password = await page.getByLabel("Temporary password").inputValue();
  expect(createResponse.request().postDataJSON()).toMatchObject({ name, email, role: "ops" });
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toBeVisible();

  await signInViaApi(request, baseURL, email, password);
  await expect(await request.get("/api/me")).toBeOK();

  await row.getByRole("button", { name: "Deactivate" }).click();
  const reason = "End of temporary assignment";
  await page.getByLabel("Reason").fill(reason);
  await submit(page, page.getByRole("dialog").getByRole("button", { name: "Deactivate" }),
    `/api/people/${account.id}/disable`, { reason });
  const { staff } = await getJson<PeopleOptions>(page.request, "/api/people");
  expect(staff).toContainEqual(expect.objectContaining({ id: account.id, email, disabledAt: expect.any(String) }));
  expect((await request.get("/api/me")).status()).toBe(401);
});

test("partnership assigns a task, then operations opens it and submits progress", async ({ page }) => {
  const title = `Verify attendance registers ${randomUUID()}`;
  const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await signIn(page, "partnership");
  const assignee = await projectMember(page.request, USERS.ops.email);
  await page.goto(ROLE_PAGES.tasks);
  await page.getByLabel("Project").selectOption(PROJECT_ID);
  await page.getByLabel("Task title").fill(title);
  await page.getByLabel("Assign to").selectOption(assignee.userId);
  await page.getByLabel("Due date").fill(dueDate);
  await page.getByLabel("Priority").selectOption("HIGH");
  const task = await submit<Task>(page, page.getByRole("button", { name: "Assign task" }), "/api/tasks", {
    projectId: PROJECT_ID, title, assigneeId: assignee.userId, dueDate, priority: "HIGH",
  });
  const created = await getJson<{ items: Task[] }>(page.request, `/api/tasks?scope=created&projectId=${PROJECT_ID}&status=TODO`);
  expect(created.items).toContainEqual(expect.objectContaining({ id: task.id, title, status: "TODO" }));
  await signOut(page);

  await signIn(page, "ops");
  const assigned = await getJson<{ items: Task[] }>(page.request, `/api/tasks?scope=assigned&projectId=${PROJECT_ID}&status=TODO`);
  expect(assigned.items).toContainEqual(expect.objectContaining({ id: task.id, assignee: expect.objectContaining({ id: assignee.userId, role: "ops" }) }));
  await page.goto(ROLE_PAGES.tasks);
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await card.locator("summary").filter({ hasText: "Update status" }).click();
  await card.getByLabel("Status").selectOption("IN_PROGRESS");
  const started = await submit(page, card.getByRole("button", { name: "Save status" }), `/api/tasks/${task.id}/status`, {
    status: "IN_PROGRESS",
  });
  expect(started).toMatchObject({ id: task.id, status: "IN_PROGRESS" });
  await card.getByRole("link", { name: /Upload progress/ }).click();
  await expect(page.getByRole("heading", { name: /progress/i, level: 1 })).toBeVisible();
  await submitOpsProgress(page, `Attendance registers verified. ${randomUUID()}`, true);
});

test("Operations raises a change and Partnerships records the donor decision", async ({ page }) => {
  const amount = "1250.50";
  const reason = `Replace worn lab keyboards ${randomUUID()}`;
  const note = "Approved against the equipment budget.";
  const activityId = "seed-workflow-activity";
  await signIn(page, "ops");
  const budgetRoute = await page.request.get(`${PROJECT_API}/budget`);
  test.skip(budgetRoute.status() === 404, "Requires the R2 project budget and change-request API");
  await expect(budgetRoute).toBeOK();
  await page.goto(`${PROJECT}?tab=budget`);
  await expect(page.getByRole("heading", { name: "Project budget" })).toBeVisible();
  await page.goto(`${PROJECT}?tab=line-items`);
  await expect(page.getByRole("heading", { name: "Line items timeline" })).toBeVisible();

  await page.goto(`${ROLE_PAGES.requests}?projectId=${PROJECT_ID}`);
  await page.getByLabel("Request type").selectOption("EXTRA_FUNDS");
  await page.getByLabel("Line item", { exact: true }).selectOption(activityId);
  await page.getByLabel("Amount requested (INR)").fill(amount);
  await page.getByLabel("Reason", { exact: true }).fill(reason);
  const change = await submit<{ id: string }>(page, page.getByRole("button", { name: "Send to Partnerships" }), "/api/requests", {
    projectId: PROJECT_ID, kind: "EXTRA_FUNDS", activityId, amount, reason,
  });
  const pending = await getJson<{ items: unknown[] }>(page.request, `/api/requests?status=PENDING&projectId=${PROJECT_ID}`);
  expect(pending.items).toContainEqual(expect.objectContaining({ id: change.id, kind: "EXTRA_FUNDS", status: "PENDING" }));

  const changeApi = `/api/requests/${change.id}`;
  const changePage = `/requests/${change.id}?projectId=${PROJECT_ID}`;
  expect((await page.request.post(`${changeApi}/forward`, { data: {} })).status()).toBe(403);
  await page.goto(changePage);
  await expect(page.getByRole("heading", { name: "Status timeline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark forwarded to donor" })).toHaveCount(0);
  await signOut(page);

  await signIn(page, "partnership");
  await page.goto(changePage);
  await submit(page, page.getByRole("button", { name: "Mark forwarded to donor" }), `${changeApi}/forward`, {});
  const date = new Date().toISOString().slice(0, 10);
  await page.getByLabel("Donor decision", { exact: true }).selectOption("APPROVED");
  await page.getByLabel("Decision date").fill(date);
  await page.getByLabel("Donor decision maker").fill("Donor representative");
  await page.getByLabel("Decision evidence").setInputFiles(EVIDENCE);
  await page.getByLabel("Decision note (optional)").fill(note);
  await submit(page, page.getByRole("button", { name: "Save donor decision" }), `${changeApi}/donor-decision`, {
    decision: "APPROVED", decidedByName: "Donor representative", decidedOn: date, note,
  });
  await expect(page.getByText("Approved by donor", { exact: true })).toBeVisible();
});

test("operations requests a field account and admin approves the site assignment", async ({ page, request, baseURL }) => {
  const fullName = "Demo Hadapsar Coordinator";
  const email = `l10-field-${randomUUID()}@example.org`;
  const reason = "Cover the Saturday computer lab sessions.";
  await signIn(page, "ops");
  await page.goto(ROLE_PAGES.accountRequests);
  await page.getByLabel("Project").selectOption(PROJECT_ID);
  await page.getByLabel("Site").selectOption(SITE.id);
  await page.getByLabel("Full name").fill(fullName);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Reason").fill(reason);
  const accountRequest = await submit<{ id: string }>(page, page.getByRole("button", { name: "Send request to Admin" }),
    "/api/account-requests", { projectId: PROJECT_ID, siteId: SITE.id, fullName, email, reason });
  const pending = await getJson<{ items: unknown[] }>(page.request, "/api/account-requests?status=PENDING");
  expect(pending.items).toContainEqual(expect.objectContaining({ id: accountRequest.id, email, status: "PENDING" }));
  await signOut(page);

  await signIn(page, "admin");
  await page.goto(ROLE_PAGES.accountDecisions);
  await page.getByRole("button", { name: `Review request for ${fullName}` }).click();
  await page.getByRole("radio", { name: "Approve", exact: true }).check();
  const note = "Site assignment verified.";
  await page.getByLabel("Decision note").fill(note);
  const approval = await submit<{ createdUserId: string; temporaryPassword?: string }>(page,
    page.getByRole("button", { name: "Save decision" }), `/api/account-requests/${accountRequest.id}/decision`,
    { decision: "APPROVED", note });
  expect(approval).toMatchObject({ id: accountRequest.id, siteId: SITE.id, status: "APPROVED", decision: { note } });
  const password = approval.temporaryPassword;
  if (!password) throw new Error("Approval did not return a one-time password");
  await expect(page.getByText("Temporary password", { exact: true })).toBeVisible();
  const member = await projectMember(page.request, email);
  expect(member).toMatchObject({ userId: approval.createdUserId, projectRole: "FIELD", siteId: SITE.id });
  const approved = await getJson<{ items: { id: string; temporaryPassword?: string }[] }>(page.request, "/api/account-requests?status=APPROVED");
  const saved = approved.items.find((item) => item.id === accountRequest.id);
  expect(saved).toBeDefined();
  expect(saved).not.toHaveProperty("temporaryPassword");
  await signInViaApi(request, baseURL, email, password);
  expect(await getJson(request, "/api/field/today")).toMatchObject({ project: { id: PROJECT_ID }, site: SITE });
});

test.describe("field coordinator on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("field opens the task assigned by operations and submits an update", async ({ page, request, baseURL }) => {
    const title = `Run Saturday computer lab ${randomUUID()}`;
    const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    await signInViaApi(request, baseURL, USERS.ops.email);
    const coordinator = await projectMember(request, JOURNEY_USERS.field.email);
    const task = await createTask(request, title, coordinator.userId, dueDate);

    await signIn(page, "field", ROLE_PAGES.field);
    const assigned = await getJson<{ items: Task[] }>(page.request, `/api/tasks?scope=assigned&projectId=${PROJECT_ID}&status=TODO`);
    expect(assigned.items).toContainEqual(expect.objectContaining({ id: task.id, assignee: expect.objectContaining({ id: coordinator.userId }) }));
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("link", { name: "Submit progress" }).click();
    const notes = `Saturday lab attendance checked. ${randomUUID()}`;
    await page.getByLabel("Parents reached", { exact: true }).fill("7");
    await page.getByLabel("Update notes (optional)").fill(notes);
    await submit(page, page.getByRole("button", { name: "Submit update" }), "/api/field/submissions", { notes });
    await expect(page.getByText(/progress submitted/i)).toBeVisible();
  });
});

test("donor API lists issued reports only and refuses to issue a report", async ({ playwright, request, baseURL }) => {
  await signInViaApi(request, baseURL, USERS.partnership.email);
  const { issued, unissued } = await reportPair(request);
  const donor = await playwright.request.newContext({ baseURL });
  try {
    await signInViaApi(donor, baseURL, JOURNEY_USERS.donor.email);
    const { reports } = await getJson<{ reports: DonorReportItem[] }>(donor, "/api/donor/reports");
    expect(reports).toContainEqual(expect.objectContaining({ id: issued.id, projectId: PROJECT_ID, issuedOn: expect.any(String) }));
    expect(reports.map(({ id }) => id)).not.toContain(unissued.id);
    await expect(await donor.get(`/api/donor/reports/${issued.id}/download?format=pdf`)).toBeOK();
    expect((await donor.get(`/api/donor/reports/${unissued.id}/download?format=pdf`)).status()).toBe(403);
    expect((await donor.post(`/api/reports/${unissued.id}/issue`, { data: {} })).status()).toBe(403);
  } finally {
    await donor.dispose();
  }
});

test("donor sees only issued reports and has no edit controls", async ({ page, request, baseURL }) => {
  await signInViaApi(request, baseURL, USERS.partnership.email);
  const { issued, unissued } = await reportPair(request);
  await signIn(page, "donor", ROLE_PAGES.portal);
  await page.getByRole("link", { name: "Issued reports", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === ROLE_PAGES.donorReports);
  const reports = page.getByRole("main");
  await expect(reports.getByRole("heading", { name: "Issued donor reports" })).toBeVisible();
  await expect(reports.getByText(PROJECT_NAME, { exact: true }).first()).toBeVisible();
  const links = reports.getByRole("link");
  await expect(links.and(reports.locator(`a[href*="/${issued.id}"]`)).first()).toBeVisible();
  await expect(links.and(reports.locator(`a[href*="/${unissued.id}"]`))).toHaveCount(0);

  const edits = /^(edit|delete|generate|finalize|issue|approve|request changes)\b/i;
  await expect(reports.getByRole("button", { name: edits })).toHaveCount(0);
  await expect(reports.getByRole("link", { name: edits })).toHaveCount(0);
});

test("partnership and operations see the assigned deadline in their calendars", async ({ page }) => {
  const title = `Check evidence deadline ${randomUUID()}`;
  await signIn(page, "partnership");
  const { today } = await getJson<{ today: string }>(page.request, "/api/dashboard/summary");
  const feed = `/api/calendar?from=${today}&to=${today}`;
  const ops = await projectMember(page.request, USERS.ops.email);
  await createTask(page.request, title, ops.userId, today);
  const due = await page.request.post(`${PROJECT_API}/reports/dues`, {
    data: { kind: "PROGRESS", periodStart: `${today.slice(0, 8)}01`, periodEnd: today, dueOn: today },
  });
  await expect(due).toBeOK();

  for (const role of ["partnership", "ops"] as const) {
    if (role === "ops") await signIn(page, role);
    const { items } = await getJson<{ items: { date: string; kind: string; title: string; projectId: string }[] }>(page.request, feed);
    expect(items).toContainEqual(expect.objectContaining({ date: today, kind: "TASK", title, projectId: PROJECT_ID, href: expect.any(String) }));
    await page.goto(ROLE_PAGES.calendar);
    const calendar = page.getByRole("main");
    await expect(calendar.getByText(title, { exact: true }).first()).toBeVisible();
    if (role === "partnership") {
      const report = items.find((item) => item.date === today && item.kind === "REPORT_DUE" && item.projectId === PROJECT_ID);
      if (!report) throw new Error("The feed is missing the seeded report deadline");
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Report calendar" })).toHaveCount(0);
      await calendar.getByRole("link", { name: "Report deadlines", exact: true }).click();
      await expect(page).toHaveURL(/type=REPORT_DUE/);
      await page.goto("/report-calendar");
      await expect(page).toHaveURL(/\/calendar\?type=REPORT_DUE$/);
      await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
      await expect(calendar.getByText(report.title, { exact: true }).first()).toBeVisible();
      await expect(calendar.getByText(title, { exact: true })).toHaveCount(0);
      await signOut(page);
    }
  }
});
