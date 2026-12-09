import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { EVIDENCE, PROJECT, signIn, signOut } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

test("project staff log a call, acknowledge it and escalate a blocker", async ({ page }) => {
  const summary = `Call about the classroom handover ${randomUUID()}`;
  const conversation = `${PROJECT}?tab=conversation`;
  await signIn(page, "ops");
  const interactions = await page.request.get(`/api${PROJECT}/interactions`);
  test.skip(interactions.status() === 404, "Requires the R3 project communication API");
  await expect(interactions).toBeOK();

  await page.goto(conversation);
  await page.getByLabel("Type", { exact: true }).selectOption("CALL");
  await page.getByLabel("When it happened (local time)").fill("2026-12-01T14:30");
  await page.getByLabel("Participants").fill("Operations, Partnerships");
  await page.getByLabel("Summary", { exact: true }).fill(summary);
  await page.getByLabel("Attachments (optional)").setInputFiles(EVIDENCE);
  await page.getByRole("checkbox", { name: "Partnership Lead" }).check();
  const [created] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/interactions"),
    page.getByRole("button", { name: "Log interaction" }).click(),
  ]);
  expect(created.ok()).toBe(true);
  const logged = page.getByRole("listitem").filter({ has: page.getByText(summary, { exact: true }) });
  await expect(logged).toBeVisible();
  const cardId = await logged.getAttribute("id");
  expect(cardId).toMatch(/^interaction-.+/);
  const id = cardId!.slice("interaction-".length);
  expect((await page.request.post(`/api/interactions/${id}/ack`, { data: {} })).status()).toBe(403);
  await page.getByRole("link", { name: "Meeting", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("type") === "MEETING");
  await expect(page.getByText(summary, { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Call", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("type") === "CALL");
  await expect(page.getByText(summary, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Escalate", exact: true }).click();
  await page.getByLabel("Reason for escalating").fill("We need Admin to help agree a handover date.");
  await page.getByRole("button", { name: "Send to Admin" }).click();
  await expect(page.getByText("Escalation sent to Admin.", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate<number>("document.documentElement.scrollWidth - document.documentElement.clientWidth")).toBe(0);
  await page.getByRole("button", { name: "Open menu" }).click();
  await signOut(page);

  await signIn(page, "partnership");
  const inbox = page.locator("#needs-acknowledgement");
  const item = inbox.getByRole("listitem").filter({ hasText: summary });
  await item.getByRole("link", { name: "Open conversation" }).click();
  const entry = page.locator(`#interaction-${id}`);
  await entry.getByRole("button", { name: `Get link for ${EVIDENCE.name}` }).click();
  await expect(entry.getByRole("link", { name: `Open ${EVIDENCE.name} (new tab)` })).toBeVisible();
  await entry.getByRole("button", { name: "Acknowledge", exact: true }).click();
  await expect(entry.getByText(/You · Acknowledged/)).toBeVisible();
  await page.goto("/dashboard");
  await expect(inbox.getByText(summary, { exact: true })).toHaveCount(0);
});
