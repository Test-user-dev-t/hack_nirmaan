import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MeResponse, OpportunityDto, Role } from "@nirman/shared";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import AdminLayout from "@/app/(authenticated)/admin/layout";
import EscalationsPage from "@/app/(authenticated)/admin/escalations/page";
import OversightPage from "@/app/(authenticated)/admin/oversight/page";
import TeamsPage from "@/app/(authenticated)/admin/teams/page";
import PipelinePage from "@/app/(authenticated)/(opportunity-workspace)/pipeline/page";
import OpportunityPage from "@/app/(authenticated)/(opportunity-workspace)/opportunities/[id]/page";
import FeasibilityPage from "@/app/(authenticated)/(opportunity-workspace)/feasibility/page";
import { readWorkflowList } from "./workflow-api";

vi.mock("@/lib/session", () => ({ requireServerSession: vi.fn() }));
vi.mock("@/lib/api-server", () => ({ apiGet: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(path); },
  useRouter: () => ({}),
}));

const time = "2026-12-09T12:00:00Z";
const opportunity: OpportunityDto = {
  id: "opportunity-1", title: "Evening skills classes", partnerId: "partner-1", programTemplateId: "programme-1",
  region: "Pune", targetSummary: "Train local graduates", targetValue: "50", unit: "participants", periodMonths: 4,
  ownerId: "partnership-1", status: "FEASIBILITY", convertedProjectId: null, createdAt: time, updatedAt: time,
};
const round = {
  id: "round-1", opportunityId: opportunity.id, opportunity, round: 1, askedById: opportunity.ownerId,
  requestedFromId: "ops-1", askNote: "Estimate the training resources", respondedAt: null, createdAt: time,
};

const urlData = new Map<string, unknown>([
  ["/api/opportunities", { opportunities: [opportunity] }],
  ["/api/projects/options", { grants: [], programs: [], users: [] }],
  ["/api/partners", { partners: [] }],
  ["/api/partners/partner-1", { partner: { name: "Funder", grants: [] } }],
  ["/api/opportunities/opportunity-1", { opportunity, feasibilityRounds: [round], proposalId: null }],
  ["/api/escalations?status=OPEN", { items: [{
    id: "escalation-1", projectId: "project-1", status: "OPEN", againstRole: "ops", createdAt: time,
    reason: "The teams disagree on the handover date",
  }] }],
  ["/api/escalations?status=RESOLVED", { items: [] }],
  ["/api/oversight/flags", { flags: [{
    kind: "OVERDUE_REPORT", projectId: "project-1", reportDueId: "report-1", dueOn: "2026-12-05",
  }] }],
  ["/api/projects", { projects: [{ id: "project-1", name: "Skills delivery" }] }],
  ["/api/teams", { teams: [{ id: "team-1", name: "Training team", role: "ops", updatedAt: time }] }],
  ["/api/people", { staff: [] }],
]);

const routes = [
  { path: "/pipeline", role: "partnership", render: PipelinePage, data: "Evening skills classes", empty: "No opportunities are available yet." },
  {
    path: "/opportunities/opportunity-1", role: "partnership",
    render: () => OpportunityPage({ params: Promise.resolve({ id: opportunity.id }) }),
    data: "Estimate the training resources", empty: "This opportunity is unavailable.",
  },
  { path: "/feasibility", role: "ops", render: FeasibilityPage, data: "Submit response", empty: "No feasibility requests are assigned to you." },
  { path: "/admin/escalations", role: "admin", render: EscalationsPage, data: "The teams disagree", empty: "No open escalations." },
  { path: "/admin/oversight", role: "admin", render: OversightPage, data: "Skills delivery", empty: "No oversight flags to review." },
  { path: "/admin/teams", role: "admin", render: TeamsPage, data: "Training team", empty: "No teams are available yet." },
] as const;

function sessionAs(role: Role): MeResponse {
  return { user: { id: `${role}-1`, role, email: `${role}@example.test`, name: role }, sessionId: "session" };
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.resetAllMocks();
  vi.mocked(apiGet).mockImplementation(async (url) => {
    if (!urlData.has(url)) throw new Error(`Unexpected API call: ${url}`);
    return urlData.get(url) as never;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe.each(routes)("$path", ({ role, render, data, empty }) => {
  it("shows data returned by the API to an authorised user", async () => {
    vi.mocked(requireServerSession).mockResolvedValue(sessionAs(role));
    expect(renderToStaticMarkup(await render())).toContain(data);
  });

  it("preserves an API permission denial", async () => {
    vi.mocked(requireServerSession).mockResolvedValue(sessionAs(role));
    vi.mocked(apiGet).mockRejectedValue(new ApiRequestError(403, "forbidden", "Access denied"));
    await expect(render()).rejects.toThrow("/forbidden");
  });

  it("shows the empty state while the endpoint is unavailable", async () => {
    vi.mocked(requireServerSession).mockResolvedValue(sessionAs(role));
    vi.mocked(apiGet).mockRejectedValue(new ApiRequestError(404, "not_found", "Missing route"));
    expect(renderToStaticMarkup(await render())).toContain(empty);
  });
});

it("redirects a non-admin before showing admin content", async () => {
  vi.mocked(requireServerSession).mockResolvedValue(sessionAs("ops"));
  await expect(AdminLayout({ children: null })).rejects.toThrow("/forbidden");
});

it("redirects a funder away from opportunity detail without fetching its data", async () => {
  vi.mocked(requireServerSession).mockResolvedValue(sessionAs("donor"));
  await expect(OpportunityPage({ params: Promise.resolve({ id: opportunity.id }) })).rejects.toThrow("/forbidden");
  expect(apiGet).not.toHaveBeenCalled();
});

it("reads all pages and forwards cursors without interpreting them", async () => {
  vi.mocked(apiGet).mockResolvedValueOnce({ escalations: [1], page: { nextCursor: "second page" } })
    .mockResolvedValueOnce({ escalations: [2], page: { nextCursor: null } });
  await expect(readWorkflowList("/api/escalations?status=OPEN", "escalations")).resolves.toEqual([1, 2]);
  expect(apiGet).toHaveBeenLastCalledWith("/api/escalations?status=OPEN&cursor=second+page");
});
