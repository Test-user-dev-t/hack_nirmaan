import { expect, type Page } from "@playwright/test";

export const PASSWORD = "NirmanDemo123!";
export const USERS = {
  admin: { email: "admin@nirman.org", name: "Admin Coordinator" },
  partnership: { email: "partnership@nirman.org", name: "Partnership Lead" },
  ops: { email: "ops@nirman.org", name: "Field Operations" },
} as const;
export type DemoRole = keyof typeof USERS;

/** The seeded demo project. */
export const PROJECT = "/projects/seed-project-nir-2026-01";

export async function signIn(page: Page, role: DemoRole): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(USERS[role].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}
