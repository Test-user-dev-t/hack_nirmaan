import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import type { CalendarItem, DonorReportItem, PeopleOptions, ProjectMemberDto, ReportListItem } from "@nirman/shared";
import {
  JOURNEY_USERS, PROJECT, PROJECT_ID, PROJECT_NAME, ROLE_PAGES, USERS, signIn, signInViaApi, signOut, submitOpsProgress,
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

test.fixme("admin creates a staff account and deactivation revokes its session", {
  annotation: { type: "fixme", description: "The admin People screen and create/deactivate forms are pending." },
}, async ({ page, request, baseURL }) => {
  const email = `l10-ops-${randomUUID()}@example.org`;
  const password = `L10-${randomUUID()}!`;
  const name = "Demo Operations Coordinator";
  await signIn(page, "admin");
  await page.goto(ROLE_PAGES.people);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Role").selectOption("ops");
  await page.getByLabel("Password", { exact: true }).fill(password);
  const account = await submit<{ id: string }>(page, page.getByRole("button", { name: "Save account" }),
    "/api/people", { name, email, role: "ops" });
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

test.fixme("partnership assigns a task, then operations opens it and submits progress", {
  annotation: { type: "fixme", description: "The task assignment UI, Operations task list and L0 task API are pending. The upload and approval also run in demo-path.spec.ts." },
}, async ({ page }) => {
  const title = `Verify attendance registers ${randomUUID()}`;
  const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await signIn(page, "partnership");
  const assignee = await projectMember(page.request, USERS.ops.email);
  await page.goto(ROLE_PAGES.tasks);
  await page.getByRole("button", { name: "Assign task" }).click();
  await page.getByLabel("Project").selectOption(PROJECT_ID);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Assignee").selectOption(assignee.userId);
  await page.getByLabel("Due date").fill(dueDate);
  await page.getByLabel("Priority").selectOption("HIGH");
  const task = await submit<Task>(page, page.getByRole("button", { name: "Create task" }), "/api/tasks", {
    projectId: PROJECT_ID, title, assigneeId: assignee.userId, dueDate, priority: "HIGH",
  });
  const created = await getJson<{ items: Task[] }>(page.request, `/api/tasks?scope=created&projectId=${PROJECT_ID}&status=TODO`);
  expect(created.items).toContainEqual(expect.objectContaining({ id: task.id, title, status: "TODO" }));
  await signOut(page);

  await signIn(page, "ops");
  const assigned = await getJson<{ items: Task[] }>(page.request, `/api/tasks?scope=assigned&projectId=${PROJECT_ID}&status=TODO`);
  expect(assigned.items).toContainEqual(expect.objectContaining({ id: task.id, assignee: expect.objectContaining({ id: assignee.userId, role: "ops" }) }));
  await page.goto(ROLE_PAGES.tasks);
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const started = await submit(page, page.getByRole("button", { name: "Start task" }), `/api/tasks/${task.id}/status`, {
    status: "IN_PROGRESS",
  });
  expect(started).toMatchObject({ id: task.id, status: "IN_PROGRESS" });
  await page.getByRole("link", { name: "Submit progress" }).click();
  await submitOpsProgress(page, `Attendance registers verified. ${randomUUID()}`);
});

test.fixme("partnership raises an extra-funds request and admin decides it", {
  annotation: { type: "fixme", description: "The Requests screen and L0 change-request API are pending." },
}, async ({ page }) => {
  const amount = "1250.50";
  const reason = `Replace worn lab keyboards ${randomUUID()}`;
  const note = "Approved against the equipment budget.";
  await signIn(page, "partnership");
  await page.goto(ROLE_PAGES.requests);
  await page.getByRole("button", { name: "New request" }).click();
  await page.getByLabel("Project").selectOption(PROJECT_ID);
  await page.getByLabel("Request type").selectOption("EXTRA_FUNDS");
  await page.getByLabel("Amount").fill(amount);
  await page.getByLabel("Reason").fill(reason);
  const change = await submit<{ id: string }>(page, page.getByRole("button", { name: "Submit request" }), "/api/requests", {
    projectId: PROJECT_ID, kind: "EXTRA_FUNDS", amount, reason,
  });
  const pending = await getJson<{ items: unknown[] }>(page.request, `/api/requests?status=PENDING&projectId=${PROJECT_ID}`);
  expect(pending.items).toContainEqual(expect.objectContaining({ id: change.id, kind: "EXTRA_FUNDS", status: "PENDING", decision: null }));
  expect((await page.request.post(`/api/requests/${change.id}/decision`, { data: { decision: "APPROVED", note } })).status()).toBe(403);
  await signOut(page);

  await signIn(page, "admin");
  await page.goto(ROLE_PAGES.requests);
  await page.getByText(reason, { exact: true }).click();
  await page.getByLabel("Decision note").fill(note);
  const decision = await submit(page, page.getByRole("button", { name: "Approve request" }), `/api/requests/${change.id}/decision`, {
    decision: "APPROVED", note,
  });
  expect(decision).toMatchObject({ id: change.id, status: "APPROVED", decision: { note, by: { name: USERS.admin.name } } });
});

test.fixme("operations requests a field account and admin approves the site assignment", {
  annotation: { type: "fixme", description: "The optional Operations request form, admin approval queue and L0 account-request API are pending." },
}, async ({ page, request, baseURL }) => {
  const fullName = "Demo Hadapsar Coordinator";
  const email = `l10-field-${randomUUID()}@example.org`;
  const reason = "Cover the Saturday computer lab sessions.";
  await signIn(page, "ops");
  await page.goto(ROLE_PAGES.accountRequests);
  await page.getByRole("button", { name: "Request field account" }).click();
  await page.getByLabel("Project").selectOption(PROJECT_ID);
  await page.getByLabel("Site").selectOption(SITE.id);
  await page.getByLabel("Full name").fill(fullName);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Reason").fill(reason);
  const accountRequest = await submit<{ id: string }>(page, page.getByRole("button", { name: "Submit request" }),
    "/api/account-requests", { projectId: PROJECT_ID, siteId: SITE.id, fullName, email, reason });
  const pending = await getJson<{ items: unknown[] }>(page.request, "/api/account-requests?status=PENDING");
  expect(pending.items).toContainEqual(expect.objectContaining({ id: accountRequest.id, email, status: "PENDING" }));
  await signOut(page);

  await signIn(page, "admin");
  await page.goto(ROLE_PAGES.accountDecisions);
  await page.getByText(email, { exact: true }).click();
  const note = "Site assignment verified.";
  await page.getByLabel("Decision note").fill(note);
  const approval = await submit<{ createdUserId: string; temporaryPassword?: string }>(page,
    page.getByRole("button", { name: "Approve request" }), `/api/account-requests/${accountRequest.id}/decision`,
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

  test.fixme("field opens the task assigned by operations and submits an update", {
    annotation: { type: "fixme", description: "The phone-first field landing, task detail and submission screens, and the L0 task API, are pending." },
  }, async ({ page, request, baseURL }) => {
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
    await page.getByLabel("Parents reached").fill("7");
    await page.getByLabel("Notes").fill(notes);
    await submit(page, page.getByRole("button", { name: "Submit update" }), "/api/field/submissions", { notes });
    await expect(page.getByText(/update submitted/i)).toBeVisible();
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

test.fixme("donor sees only issued reports and has no edit controls", {
  annotation: { type: "fixme", description: "The donor portal and reports list are pending. The issued-report boundary is already covered at the API." },
}, async ({ page, request, baseURL }) => {
  await signInViaApi(request, baseURL, USERS.partnership.email);
  const { issued, unissued } = await reportPair(request);
  await signIn(page, "donor", ROLE_PAGES.portal);
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === ROLE_PAGES.donorReports);
  const reports = page.getByRole("main");
  await expect(reports.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(reports.getByText(PROJECT_NAME, { exact: true }).first()).toBeVisible();
  const links = reports.getByRole("link");
  await expect(links.and(reports.locator(`a[href*="/${issued.id}"]`)).first()).toBeVisible();
  await expect(links.and(reports.locator(`a[href*="/${unissued.id}"]`))).toHaveCount(0);

  const edits = /^(edit|delete|generate|finalize|issue|approve|request changes)\b/i;
  await expect(reports.getByRole("button", { name: edits })).toHaveCount(0);
  await expect(reports.getByRole("link", { name: edits })).toHaveCount(0);
});

test("partnership and operations see the assigned deadline on Calendar", async ({ page, baseURL }) => {
  const title = `Check evidence deadline ${randomUUID()}`;
  await signInViaApi(page.request, baseURL, USERS.partnership.email);
  const { today } = await getJson<{ today: string }>(page.request, "/api/dashboard/summary");
  const feed = `/api/calendar?from=${today}&to=${today}`;
  const ops = await projectMember(page.request, USERS.ops.email);
  await createTask(page.request, title, ops.userId, today);
  const due = await page.request.post(`${PROJECT_API}/reports/dues`, {
    data: { kind: "PROGRESS", periodStart: `${today.slice(0, 8)}01`, periodEnd: today, dueOn: today },
  });
  await expect(due).toBeOK();
  const { id: dueId } = await due.json() as { id: string };

  for (const role of ["partnership", "ops"] as const) {
    if (role === "ops") await signInViaApi(page.request, baseURL, USERS.ops.email);
    const { items } = await getJson<{ items: CalendarItem[] }>(page.request, feed);
    expect(items).toContainEqual(expect.objectContaining({ date: today, kind: "TASK", title, projectId: PROJECT_ID, href: expect.any(String) }));
    await page.goto(role === "partnership" ? "/dashboard" : ROLE_PAGES.tasks);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: /calendar/i })).toHaveCount(1);
    await nav.getByRole("link", { name: "Calendar", exact: true }).click();
    const calendar = page.getByRole("main");
    const agenda = calendar.getByRole("list", { name: "Scheduled events" });
    await expect(calendar.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
    await expect(calendar.getByRole("table")).toBeVisible();
    await expect(agenda.getByRole("link", { name: title })).toBeVisible();
    if (role === "partnership") {
      const report = items.find((item) => item.id === dueId);
      if (!report) throw new Error("The feed is missing the new report deadline");
      await page.goto("/report-calendar");
      await expect(page).toHaveURL(/\/calendar\?type=REPORT_DUE$/);
      const reportFilter = calendar.getByRole("group", { name: "Event type" }).getByRole("link", { name: "Report dues" });
      await expect(reportFilter).toHaveAttribute("aria-current", "true");
      await expect(agenda.getByRole("link", { name: report.title, exact: true }).first()).toBeVisible();
      const status = report.status.replaceAll("_", " ");
      await expect(agenda.getByText(status.charAt(0).toUpperCase() + status.slice(1), { exact: true }).first()).toBeVisible();
      await expect(agenda.getByRole("link", { name: `Start report: ${report.title}, ${PROJECT_NAME}`, exact: true }).first())
        .toHaveAttribute("href", `${PROJECT}/reports#generate-report`);
      await expect(agenda.getByRole("link", { name: title })).toHaveCount(0);
      const projectFilter = calendar.getByRole("group", { name: "Project", exact: true }).getByRole("link", { name: PROJECT_NAME });
      await projectFilter.click();
      await expect(projectFilter).toHaveAttribute("aria-current", "true");
      await calendar.getByRole("link", { name: "Agenda", exact: true }).click();
      await expect(page).toHaveURL((url) => url.searchParams.get("view") === "agenda"
        && url.searchParams.get("type") === "REPORT_DUE" && url.searchParams.get("projectId") === PROJECT_ID);
      await expect(calendar.getByRole("table")).toHaveCount(0);
      await expect(agenda.getByRole("link", { name: report.title, exact: true }).first()).toBeVisible();
      const desktop = page.viewportSize();
      await page.setViewportSize({ width: 320, height: 812 });
      await expect(calendar.getByRole("link", { name: "Agenda", exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate<number>("document.documentElement.scrollWidth")).toBe(320);
      const month = calendar.getByRole("link", { name: "Month", exact: true });
      await month.focus();
      await month.press("Enter");
      await expect(calendar.getByRole("table")).toBeVisible();
      await expect.poll(() => page.evaluate<number>("document.documentElement.scrollWidth")).toBe(320);
      if (desktop) await page.setViewportSize(desktop);
      await page.context().clearCookies();
    } else {
      await expect(agenda.getByRole("link", { name: /^Start report/ })).toHaveCount(0);
    }
  }
});
