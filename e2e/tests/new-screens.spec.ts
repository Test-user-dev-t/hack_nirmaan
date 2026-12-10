import { expect, test, type Locator, type Page } from "@playwright/test";
import { auditPage, tabTo } from "./accessibility";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

async function activate(page: Page, control: Locator): Promise<void> {
  await tabTo(page, control);
  await page.keyboard.press("Enter");
}

test("action inbox filters responsibilities with the keyboard", async ({ page }) => {
  await signIn(page, "partnership");
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { name: "Action Inbox" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Open responsibilities" })).toBeVisible();
  await auditPage(page, "/inbox");

  await activate(page, page.getByRole("button", { name: /^Alerts feed/ }));
  await expect(page.getByRole("heading", { name: /^Chronological notifications/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Open responsibilities" })).toHaveCount(0);
  await auditPage(page, "/inbox alerts");
});

test("calendar opens the month view and changes month with the keyboard", async ({ page }) => {
  await signIn(page, "partnership");
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Schedule & Calendar" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chronological schedule" })).toBeVisible();
  await auditPage(page, "/calendar agenda");

  const month = page.getByRole("group", { name: "Calendar view" }).getByRole("button", { name: "Month" });
  await activate(page, month);
  await expect(month).toHaveAttribute("aria-pressed", "true");
  const next = page.getByRole("button", { name: "Next month" });
  const monthHeading = page.getByRole("heading", { name: /^[A-Za-z]+ \d{4}$/ });
  const initialMonth = await monthHeading.innerText();
  await activate(page, next);
  await expect(monthHeading).not.toHaveText(initialMonth);
  await auditPage(page, "/calendar month");
});

test("admin people exposes the provisioning form to keyboard users", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Administration & Audit" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /compliance@nirman.org/ })).toBeVisible();
  await auditPage(page, "/admin people");

  const provision = page.getByRole("button", { name: "Provision user" });
  await activate(page, provision);
  const dialog = page.getByRole("dialog", { name: "Provision user account" });
  await expect(dialog).toBeVisible();
  await tabTo(page, dialog.getByRole("textbox", { name: "Work email" }));
  await auditPage(page, "/admin provision user");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(provision).toBeFocused();
});

test("admin catalog lets keyboard users reach both add fields", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  await tabTo(page, page.getByRole("tab", { name: "People & Access" }));
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Catalog Masters", selected: true })).toBeFocused();
  const panel = page.getByRole("tabpanel", { name: "Catalog Masters" });
  await expect(panel.getByRole("heading", { name: "Expense categories" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Donor report kinds" })).toBeVisible();
  await tabTo(page, page.getByRole("textbox", { name: "New expense category" }));
  await tabTo(page, page.getByRole("textbox", { name: "New report kind" }));
  await auditPage(page, "/admin catalog");
});

test("admin audit opens record details with the keyboard", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  await tabTo(page, page.getByRole("tab", { name: "People & Access" }));
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Immutable Audit Log", selected: true })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Governance audit log" })).toBeVisible();
  const action = page.getByRole("textbox", { name: "Action", exact: true });
  await tabTo(page, action);
  await page.keyboard.type("disable");
  await activate(page, page.getByRole("button", { name: "Apply filters" }));
  const inspect = page.getByRole("row", { name: /\bdisable\b/i }).getByRole("button", { name: "Inspect diff" });
  await expect(inspect).toBeVisible();
  await auditPage(page, "/admin audit");

  await activate(page, inspect);
  const dialog = page.getByRole("dialog", { name: "Audit: user · disable" });
  await expect(dialog.getByText(/former\.ops@nirman\.org/)).toBeVisible();
  await tabTo(page, dialog.getByLabel("After changes"));
  await auditPage(page, "/admin audit detail");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(inspect).toBeFocused();
});

