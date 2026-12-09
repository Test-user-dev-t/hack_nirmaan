/* Builds docs/openapi/openapi.json and openapi.yaml. Request bodies come from the real Zod schemas in
   @nirman/shared, so they cannot drift from what the API accepts. Run: npm run docs:openapi */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import * as shared from "@nirman/shared";
import { decisionInputSchema, evidenceUploadSchema, sendVersionSchema } from "../src/modules/proposals/inputs";

type Method = "get" | "post" | "put" | "patch" | "delete";
type Access = string; // who may call it, in plain words (enforced in the API)

interface Op {
  m: Method;
  p: string;
  tag: string;
  summary: string;
  who: Access;
  body?: z.ZodType;
  /** Body schema is large or built in code; documented as a free object. */
  freeBody?: boolean;
  /** A list that comes a page at a time (limit, cursor, page block). */
  paged?: boolean;
  success?: (200 | 201 | 204)[];
  query?: { name: string; schema: Record<string, unknown>; required?: boolean }[];
}

const S = shared as unknown as Record<string, z.ZodType>;
const STAFF = "admin, partnership, ops (project access applies)";
const MGR = "admin, partnership";
const PIPELINE = "admin, owning partnership, assigned ops (converted project membership applies)";
const OWNER = "owning partnership";
const opportunityFilters = [
  { name: "partnerId", schema: { type: "string" } },
  { name: "status", schema: { type: "string", enum: shared.OPPORTUNITY_STATUSES } },
];
const ops: Op[] = [
  { m: "get", p: "/api/health", tag: "System", summary: "Health probe (public)", who: "public" },
  { m: "post", p: "/api/auth/sign-in/email", tag: "Auth", summary: "Sign in (Better Auth; sets the session cookie)", who: "public", body: S.signInSchema },
  { m: "post", p: "/api/auth/sign-out", tag: "Auth", summary: "Sign out", who: "any signed-in user" },
  { m: "get", p: "/api/me", tag: "Auth", summary: "The signed-in user", who: "any signed-in user" },

  { m: "get", p: "/api/people", tag: "People", summary: "Staff, field coordinators and funder contacts", who: "admin" },
  { m: "post", p: "/api/people", tag: "People", summary: "Create a staff, field or funder account ", who: "admin", body: S.createPersonSchema },
  { m: "patch", p: "/api/people/{userId}/role", tag: "People", summary: "Change a staff role", who: "admin", body: S.updateUserRoleSchema },
  { m: "post", p: "/api/people/{userId}/disable", tag: "People", summary: "Disable an account", who: "admin", body: S.disableUserSchema },
  { m: "post", p: "/api/people/{userId}/enable", tag: "People", summary: "Enable an account", who: "admin" },
  { m: "post", p: "/api/people/contacts/{contactId}/revoke", tag: "People", summary: "Revoke a funder contact", who: "admin" },
  { m: "get", p: "/api/audit", tag: "Audit", summary: "Audit log", who: "admin, compliance partnership", },

  { m: "get", paged: true, p: "/api/opportunities", tag: "Opportunities", summary: "List accessible opportunities", who: PIPELINE, query: opportunityFilters },
  { m: "get", paged: true, p: "/api/partners/{partnerId}/opportunities", tag: "Opportunities", summary: "List accessible opportunities for a donor", who: PIPELINE, query: opportunityFilters.slice(1) },
  { m: "post", p: "/api/opportunities", tag: "Opportunities", summary: "Record a donor requirement", success: [201], who: "partnership", body: S.createOpportunitySchema },
  { m: "get", p: "/api/opportunities/{id}", tag: "Opportunities", summary: "One opportunity, with the donor and proposal ID", who: PIPELINE },
  { m: "patch", p: "/api/opportunities/{id}", tag: "Opportunities", summary: "Edit the requirement before feasibility starts", who: OWNER, body: S.updateOpportunitySchema },
  { m: "delete", p: "/api/opportunities/{id}", tag: "Opportunities", summary: "Delete a draft requirement with no workflow history", success: [204], who: OWNER },
  { m: "get", p: "/api/opportunities/{id}/feasibility", tag: "Opportunities", summary: "Feasibility history, newest first (Ops sees its own rounds)", who: PIPELINE },
  { m: "post", p: "/api/opportunities/{id}/feasibility", tag: "Opportunities", summary: "Ask a named Operations user for a new feasibility round", success: [201], who: OWNER, body: S.askFeasibilitySchema },
  { m: "post", p: "/api/feasibility/{id}/respond", tag: "Opportunities", summary: "Answer an assigned feasibility round once", who: "assigned ops", body: S.respondToFeasibilitySchema },
  { m: "post", p: "/api/opportunities/{id}/convert", tag: "Opportunities", summary: "Convert an approved proposal into a project and grant allocation", success: [200, 201], who: OWNER, body: S.convertOpportunitySchema },
  { m: "post", p: "/api/opportunities/{id}/proposal", tag: "Proposals", summary: "Create the proposal and its first version from the latest feasibility response", success: [201], who: OWNER, body: S.proposalVersionSchema },
  { m: "get", p: "/api/proposals/{id}", tag: "Proposals", summary: "Proposal, versions and donor decisions", who: PIPELINE },
  { m: "post", p: "/api/proposals/{id}/versions", tag: "Proposals", summary: "Append a version", success: [201], who: OWNER, body: S.proposalVersionSchema },
  { m: "get", p: "/api/proposals/{id}/export", tag: "Proposals", summary: "Download the latest or a selected version as PDF or DOCX", who: PIPELINE,
    query: [{ name: "format", required: true, schema: { type: "string", enum: ["pdf", "docx"] } }, { name: "versionId", schema: { type: "string" } }] },
  { m: "post", p: "/api/proposals/{id}/sent", tag: "Proposals", summary: "Record when a specific version was sent", who: OWNER, body: sendVersionSchema },
  { m: "post", p: "/api/proposals/{id}/donor-decision", tag: "Proposals", summary: "Record the donor's decision and attach evidence", success: [201], who: OWNER, body: decisionInputSchema },
  { m: "post", p: "/api/proposals/{id}/evidence/upload-url", tag: "Proposals", summary: "Get a short-lived Blob upload URL for a PDF or image", who: OWNER, body: evidenceUploadSchema },
  { m: "get", p: "/api/proposals/{id}/donor-decisions/{decisionId}/evidence", tag: "Proposals", summary: "Get a short-lived read URL for recorded evidence", who: PIPELINE },

  { m: "get", paged: true, p: "/api/projects", tag: "Projects", summary: "Projects the caller can see (admin: all; others: their memberships)", who: STAFF },
  { m: "get", p: "/api/projects/options", tag: "Projects", summary: "Choices for the create-project form", who: MGR },
  { m: "post", p: "/api/projects", tag: "Projects", summary: "Create a project, optionally from a programme template", who: MGR, body: S.createProjectSchema },
  { m: "get", p: "/api/projects/{id}", tag: "Projects", summary: "Project detail", who: STAFF },
  { m: "post", p: "/api/projects/{id}/milestones", tag: "Projects", summary: "Add a milestone", who: MGR, body: S.addMilestoneSchema },
  { m: "post", p: "/api/projects/{id}/kpis", tag: "Projects", summary: "Add a KPI", who: MGR, body: S.addKpiSchema },
  { m: "post", p: "/api/projects/{id}/kpis/{kpiId}/target", tag: "Projects", summary: "Set a new target (new version)", who: MGR, body: S.changeTargetSchema },
  { m: "get", p: "/api/projects/{id}/members", tag: "Projects", summary: "Project members", who: STAFF },
  { m: "post", p: "/api/projects/{id}/members", tag: "Projects", summary: "Add a member. Ops may add field coordinators only", who: "admin, partnership, ops", body: S.addProjectMemberSchema },
  { m: "delete", p: "/api/projects/{id}/members/{memberId}", tag: "Projects", summary: "Remove a member. Ops may remove field coordinators only", who: "admin, partnership, ops" },

  { m: "get", paged: true, p: "/api/projects/{id}/sites", tag: "Sites and activities", summary: "Sites of a project", who: STAFF },
  { m: "post", p: "/api/projects/{id}/sites", tag: "Sites and activities", summary: "Add a site", who: "admin, partnership, ops", body: S.siteSchema },
  { m: "patch", p: "/api/projects/{id}/sites/{siteId}", tag: "Sites and activities", summary: "Edit a site", who: "admin, partnership, ops", freeBody: true },
  { m: "post", p: "/api/projects/{id}/sites/{siteId}/archive", tag: "Sites and activities", summary: "Archive a site (refused while coordinators are assigned)", who: "admin, partnership, ops" },
  { m: "post", p: "/api/projects/{id}/sites/{siteId}/restore", tag: "Sites and activities", summary: "Restore a site", who: "admin, partnership, ops" },
  { m: "get", p: "/api/projects/{id}/activities", tag: "Sites and activities", summary: "Activities of a project", who: STAFF },
  { m: "post", p: "/api/projects/{id}/milestones/{milestoneId}/activities", tag: "Sites and activities", summary: "Add an activity to a milestone", who: "admin, partnership, ops", body: S.activitySchema },
  { m: "patch", p: "/api/projects/{id}/activities/{activityId}", tag: "Sites and activities", summary: "Edit an activity", who: "admin, partnership, ops", freeBody: true },
  { m: "post", p: "/api/projects/{id}/activities/{activityId}/archive", tag: "Sites and activities", summary: "Archive an activity", who: "admin, partnership, ops" },
  { m: "post", p: "/api/projects/{id}/activities/{activityId}/restore", tag: "Sites and activities", summary: "Restore an activity", who: "admin, partnership, ops" },

  { m: "get", paged: true, p: "/api/projects/{id}/submissions", tag: "Progress", summary: "Progress updates of a project", who: STAFF },
  { m: "get", p: "/api/projects/{id}/submissions/form", tag: "Progress", summary: "What the progress form needs", who: "admin, partnership, ops" },
  { m: "get", p: "/api/projects/{id}/submissions/{submissionId}", tag: "Progress", summary: "One update", who: STAFF },
  { m: "post", p: "/api/projects/{id}/submissions", tag: "Progress", summary: "Submit progress (new row; corrections are new rows)", who: "admin, partnership, ops", freeBody: true },
  { m: "get", p: "/api/field/today", tag: "Field", summary: "What a field coordinator reports now", who: "field" },
  { m: "get", paged: true, p: "/api/field/submissions", tag: "Field", summary: "Own updates and their state", who: "field" },
  { m: "get", p: "/api/field/submissions/{submissionId}", tag: "Field", summary: "One own update", who: "field" },
  { m: "post", p: "/api/field/submissions", tag: "Field", summary: "Send a monthly update. Include a clientId (8-64 characters) so a retry returns the first copy (200) instead of storing it twice (201 on first send). capturedAt is the phone's own time; the server records its own", who: "field", freeBody: true },
  { m: "get", p: "/api/field/blockers", tag: "Field", summary: "Own blockers, open first", who: "field" },
  { m: "post", p: "/api/field/blockers", tag: "Field", summary: "Raise a blocker about your site as it happens (staff see it and resolve it). clientId makes retries safe", who: "field", body: S.fieldBlockerSchema },
  { m: "post", p: "/api/field/submissions/{submissionId}/correct", tag: "Field", summary: "Correct an update (new row)", who: "field", freeBody: true },

  { m: "get", paged: true, p: "/api/checks/queue", tag: "Review", summary: "Field updates waiting for the first check", who: "admin, ops" },
  { m: "post", p: "/api/submissions/{id}/checks", tag: "Review", summary: "First check by operations: pass, or ask for changes. Not the checker's own work", who: "admin, ops", body: S.submissionCheckSchema },
  { m: "get", paged: true, p: "/api/reviews/queue", tag: "Review", summary: "Updates waiting for final review (field updates only after a passed first check)", who: MGR },
  { m: "post", p: "/api/submissions/{id}/reviews", tag: "Review", summary: "Final decision. Only approved data reaches reports", who: MGR, body: S.reviewSchema },
  { m: "get", paged: true, p: "/api/projects/{id}/comments", tag: "Review", summary: "Comments and blockers", who: STAFF },
  { m: "post", p: "/api/projects/{id}/comments", tag: "Review", summary: "Add a comment or blocker", who: "admin, partnership, ops", body: S.commentSchema },
  { m: "post", p: "/api/projects/{id}/comments/{commentId}/resolve", tag: "Review", summary: "Resolve a blocker", who: "admin, partnership, ops" },

  { m: "get", p: "/api/projects/{id}/money", tag: "Money", summary: "Funds, spending (with check state) and balances", who: STAFF },
  { m: "post", p: "/api/projects/{id}/money/receipts", tag: "Money", summary: "Record money received", who: MGR, body: S.receiptSchema },
  { m: "post", p: "/api/projects/{id}/money/receipts/{receiptId}/correct", tag: "Money", summary: "Correct a receipt (reversal row)", who: MGR, body: S.receiptCorrectionSchema },
  { m: "post", p: "/api/projects/{id}/money/expenses", tag: "Money", summary: "Record spending", who: "admin, partnership, ops", body: S.expenseSchema },
  { m: "post", p: "/api/projects/{id}/money/expenses/{expenseId}/checks", tag: "Money", summary: "Verify or query spending. Admin or partnership; never the recorder's own spending", who: "admin, partnership", body: S.expenseCheckSchema },
  { m: "get", paged: true, p: "/api/expense-checks/queue", tag: "Money", summary: "Spending not yet verified", who: "admin, partnership" },

  { m: "get", paged: true, p: "/api/partners", tag: "Funders", summary: "Funders (corporate, foundation, individual, government, intermediary)", who: MGR },
  { m: "post", p: "/api/partners", tag: "Funders", summary: "Add a funder", who: MGR, body: S.partnerSchema },
  { m: "get", p: "/api/partners/portfolio", tag: "Funders", summary: "Funder portfolio: money split by domestic and FCRA", who: MGR },
  { m: "get", p: "/api/partners/{partnerId}", tag: "Funders", summary: "One funder", who: MGR },
  { m: "put", p: "/api/partners/{partnerId}", tag: "Funders", summary: "Edit a funder", who: MGR, body: S.partnerSchema },
  { m: "post", p: "/api/partners/{partnerId}/grants", tag: "Funders", summary: "Add a grant (fund origin, restriction, on behalf of, unit cost)", who: MGR, body: S.grantSchema },
  { m: "get", p: "/api/grants/{grantId}", tag: "Funders", summary: "One grant", who: MGR },
  { m: "put", p: "/api/grants/{grantId}", tag: "Funders", summary: "Edit a grant. Origin is locked once money is received", who: MGR, body: S.grantSchema },
  { m: "put", p: "/api/grants/{grantId}/funding/{projectId}", tag: "Funders", summary: "Allocate grant money to a project", who: MGR, body: S.fundingSchema },
  { m: "get", p: "/api/grants/{grantId}/instalments", tag: "Funders", summary: "Expected instalments", who: MGR },
  { m: "post", p: "/api/grants/{grantId}/instalments", tag: "Funders", summary: "Plan instalments", who: MGR, body: S.instalmentSchema },
  { m: "post", p: "/api/grants/{grantId}/instalments/{instalmentId}/cancel", tag: "Funders", summary: "Cancel an instalment plan row", who: MGR, body: S.cancelPlanSchema },

  { m: "get", p: "/api/programs", tag: "Programmes", summary: "Programme templates", who: MGR },
  { m: "post", p: "/api/programs", tag: "Programmes", summary: "Create a programme template", who: MGR, body: S.programTemplateSchema },
  { m: "get", p: "/api/programs/{templateId}", tag: "Programmes", summary: "One programme with its leads", who: MGR },
  { m: "put", p: "/api/programs/{templateId}", tag: "Programmes", summary: "Edit a programme (projects already made are unaffected)", who: MGR, body: S.programTemplateSchema },
  { m: "post", p: "/api/programs/{templateId}/archive", tag: "Programmes", summary: "Archive", who: MGR },
  { m: "post", p: "/api/programs/{templateId}/restore", tag: "Programmes", summary: "Restore", who: MGR },
  { m: "get", p: "/api/programs/{templateId}/rollup", tag: "Programmes", summary: "One programme across its projects: KPIs (approved only), funders by origin, money, states", who: MGR },
  { m: "get", p: "/api/catalog/expense-categories", tag: "Catalog", summary: "Expense categories", who: STAFF },
  { m: "post", p: "/api/catalog/expense-categories", tag: "Catalog", summary: "Add an expense category", who: "admin", body: S.expenseCategorySchema },
  { m: "post", p: "/api/catalog/expense-categories/{id}/archive", tag: "Catalog", summary: "Archive", who: "admin" },
  { m: "post", p: "/api/catalog/expense-categories/{id}/restore", tag: "Catalog", summary: "Restore", who: "admin" },
  { m: "get", p: "/api/catalog/report-kinds", tag: "Catalog", summary: "Report kinds", who: STAFF },
  { m: "post", p: "/api/catalog/report-kinds", tag: "Catalog", summary: "Add a report kind", who: "admin", body: S.reportKindSchema },
  { m: "post", p: "/api/catalog/report-kinds/{id}/archive", tag: "Catalog", summary: "Archive", who: "admin" },
  { m: "post", p: "/api/catalog/report-kinds/{id}/restore", tag: "Catalog", summary: "Restore", who: "admin" },

  { m: "get", p: "/api/notifications", tag: "Notifications", summary: "Own inbox, newest first. Query: limit, before (older), since (catch up after being offline), unreadOnly", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "get", p: "/api/notifications/unread-count", tag: "Notifications", summary: "Number of unread messages", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "post", p: "/api/notifications/{id}/read", tag: "Notifications", summary: "Mark one own message as read", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "post", p: "/api/notifications/read-all", tag: "Notifications", summary: "Mark all own messages as read", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "get", p: "/api/notifications/preferences", tag: "Notifications", summary: "Own push and email choices, and whether the server can send them", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "put", p: "/api/notifications/preferences", tag: "Notifications", summary: "Turn push or email on or off (the inbox is always on)", who: "any signed-in user (staff, field agent, funder contact), own inbox only", body: S.notificationPreferenceSchema },
  { m: "get", p: "/api/notifications/push/public-key", tag: "Notifications", summary: "The key a browser needs to register for push (null when push is not set up)", who: "any signed-in user (staff, field agent, funder contact), own inbox only" },
  { m: "post", p: "/api/notifications/push/subscribe", tag: "Notifications", summary: "Register this device for push. Only the browsers' own push services are accepted", who: "any signed-in user (staff, field agent, funder contact), own inbox only", body: S.pushSubscribeSchema },
  { m: "post", p: "/api/notifications/push/unsubscribe", tag: "Notifications", summary: "Remove this device", who: "any signed-in user (staff, field agent, funder contact), own inbox only", body: S.pushUnsubscribeSchema },
  { m: "get", p: "/api/ops/overview", tag: "Operations", summary: "What to chase: sites not reported, changes requested, awaiting first check, blockers, spending", who: "admin, partnership, ops" },
  { m: "get", p: "/api/dashboard/summary", tag: "Dashboard", summary: "Dashboard summary", who: STAFF },
  { m: "get", p: "/api/dashboard/projects/{id}/kpis", tag: "Dashboard", summary: "KPI progress of a project", who: STAFF },

  { m: "get", paged: true, p: "/api/projects/{id}/reports", tag: "Reports", summary: "Finalised reports", who: STAFF },
  { m: "get", p: "/api/projects/{id}/reports/dues", tag: "Reports", summary: "Reports due", who: STAFF },
  { m: "post", p: "/api/projects/{id}/reports/dues", tag: "Reports", summary: "Add a report due", who: MGR, body: S.reportDueSchema },
  { m: "post", p: "/api/projects/{id}/reports/dues/{dueId}/cancel", tag: "Reports", summary: "Cancel a due", who: MGR },
  { m: "get", p: "/api/projects/{id}/reports/preview", tag: "Reports", summary: "Preview from approved data", who: STAFF },
  { m: "post", p: "/api/projects/{id}/reports", tag: "Reports", summary: "Finalise a report (snapshot + PDF)", who: MGR, body: S.reportPeriodSchema },
  { m: "get", p: "/api/projects/{id}/reports/{reportId}", tag: "Reports", summary: "One report", who: STAFF },
  { m: "get", p: "/api/projects/{id}/reports/{reportId}/download", tag: "Reports", summary: "Download PDF or Excel", who: STAFF },
  { m: "get", p: "/api/reports/{snapshotId}/issue", tag: "Reports", summary: "Issue state of a report", who: MGR },
  { m: "get", p: "/api/reports/{snapshotId}/threads", tag: "Reports", summary: "Every funder's conversation and acknowledgements on a report", who: MGR },
  { m: "post", p: "/api/reports/{snapshotId}/replies", tag: "Reports", summary: "Reply to one funder (issued reports only)", who: MGR, body: S.staffReportReplySchema },
  { m: "post", p: "/api/reports/{snapshotId}/issue", tag: "Reports", summary: "Issue a report to the funder", who: MGR },

  { m: "get", paged: true, p: "/api/storage/photos", tag: "Storage", summary: "Photos with consent state", who: STAFF },
  { m: "post", p: "/api/storage/upload-url", tag: "Storage", summary: "Short-lived upload URL (direct to Blob)", who: "admin, partnership, ops, field", body: S.uploadUrlRequestSchema },
  { m: "post", p: "/api/storage/confirm", tag: "Storage", summary: "Confirm an upload", who: "admin, partnership, ops, field", freeBody: true },
  { m: "get", p: "/api/storage/read-url", tag: "Storage", summary: "Short-lived read URL (blobs are private)", who: STAFF },

  { m: "get", p: "/api/donor/overview", tag: "Funder portal", summary: "A funder contact's projects", who: "donor" },
  { m: "get", p: "/api/donor/projects/{projectId}", tag: "Funder portal", summary: "One funded project (approved data only)", who: "donor" },
  { m: "get", paged: true, p: "/api/donor/reports", tag: "Funder portal", summary: "Issued reports", who: "donor" },
  { m: "get", p: "/api/donor/reports/{snapshotId}/thread", tag: "Funder portal", summary: "Your funder's conversation and acknowledgements on an issued report (staff appear as Nirmaan team)", who: "donor" },
  { m: "post", p: "/api/donor/reports/{snapshotId}/acknowledge", tag: "Funder portal", summary: "Confirm you received and read an issued report (once per person)", who: "donor", body: S.acknowledgeReportSchema },
  { m: "post", p: "/api/donor/reports/{snapshotId}/messages", tag: "Funder portal", summary: "Ask a question about an issued report", who: "donor", body: S.reportMessageSchema },
  { m: "get", p: "/api/donor/reports/{snapshotId}/download", tag: "Funder portal", summary: "Download an issued report", who: "donor" },
];

