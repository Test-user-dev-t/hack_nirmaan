import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const PASSWORD = "NirmanDemo123!";
export const USERS = {
  admin: { email: "admin@nirman.org", name: "Admin Coordinator" },
  partnership: { email: "partnership@nirman.org", name: "Partnership Lead" },
  ops: { email: "ops@nirman.org", name: "Field Operations" },
} as const;
export type DemoRole = keyof typeof USERS;

export const JOURNEY_USERS = {
  ...USERS,
  field: { email: "field.hadapsar@nirman.org", name: "Sunita Jadhav" },
  donor: { email: "donor.sahyog@example.org", name: "Meera Kulkarni" },
} as const;
export type JourneyRole = keyof typeof JOURNEY_USERS;

/** The seeded demo project. */
export const PROJECT_ID = "seed-project-nir-2026-01";
export const PROJECT = `/projects/${PROJECT_ID}`;
export const PROJECT_NAME = "Digital Learning Centres - Pune";

// Role-specific web routes used by the demo journeys.
export const ROLE_PAGES = {
  people: "/admin/accounts",
  accountDecisions: "/admin/account-requests",
  accountRequests: "/field-requests",
  adminRequests: "/admin/requests",
  tasks: "/tasks",
  requests: "/requests",
  calendar: "/calendar",
  field: "/field",
  portal: "/portal",
  donorReports: "/portal/reports",
} as const;

export const ROLE_HOMES: Record<JourneyRole, string> = {
  admin: ROLE_PAGES.people,
  partnership: "/dashboard",
  ops: ROLE_PAGES.tasks,
  field: ROLE_PAGES.field,
  donor: ROLE_PAGES.portal,
};

export async function signIn(page: Page, role: JourneyRole, landing = ROLE_HOMES[role]): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).waitFor();
  await page.getByLabel("Email address").fill(JOURNEY_USERS[role].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL((url) => url.pathname === landing, { timeout: 15_000 });
}

/** Use the same browser-origin API when a role's web landing page is still pending. */
export async function signInViaApi(
  request: APIRequestContext,
  baseURL: string | undefined,
  email: string,
  password = PASSWORD,
): Promise<void> {
  if (!baseURL) throw new Error("The Playwright config must supply a base URL for API sign-in");
  const response = await request.post("/api/auth/sign-in/email", {
    headers: { Origin: new URL(baseURL).origin },
    data: { email, password },
  });
  await expect(response).toBeOK();
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

// A 1×1 PNG exercises the Blob upload without including a photo of a person.
export const EVIDENCE = {
  name: "lab-evidence.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQykwHAAFzAOOPJ/lwAAAAAElFTkSuQmCC", "base64"),
};

/** Submit an operations update from the project workspace or the assigned task. */
export async function submitOpsProgress(page: Page, notes: string, fromTask = false): Promise<{ monthStart: string; today: string; submissionUrl: string }> {
  // Let the form hydrate before typing, since React can otherwise reset date fields.
  await page.waitForLoadState("networkidle");
  const periodEnd = page.getByLabel("Period end");
  const today = await periodEnd.getAttribute("max");
  if (!today) throw new Error("The period end field must provide the latest allowed date");
  const monthStart = `${today.slice(0, 8)}01`;
  await page.getByLabel("Period start").fill(monthStart);
  await periodEnd.fill(today);

  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  const hadapsar = page.getByLabel("Students enrolled, Hadapsar school");
  const hintId = await hadapsar.getAttribute("aria-describedby");
  const hint = hintId ? await page.locator(`[id="${hintId.split(" ")[0]}"]`).innerText() : "Last approved: 0";
  const last = Number(/Last approved: ([\d.]+)/.exec(hint)?.[1] ?? 0);
  await hadapsar.fill(String(last + 10));
  await next.click();
  await next.click();
  await page.getByLabel(fromTask ? "Progress notes (optional)" : "Notes (optional)").fill(notes);
  await page.getByLabel(/^Add photos/).setInputFiles(EVIDENCE);
  await next.click();
  await page.getByRole("button", { name: fromTask ? "Send to Partnership" : "Submit progress" }).click();

  await expect(page).toHaveURL(/\/submissions\//, { timeout: 15_000 });
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  const photo = page.getByRole("img", { name: EVIDENCE.name });
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByText("No report consent", { exact: true })).toBeVisible();
  return { monthStart, today, submissionUrl: page.url() };
}