test("operations shows first checks and keyboard access to missing site updates", async ({ page }) => {
  await signIn(page, "ops");
  await page.goto("/ops");
  await expect(page.getByRole("heading", { name: "Operations workspace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Field updates waiting for first check" })).toBeVisible();
  await auditPage(page, "/ops first checks");

  await activate(page, page.getByRole("button", { name: /^Missing site updates/ }));
  await expect(page.getByRole("heading", { name: /^Sites without a report/ })).toBeVisible();
  await auditPage(page, "/ops missing site updates");
});

test("field workspace fits a 390 px viewport and supports keyboard navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "field");
  await activate(page, page.getByRole("button", { name: "Send update", exact: true }));
  await expect(page.getByRole("heading", { name: /People reached/ })).toBeVisible();
  await tabTo(page, page.getByRole("combobox", { name: "Month", exact: true }));
  await activate(page, page.getByRole("button", { name: "Continue", exact: true }));
  const done = page.getByRole("group", { name: "Run Saturday computer lab sessions" })
    .getByRole("radio", { name: "Done", exact: true });
  await tabTo(page, done);
  await page.keyboard.press("Space");
  await activate(page, page.getByRole("button", { name: "Continue", exact: true }));
  await activate(page, page.getByRole("button", { name: "Add spending" }));
  await tabTo(page, page.getByRole("textbox", { name: "Amount (INR)" }));
  await tabTo(page, page.getByRole("combobox", { name: "Expense category" }));
  await auditPage(page, "/field update at 390 px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const sections = page.getByRole("navigation", { name: "Field sections" });
  await activate(page, sections.getByRole("button", { name: "Updates" }));
  await expect(sections.getByRole("button", { name: "Updates" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Second batch joined the lab.")).toBeVisible();
  await auditPage(page, "/field history at 390 px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await activate(page, sections.getByRole("button", { name: "Blockers" }));
  await expect(page.getByRole("heading", { name: "Raise a site blocker" })).toBeVisible();
  await tabTo(page, page.getByRole("textbox", { name: "What is stuck?" }));
  await auditPage(page, "/field blockers at 390 px");

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test("impact-only donor can inspect verified results without seeing financials", async ({ page }) => {
  await signIn(page, "donor");
  const overview = await page.request.get("/api/donor/overview");
  expect(overview.ok()).toBeTruthy();
  expect(await overview.json()).toMatchObject({ canSeeFinancials: false });
  await expect(page.getByText("Impact-only view")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Youth Skills Grant FY26" })).toBeVisible();
  const financials = /₹|\bINR\b|Financial utilisation|Financial figures enabled/i;
  await expect(page.getByText(financials)).toHaveCount(0);
  await auditPage(page, "/portal impact-only overview");

  const inspect = page.getByRole("button", { name: "Inspect impact" });
  await activate(page, inspect);
  const dialog = page.getByRole("dialog", { name: "Youth Employment Programme - Hyderabad" });
  await expect(dialog.getByRole("heading", { name: "Verified indicators" })).toBeVisible();
  await expect(dialog.getByText(financials)).toHaveCount(0);
  await auditPage(page, "/portal impact-only project");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(inspect).toBeFocused();

  const reports = page.getByRole("button", { name: /^Issued reports/ });
  await activate(page, reports);
  await expect(reports).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No reports issued yet", { exact: true })).toBeVisible();
  await auditPage(page, "/portal issued reports");
});

test("programmes opens the template editor and exposes fields to keyboard users", async ({ page }) => {
  await signIn(page, "partnership");
  await page.goto("/programs");
  await expect(page.getByRole("heading", { name: "Programmes", exact: true })).toBeVisible();
  await auditPage(page, "/programs");

  const create = page.getByRole("button", { name: "New programme template" });
  await activate(page, create);
  const dialog = page.getByRole("dialog", { name: "Create programme template" });
  await tabTo(page, dialog.getByRole("textbox", { name: "Programme name" }));
  await auditPage(page, "/programs template editor");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(create).toBeFocused();
});
