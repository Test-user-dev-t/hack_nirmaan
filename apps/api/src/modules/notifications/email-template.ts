import type { NotificationKind } from "@nirman/shared";

/*
 * The email for a notification, as HTML and plain text. Table layout with inline styles, because
 * email clients ignore most modern CSS. No images and nothing loaded from outside, so nobody can
 * tell whether it was opened. Every piece of text is escaped. No money figures: the notification
 * text never has any.
 */

export interface EmailInput {
  kind: string;
  title: string;
  body: string;
  /** In-app path, already checked to start with one slash. */
  url: string;
  recipientName: string;
  /** Public address of the web app, or null when not set. */
  appBase: string | null;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const BUTTON: Partial<Record<NotificationKind, string>> = {
  changes_requested: "Open your update",
  update_verified: "Open your update",
  field_update_received: "Check the update",
  update_ready_for_review: "Review the update",
  blocker_raised: "See the blocker",
  blocker_resolved: "See the update",
  expense_queried: "See the spending",
  report_issued: "Open the report",
  grant_instalment_overdue: "Open the grant",
  report_due_soon: "See report due dates",
  report_overdue: "See report due dates",
  funder_question: "Read the question",
  funder_reply: "Read the reply",
  daily_digest: "Open your dashboard",
};

const LABEL: Partial<Record<NotificationKind, string>> = {
  changes_requested: "Action needed",
  expense_queried: "Action needed",
  field_update_received: "For your check",
  update_ready_for_review: "For your review",
  blocker_raised: "Needs attention",
  report_issued: "New report",
  grant_instalment_overdue: "Overdue payment",
  report_due_soon: "Upcoming deadline",
  report_overdue: "Overdue deadline",
  funder_question: "Question from a funder",
  funder_reply: "Reply from Nirmaan",
  update_verified: "Good news",
  blocker_resolved: "Good news",
  daily_digest: "Daily reminders",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

const firstName = (name: string): string => name.trim().split(/\s+/)[0] || "there";

/** Lines starting with "- " are list items; anything else is a paragraph. */
function blocks(body: string): Array<{ list: boolean; lines: string[] }> {
  const out: Array<{ list: boolean; lines: string[] }> = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const list = line.startsWith("- ");
    const text = list ? line.slice(2) : line;
    const last = out[out.length - 1];
    if (last && last.list === list && list) last.lines.push(text);
    else out.push({ list, lines: [text] });
  }
  return out;
}

export function renderEmail(input: EmailInput): RenderedEmail {
  const kind = input.kind as NotificationKind;
  const link = input.appBase ? `${input.appBase.replace(/\/+$/, "")}${input.url}` : null;
  const button = BUTTON[kind] ?? "Open in Nirmaan";
  const label = LABEL[kind] ?? "Update";
  const greeting = `Hi ${firstName(input.recipientName)},`;
  const parts = blocks(input.body);
  const summary = parts[0]?.lines[0] ?? input.title;

  const text = [
    greeting,
    "",
    input.title,
    "",
    ...parts.flatMap((p) => (p.list ? p.lines.map((l) => `  - ${l}`) : [...p.lines, ""])),
    link ? `${button}: ${link}` : "Open the Nirmaan app to see more.",
    "",
    "You get this email because of your role in Nirmaan's project tracking. You can turn email off in the notification settings in the app.",
  ].join("\n");

  const bodyHtml = parts
    .map((p) =>
      p.list
        ? `<ul style="margin:0 0 16px;padding:0 0 0 20px;color:#334155;font-size:15px;line-height:1.6;">${p.lines.map((l) => `<li style="margin:0 0 6px;">${escapeHtml(l)}</li>`).join("")}</ul>`
        : `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">${p.lines.map(escapeHtml).join("<br>")}</p>`
    )
    .join("");
  const buttonHtml = link
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 8px;"><tr><td style="background:#0f766e;border-radius:6px;"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 22px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">${escapeHtml(button)}</a></td></tr></table><p style="margin:0 0 8px;color:#64748b;font-size:12px;line-height:1.5;word-break:break-all;">Or copy this address: ${escapeHtml(link)}</p>`
    : `<p style="margin:0 0 8px;color:#334155;font-size:15px;">Open the Nirmaan app to see more.</p>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1f5f9;">${escapeHtml(summary)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
<tr><td style="background:#0f766e;padding:18px 28px;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.3px;">Nirmaan</td></tr>
<tr><td style="padding:28px 28px 8px;">
<p style="margin:0 0 6px;color:#0f766e;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">${escapeHtml(label)}</p>
<h1 style="margin:0 0 18px;color:#0f172a;font-size:20px;line-height:1.3;">${escapeHtml(input.title)}</h1>
<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(greeting)}</p>
${bodyHtml}${buttonHtml}
</td></tr>
<tr><td style="padding:20px 28px 26px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:1.6;">You get this email because of your role in Nirmaan's project tracking. You can turn email off in the notification settings in the app.</td></tr>
</table></td></tr></table></body></html>`;

  return { subject: input.title, text, html };
}
