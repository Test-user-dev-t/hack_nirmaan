import { describe, expect, it } from "vitest";
import {
  askFeasibilitySchema,
  changeRequestWorkflowQuerySchema,
  createChangeRequestWorkflowSchema,
  createEscalationSchema,
  createInteractionSchema,
  createOpportunitySchema,
  createProposalVersionSchema,
  createTeamSchema,
  draftReportSchema,
  lineItemExpenseSchema,
  opportunityQuerySchema,
  proposalExportQuerySchema,
  readFeatureFlags,
  recordProposalDonorDecisionSchema,
  reportCadenceSchema,
  respondFeasibilitySchema,
  saveLineItemSchema,
  updateUserTeamSchema,
} from "..";

const proposal = {
  needAssessment: "The schools have no computer lab.",
  objectives: "Train teachers and reach 500 students.",
  targetValue: "500",
  unit: "students",
  milestones: [{ key: "training", title: "Training completed", targetDate: "2027-04-30" }],
  lineItems: [{ milestoneKey: "training", title: "Train teachers", startDate: "2027-04-01", dueDate: "2027-04-30", budgetAmount: "12500.00" }],
  budget: "12500.00",
  cashflow: [{ label: "Initial payment", dueOn: "2027-03-31", amount: "12500.00" }],
  timeline: { startDate: "2027-04-01", endDate: "2027-04-30" },
  cadence: { frequency: "YEARLY", dayOfPeriod: 31 },
};

describe("R0 pipeline contracts", () => {
  it("accepts a requirement and parses paging filters without client-controlled workflow fields", () => {
    const requirement = {
      partnerId: "partner-1", programTemplateId: "template-1", title: "Skills training", region: "Pune",
      targetSummary: "Place 500 graduates", targetValue: "500.1250", unit: "placements", periodMonths: 6,
    };
    expect(createOpportunitySchema.parse(requirement)).toEqual(requirement);
    expect(createOpportunitySchema.safeParse({ ...requirement, ownerId: "someone-else" }).success).toBe(false);
    expect(createOpportunitySchema.safeParse({ ...requirement, status: "APPROVED" }).success).toBe(false);
    expect(createOpportunitySchema.safeParse({ ...requirement, periodMonths: 0 }).success).toBe(false);
    expect(opportunityQuerySchema.parse({ status: "FEASIBILITY", limit: "5" }).limit).toBe(5);
    expect(opportunityQuerySchema.safeParse({ status: "ACTIVE" }).success).toBe(false);
  });

  it("validates a feasibility assignee and keeps INR estimates exact", () => {
    expect(askFeasibilitySchema.parse({ requestedFromId: "ops-1", askNote: "  Check the timeline. " }).askNote).toBe("Check the timeline.");
    const response = {
      feasibleTarget: "750", resourcesNeeded: "Two trainers", budgetEstimate: "999999999999.99",
      timelineMonths: 8, response: "Can deliver this in two cohorts.",
    };
    expect(respondFeasibilitySchema.parse(response).budgetEstimate).toBe("999999999999.99");
    for (const invalid of ["1000000000000.00", "1.999", "1e2", "-1", 9.50]) {
      expect(respondFeasibilitySchema.safeParse({ ...response, budgetEstimate: invalid }).success).toBe(false);
    }
  });

  it("validates JSON proposal sections and stable milestone references", () => {
    expect(createProposalVersionSchema.parse(proposal)).toEqual(proposal);
    expect(createProposalVersionSchema.safeParse({ ...proposal, milestones: [] }).success).toBe(false);
    expect(createProposalVersionSchema.safeParse({ ...proposal, milestones: [...proposal.milestones, ...proposal.milestones] }).success).toBe(false);
    expect(createProposalVersionSchema.safeParse({
      ...proposal, timeline: { startDate: "2027-05-01", endDate: "2027-04-01" },
    }).success).toBe(false);
    expect(proposalExportQuerySchema.parse({ format: "docx" }).format).toBe("docx");
    expect(proposalExportQuerySchema.safeParse({ format: "html" }).success).toBe(false);
  });

  it("requires a proposal version, donor name and private evidence key", () => {
    const approval = {
      versionId: "version-1", decision: "APPROVED", decidedOn: "2027-02-28",
      decidedByName: "Donor contact", evidenceBlobKey: "uploads/staff/approval.pdf",
    };
    expect(recordProposalDonorDecisionSchema.parse(approval)).toEqual(approval);
    for (const invalid of [
      { versionId: undefined }, { decidedByName: "" }, { decidedOn: "2027-02-29" },
      { evidenceBlobKey: "https://example.org/file.pdf?sig=secret" }, { evidenceBlobKey: "uploads/../approval.pdf" },
      { recordedById: "someone-else" },
    ]) {
      expect(recordProposalDonorDecisionSchema.safeParse({ ...approval, ...invalid }).success).toBe(false);
    }
  });
});

