import { describe, expect, it } from "vitest";
import { NOTIFICATION_KINDS } from "@nirman/shared";
import { digestMessage } from "../reminders";
import { escapeHtml, renderEmail } from "../email-template";

const base = { title: "Changes asked for on your update", body: "Open your update to see what to fix.", url: "/field", recipientName: "Asha Patil", appBase: "https://app.example.org" };

describe("notification emails", () => {
  it("has a plain-text version and an HTML version with one clear button", () => {
    const mail = renderEmail({ ...base, kind: "changes_requested" });
    expect(mail.subject).toBe(base.title);
    expect(mail.text).toContain("Hi Asha,");
    expect(mail.text).toContain("https://app.example.org/field");
    expect(mail.html).toContain('href="https://app.example.org/field"');
    expect(mail.html).toContain("Open your update");
    expect(mail.html).toContain("Action needed");
    expect(mail.html.match(/<a /g)?.length).toBe(1);
  });

  it("loads nothing from outside: no images, scripts, styles or tracking", () => {
    for (const kind of NOTIFICATION_KINDS) {
      const { html } = renderEmail({ ...base, kind });
      expect(html).not.toMatch(/<img|<script|<link|<iframe|url\(|@import|src=/i);
    }
  });

  it("escapes everything that came from people, so a name cannot add markup", () => {
    const evil = `<img src=x onerror=alert(1)> "quoted" & 'single'`;
    const mail = renderEmail({ ...base, kind: "funder_question", title: evil, body: evil, recipientName: evil, url: `/a?x=1&y="2"` });
    expect(mail.html).not.toContain("<img");
    expect(mail.html).not.toContain("onerror=alert(1)>");
    expect(mail.html).toContain("&lt;img src=x");
    expect(mail.html).toContain("&amp;");
    expect(mail.html).toContain("&quot;");
    expect(escapeHtml(`<&>"'`)).toBe("&lt;&amp;&gt;&quot;&#39;");
  });

  it("still works without a web address, with no broken link", () => {
    const mail = renderEmail({ ...base, kind: "report_issued", appBase: null });
    expect(mail.html).not.toContain("href=");
    expect(mail.text).toContain("Open the Nirmaan app");
    expect(renderEmail({ ...base, kind: "report_issued", appBase: "https://app.example.org/" }).text).toContain("https://app.example.org/field");
  });

  it("covers every kind, and unknown kinds still render", () => {
    for (const kind of NOTIFICATION_KINDS) expect(renderEmail({ ...base, kind }).html.length).toBeGreaterThan(500);
    expect(renderEmail({ ...base, kind: "something_new" }).html).toContain("Open in Nirmaan");
    expect(renderEmail({ ...base, kind: "report_issued", recipientName: "  " }).text).toContain("Hi there,");
  });

  it("shows the daily digest as a list, one line per project, and never runs past the message limit", () => {
    const alert = (i: number) => ({ projectId: `p${i}`, code: `P-${i}`, name: `Project ${i}`, overdueMilestones: i % 2 ? [{ title: "Setup", targetDate: "2026-12-01" }] : [], staleDays: i % 2 ? null : 14, checksWaiting: i === 2 ? 2 : 0 });
    const digest = { userId: "u", name: "Ops", email: "o@x", date: "2026-12-09", alerts: [1, 2, 3, 4, 5, 6, 7].map(alert) };
    const body = digestMessage(digest);
    expect(body.split("\n")[0]).toBe("7 projects need attention today.");
    expect(body).toContain('- P-1 Project 1: milestone "Setup" is overdue');
    expect(body).toContain("no update for 14 days, 2 updates waiting for a check");
    expect(body).toContain("- and 2 more");
    expect(body.length).toBeLessThanOrEqual(500);
    const mail = renderEmail({ ...base, kind: "daily_digest", title: "Today's reminders", body });
    expect(mail.html.match(/<li /g)?.length).toBe(6);
    expect(mail.text).toContain("  - P-1 Project 1");
    expect(digestMessage({ ...digest, alerts: [alert(1)] }).split("\n")[0]).toBe("1 project needs attention today.");
  });
});
