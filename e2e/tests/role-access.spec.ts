import { expect, test, type Page } from "@playwright/test";
import { JOURNEY_USERS, ROLE_PAGES, signInViaApi, type JourneyRole } from "./helpers";

const { people, accountDecisions, accountRequests, tasks, requests, calendar, field, portal, donorReports } = ROLE_PAGES;

const ACCESS_CASES = {
  admin: {
    pages: ["/projects/new"],
    api: ["/api/field/today", "/api/donor/overview"],
    rolePages: [field, portal, donorReports],
  },
  partnership: {
    pages: [],
    api: ["/api/people", "/api/field/today", "/api/donor/overview"],
    rolePages: [people, accountDecisions, accountRequests, field, portal, donorReports],
  },
  ops: {
    pages: ["/reviews", "/projects/new"],
    api: ["/api/reviews/queue", "/api/people", "/api/field/today", "/api/donor/overview"],
    rolePages: [people, accountDecisions, field, portal, donorReports],
  },
  field: {
    pages: ["/reviews", "/projects/new"],
    api: ["/api/reviews/queue", "/api/people", "/api/donor/overview"],
    rolePages: [people, accountDecisions, accountRequests, requests, calendar, portal, donorReports],
  },
  donor: {
    pages: ["/reviews", "/projects/new"],
    api: ["/api/reviews/queue", "/api/people", "/api/field/today"],
    rolePages: [people, accountDecisions, accountRequests, tasks, requests, calendar, field],
  },
} satisfies Record<JourneyRole, { pages: string[]; api: string[]; rolePages: string[] }>;

async function expectForbiddenPage(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  if (response?.status() === 403) return;
  await expect(page, `${path} should redirect to the forbidden page`).toHaveURL(/\/forbidden\/?$/);
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
}

for (const role of Object.keys(JOURNEY_USERS) as JourneyRole[]) {
  const { pages, api, rolePages } = ACCESS_CASES[role];

  test(`${role} is denied other roles' existing surfaces`, async ({ page, baseURL }) => {
    await signInViaApi(page.request, baseURL, JOURNEY_USERS[role].email);

    for (const path of pages) {
      await test.step(path, () => expectForbiddenPage(page, path));
    }

    for (const path of api) {
      const response = await page.request.get(path);
      expect(response.status(), path).toBe(403);
      expect(await response.json(), path).toMatchObject({ error: { code: "forbidden" } });
    }
  });

  test(`${role} is denied the new pages outside its role`, async ({ page, baseURL }) => {
    await signInViaApi(page.request, baseURL, JOURNEY_USERS[role].email);

    for (const path of rolePages) {
      await test.step(path, () => expectForbiddenPage(page, path));
    }
  });
}
