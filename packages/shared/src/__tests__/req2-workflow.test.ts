import { describe, expect, it } from "vitest";
import {
  CHANGE_REQUEST_STATUSES,
  ESCALATION_STATUSES,
  OPPORTUNITY_STATUSES,
  REPORT_STATUSES,
  canTransitionChangeRequest,
  canTransitionEscalation,
  canTransitionOpportunity,
  canTransitionReport,
  createChangeRequestSchema,
  createEscalationSchema,
  createInteractionSchema,
  createOpportunitySchema,
  lineItemExpenseSchema,
  lineItemUpdateSchema,
  opportunityListQuerySchema,
  proposalVersionSchema,
  readFeatureFlags,
  recordDonorDecisionSchema,
  reportCadenceSchema,
} from "../index";

describe("workflow transitions", () => {
  function edges<T extends string>(statuses: readonly T[], canTransition: (from: T, to: T) => boolean) {
    return statuses.flatMap((from) => statuses
      .filter((to) => canTransition(from, to))
      .map((to) => `${from} → ${to}`));
  }

  it("requires feasibility, a sent proposal and approval before conversion, and supports another round", () => {
    expect(edges(OPPORTUNITY_STATUSES, canTransitionOpportunity)).toEqual([
      "REQUIREMENT → FEASIBILITY",
      "FEASIBILITY → NEGOTIATION",
      "NEGOTIATION → FEASIBILITY",
      "NEGOTIATION → PROPOSAL_SENT",
      "PROPOSAL_SENT → APPROVED",
      "PROPOSAL_SENT → DECLINED",
      "APPROVED → CONVERTED",
    ]);
  });

  it("requires forwarding before recording a donor decision, and makes decisions terminal", () => {
    expect(edges(CHANGE_REQUEST_STATUSES, canTransitionChangeRequest)).toEqual([
      "PENDING → FORWARDED_TO_DONOR",
      "PENDING → WITHDRAWN",
      "FORWARDED_TO_DONOR → APPROVED",
      "FORWARDED_TO_DONOR → REJECTED",
      "FORWARDED_TO_DONOR → WITHDRAWN",
    ]);
  });

  it("steps through report versions in order and resolves an escalation once", () => {
    expect(edges(REPORT_STATUSES, canTransitionReport)).toEqual([
      "DRAFT → SUBMITTED",
      "SUBMITTED → FINALISED",
      "FINALISED → SENT",
    ]);
    expect(edges(ESCALATION_STATUSES, canTransitionEscalation)).toEqual(["OPEN → RESOLVED"]);
  });
});

