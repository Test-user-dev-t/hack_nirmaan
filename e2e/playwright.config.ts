import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running stack (docker compose or npm run dev) that was seeded with
 * `npm run db:seed && npm run db:seed:demo`. Set E2E_BASE_URL to test another address.
 * E2E_CHROMIUM_EXECUTABLE can point to a preinstalled Chromium binary.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [["list"], ["html", {
    // CI uploads the report from e2e/. Keep generated scripts outside the local lint target.
    outputFolder: process.env.CI ? "playwright-report" : "../playwright-report",
    open: "never",
  }]],
  outputDir: "test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{
    name: "chromium",
    use: {
      ...devices["Desktop Chrome"],
      launchOptions: { executablePath: process.env.E2E_CHROMIUM_EXECUTABLE },
    },
  }],
});