describe("R0 project workflow contracts", () => {
  it("accepts project or opportunity conversations and rejects ambiguous links", () => {
    const interaction = { occurredAt: "2027-04-20T11:00:00+05:30", type: "WHATSAPP", summary: "Confirmed the dates." };
    expect(createInteractionSchema.parse({
      ...interaction, projectId: "project-1", activityId: "activity-1", mentionedUserIds: ["user-1", "user-1"],
    }).mentionedUserIds).toEqual(["user-1"]);
    expect(createInteractionSchema.parse({ ...interaction, opportunityId: "opp-1" }).attachments).toEqual([]);
    expect(createInteractionSchema.safeParse(interaction).success).toBe(false);
    expect(createInteractionSchema.safeParse({ ...interaction, projectId: "project-1", opportunityId: "opp-1" }).success).toBe(false);
    expect(createInteractionSchema.safeParse({ ...interaction, opportunityId: "opp-1", activityId: "activity-1" }).success).toBe(false);
  });

  it("restricts escalation and team roles and validates optional link and assignment changes", () => {
    const escalation = {
      projectId: "project-1", againstRole: "ops", reason: "Work is blocked", linkedRecord: { type: "ACTIVITY", id: "activity-1" },
    };
    expect(createEscalationSchema.parse(escalation)).toEqual(escalation);
    expect(createEscalationSchema.safeParse({ ...escalation, againstRole: "donor" }).success).toBe(false);
    expect(createEscalationSchema.safeParse({ ...escalation, linkedRecord: { type: "ACTIVITY" } }).success).toBe(false);
    expect(createTeamSchema.parse({ name: "West", role: "partnership" }).name).toBe("West");
    expect(createTeamSchema.safeParse({ name: "Outside", role: "donor" }).success).toBe(false);
    expect(updateUserTeamSchema.parse({ teamId: null })).toEqual({ teamId: null });
    expect(updateUserTeamSchema.safeParse({}).success).toBe(false);
  });

  it("validates change request details and future plan dates", () => {
    const request = { projectId: "project-1", activityId: "activity-1", kind: "EXTRA_FUNDS", reason: "Replace an aging projector." };
    expect(createChangeRequestWorkflowSchema.parse({ ...request, amount: "12500.00" }).activityId).toBe("activity-1");
    expect(createChangeRequestWorkflowSchema.safeParse({ ...request, amount: "0.00" }).success).toBe(false);
    expect(createChangeRequestWorkflowSchema.safeParse({ ...request, kind: "TIMELINE_EXTENSION" }).success).toBe(false);
    expect(changeRequestWorkflowQuerySchema.parse({ status: "FORWARDED_TO_DONOR" }).status).toBe("FORWARDED_TO_DONOR");

    const activity = { title: "Training", startDate: "2027-04-01", dueDate: "2027-04-30", budgetAmount: "200.00" };
    expect(saveLineItemSchema.parse(activity).startDate?.toISOString()).toBe("2027-04-01T00:00:00.000Z");
    expect(saveLineItemSchema.safeParse({ ...activity, startDate: "2027-05-01" }).success).toBe(false);
    expect(lineItemExpenseSchema.parse({
      activityId: "activity-1", category: "Training", description: "Materials", amount: "200.00", spentOn: "2027-04-20",
    }).activityId).toBe("activity-1");
  });

  it("validates report period and supports yearly or shorter cadences", () => {
    for (const frequency of ["MONTHLY", "QUARTERLY", "YEARLY"]) {
      expect(reportCadenceSchema.parse({ frequency, dayOfPeriod: 31 })).toEqual({ frequency, dayOfPeriod: 31 });
    }
    expect(reportCadenceSchema.safeParse({ frequency: "YEARLY", dayOfPeriod: 32 }).success).toBe(false);
    expect(draftReportSchema.safeParse({ periodStart: "2027-04-01", periodEnd: "2027-03-31" }).success).toBe(false);
  });

  it("reads feature defaults and explicit boolean strings", () => {
    expect(readFeatureFlags({ UNRELATED: "yes" })).toEqual({ FEATURE_DONOR_PORTAL: false, FEATURE_FIELD_APP: true });
    expect(readFeatureFlags({ FEATURE_DONOR_PORTAL: "true", FEATURE_FIELD_APP: "false" })).toEqual({
      FEATURE_DONOR_PORTAL: true, FEATURE_FIELD_APP: false,
    });
    expect(() => readFeatureFlags({ FEATURE_DONOR_PORTAL: "yes" })).toThrow();
  });
});
