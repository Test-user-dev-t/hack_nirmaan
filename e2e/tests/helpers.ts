import { expect, type Page } from "@playwright/test";

export const PASSWORD = process.env.SEED_PASSWORD?.trim() || "NirmanDemo123!";
export const USERS = {
  admin: { email: "admin@nirman.org", home: "/dashboard", heading: "Dashboard" },
  partnership: { email: "partnership@nirman.org", home: "/dashboard", heading: "Dashboard" },
  ops: { email: "ops@nirman.org", home: "/dashboard", heading: "Dashboard" },
  field: { email: "field.hadapsar@nirman.org", home: "/field", heading: "Hadapsar school" },
  donor: { email: "donor.lakshya@example.org", home: "/portal", heading: "Lakshya Trust" },
} as const;
export type DemoRole = keyof typeof USERS;
export const STAFF_ROLES = ["admin", "partnership", "ops"] as const;

/** The seeded demo project. */
export const PROJECT = "/projects/seed-project-nir-2026-01";

export async function signIn(page: Page, role: DemoRole): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(USERS[role].email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(USERS[role].home);
  await expect(page.getByRole("heading", { name: USERS[role].heading, level: 1 })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}