const errorSchema = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", example: "validation_failed" },
        message: { type: "string" },
        fieldErrors: { type: "object", additionalProperties: { type: "string" } },
      },
    },
  },
};

const errors = ["400", "401", "403", "404", "409"].reduce<Record<string, unknown>>((all, code) => {
  all[code] = { description: code === "401" ? "No session" : code === "403" ? "Role or project access refused" : "Error", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
  return all;
}, {});

/** Every paged list takes the same three query settings and returns a `page` block next to its list. */
function pageParams(path: string) {
  const opportunitySearch = path.endsWith("/opportunities");
  const searchable = path === "/api/projects" || path === "/api/partners" || opportunitySearch;
  return [
    { name: "limit", in: "query", required: false, description: "Rows per page, 1 to 100 (default 50).", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
    { name: "cursor", in: "query", required: false, description: "`page.nextCursor` from the previous response. Opaque; an invalid one is refused with 400.", schema: { type: "string" } },
    ...(searchable ? [{ name: "q", in: "query", required: false, description: opportunitySearch ? "Search title, region or donor." : "Search text (name or code).", schema: { type: "string", maxLength: 100 } }] : []),
  ];
}

const paths: Record<string, Record<string, unknown>> = {};
for (const op of ops) {
  const params: Record<string, unknown>[] = [...op.p.matchAll(/\{(\w+)\}/g)].map((x) => ({ name: x[1], in: "path", required: true, schema: { type: "string" } }));
  params.push(...(op.query ?? []).map(({ name, schema, required = false }) => ({ name, in: "query", required, schema })));
  const body = op.body
    ? { schema: z.toJSONSchema(op.body, { io: "input", unrepresentable: "any" }) }
    : op.freeBody
      ? { schema: { type: "object", additionalProperties: true } }
      : null;
  const descriptions = { 200: "OK", 201: "Created", 204: "No content" };
  const responses = Object.fromEntries((op.success ?? [200]).map((code) => [code, { description: descriptions[code] }]));
  (paths[op.p] ??= {})[op.m] = {
    tags: [op.tag],
    summary: op.summary,
    description: `Who: ${op.who}.` + (op.who === "public" ? "" : " Order of checks: session, then role and project access, then input validation."),
    ...(params.length || op.paged ? { parameters: [...params, ...(op.paged ? pageParams(op.p) : [])] } : {}),
    ...(body ? { requestBody: { required: true, content: { "application/json": body } } } : {}),
    responses: { ...responses, ...(op.who === "public" ? {} : errors) },
    ...(op.who === "public" ? { security: [] } : {}),
    "x-roles": op.who,
  };
}

const doc = {
  openapi: "3.1.0",
  info: {
    title: "Nirmaan CSR tracker API",
    version: "0.2.0",
    description:
      "Roles: admin, partnership manager, ops manager (staff); field agents; funder contacts. " +
      "Only approved data reaches reports. KPI submissions, spending and review/check decisions are append-only: a correction is a new row.",
  },
  // Relative, so "Try it out" calls the address the page was opened from.
  servers: [{ url: "/" }],
  security: [{ cookieAuth: [] }],
  components: {
    securitySchemes: { cookieAuth: { type: "apiKey", in: "cookie", name: "better-auth.session_token" } },
    schemas: { Error: errorSchema },
  },
  paths,
};

function yaml(value: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  const scalar = (v: unknown) => (typeof v === "string" ? JSON.stringify(v) : String(v));
  if (Array.isArray(value)) {
    if (value.length === 0) return " []";
    return "\n" + value.map((v) => `${pad}-${typeof v === "object" && v !== null ? yaml(v, indent + 1).replace(/^\n\s*/, " ") : " " + scalar(v)}`).join("\n");
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return " {}";
    return "\n" + entries.map(([k, v]) => `${pad}${JSON.stringify(k)}:${typeof v === "object" && v !== null ? yaml(v, indent + 1) : " " + scalar(v)}`).join("\n");
  }
  return " " + scalar(value);
}

const out = resolve(import.meta.dirname, "../../../docs/openapi");
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, "openapi.json"), JSON.stringify(doc, null, 2) + "\n");
writeFileSync(resolve(out, "openapi.yaml"), yaml(doc).replace(/^\n/, "") + "\n");
console.log(`Wrote ${ops.length} operations to docs/openapi/`);