describe("R0 request contracts", () => {
  it("validates pagination and opportunity filters, and rejects a client claiming ownership or status", () => {
    const requirement = {
      partnerId: "partner-1", title: "Teacher training", region: "Pune", targetSummary: "Train 50 teachers",
      targetValue: "50.0000", unit: "teachers", periodMonths: 12,
    };
    expect(createOpportunitySchema.parse(requirement).targetValue).toBe("50.0000");
    expect(createOpportunitySchema.safeParse({ ...requirement, ownerId: "someone", status: "APPROVED" }).success).toBe(false);
    expect(opportunityListQuerySchema.parse({ limit: "10", status: "NEGOTIATION" }).limit).toBe(10);
    expect(opportunityListQuerySchema.safeParse({ limit: ["1", "2"], status: "PENDING" }).success).toBe(false);
  });

  it("keeps proposal JSON dates and INR amounts exact and requires line items to reference their milestone", () => {
    const draft = {
      needAssessment: "Train teachers on new equipment.",
      objectives: [{ description: "Train school teams" }],
      milestones: [{ key: "m1", title: "Training", targetDate: "2027-01-20" }],
      lineItems: [{
        title: "Run workshop", milestoneKey: "m1", startDate: "2027-01-10", dueDate: "2027-01-20",
        budgetAmount: "1250.25",
      }],
      budget: "999999999999.99",
      cashflow: [],
      timeline: { startDate: "2027-01-01", endDate: "2027-06-30" },
      cadence: { frequency: "QUARTERLY", dayOfPeriod: 92 },
    };
    expect(proposalVersionSchema.parse(draft)).toEqual(draft);
    expect(proposalVersionSchema.safeParse({ ...draft, milestones: [] }).success).toBe(false);
    expect(proposalVersionSchema.safeParse({ ...draft, budget: "1000000000000.00" }).success).toBe(false);
    expect(proposalVersionSchema.safeParse({ ...draft, sentById: "someone" }).success).toBe(false);
  });

  it("checks change request details and the date on a donor decision", () => {
    const delay = { type: "TIMELINE_DELAY", reason: "School closed", newDate: "2027-01-10" };
    expect(createChangeRequestSchema.parse(delay).newDate).toEqual(new Date("2027-01-10"));
    expect(createChangeRequestSchema.safeParse({ ...delay, newDate: "2027-02-30" }).success).toBe(false);
    expect(createChangeRequestSchema.safeParse({ type: "BUDGET_OVERRUN", reason: "Extra training", amount: "0.001" }).success).toBe(false);
    const decision = { outcome: "APPROVED", decidedOn: "2027-01-11", donorApproverName: "Donor contact" };
    expect(recordDonorDecisionSchema.parse(decision).decidedOn).toEqual(new Date("2027-01-11"));
    expect(recordDonorDecisionSchema.safeParse({ ...decision, recordedById: "another-user" }).success).toBe(false);
  });

  it("validates project links and timestamps and deduplicates acknowledgement recipients", () => {
    const interaction = {
      type: "NOTE", occurredAt: "2026-12-09T10:00:00+05:30", summary: "Training confirmed",
      acknowledgeUserIds: ["ops-1", "ops-1"],
    };
    expect(createInteractionSchema.safeParse(interaction).success).toBe(false);
    expect(createInteractionSchema.safeParse({ ...interaction, opportunityId: "opp", activityId: "act" }).success).toBe(false);
    const parsed = createInteractionSchema.parse({ ...interaction, projectId: "project" });
    expect(parsed.acknowledgeUserIds).toEqual(["ops-1"]);
    expect(parsed.occurredAt.toISOString()).toBe("2026-12-09T04:30:00.000Z");
    expect(createEscalationSchema.safeParse({ againstRole: "ops", reason: "Delay", linkedType: "ACTIVITY" }).success).toBe(false);
  });

  it("validates date edits, expense precision and the day limit for each cadence", () => {
    expect(lineItemUpdateSchema.safeParse({ startDate: "2027-02-01", dueDate: "2027-01-01" }).success).toBe(false);
    expect(lineItemUpdateSchema.parse({ startDate: null })).toEqual({ startDate: null });
    expect(lineItemExpenseSchema.parse({
      category: "Staff", description: "Training", spentOn: "2027-01-12", amount: "2500.05", activityId: "activity-1",
    }).amount).toBe("2500.05");
    expect(reportCadenceSchema.safeParse({ frequency: "MONTHLY", dayOfPeriod: 32 }).success).toBe(false);
    expect(reportCadenceSchema.safeParse({ frequency: "QUARTERLY", dayOfPeriod: 93 }).success).toBe(false);
    expect(reportCadenceSchema.safeParse({ frequency: "YEARLY", dayOfPeriod: 366 }).success).toBe(true);
  });

  it("defaults feature flags and distinguishes false from an unset variable", () => {
    expect(readFeatureFlags({})).toEqual({ FEATURE_DONOR_PORTAL: false, FEATURE_FIELD_APP: true });
    expect(readFeatureFlags({ FEATURE_DONOR_PORTAL: "true", FEATURE_FIELD_APP: "false" }))
      .toEqual({ FEATURE_DONOR_PORTAL: true, FEATURE_FIELD_APP: false });
    expect(() => readFeatureFlags({ FEATURE_FIELD_APP: "disabled" })).toThrow();
  });
});
