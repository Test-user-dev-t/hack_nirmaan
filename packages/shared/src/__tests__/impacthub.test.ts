import { describe, expect, it } from "vitest";
import {
  changeRequestSchema,
  escalationSchema,
  interactionSchema,
  opportunitySchema,
  proposalVersionSchema,
} from "../impacthub";

describe("ImpactHub requirement contracts", () => {
  it("requires a donor and structured requirement before an opportunity can be saved", () => {
    expect(opportunitySchema.safeParse({
      partnerId: "partner-1",
      programTemplateId: null,
      title: "Youth employment",
      region: "Hyderabad",
      targetSummary: "1,000 job placements",
      targetValue: "1000",
      unit: "placements",
      periodMonths: 12,
    }).success).toBe(true);
    expect(opportunitySchema.safeParse({ title: "Missing donor" }).success).toBe(false);
  });

  it("requires a linked project or opportunity for interaction logs", () => {
    const common = {
      type: "WHATSAPP",
      occurredAt: "2026-12-09T09:00:00.000Z",
      participants: ["Operations", "Partnerships"],
      summary: "Agreed the revised delivery dates.",
    };
    expect(interactionSchema.safeParse({ ...common, projectId: "project-1" }).success).toBe(true);
    expect(interactionSchema.safeParse(common).success).toBe(false);
  });

  it("requires reason and type for change requests and escalations", () => {
    expect(changeRequestSchema.safeParse({ type: "TIMELINE_DELAY", reason: "Supplier delay" }).success).toBe(true);
    expect(escalationSchema.safeParse({ againstRole: "ops", reason: "Blocked", projectId: "project-1" }).success).toBe(true);
    expect(escalationSchema.safeParse({ againstRole: "donor", reason: "Blocked" }).success).toBe(false);
  });

  it("requires a proposal to contain a need assessment, objective and financial plan", () => {
    expect(proposalVersionSchema.safeParse({
      needAssessment: "Local youth unemployment is high.",
      objectives: ["Train and place youth"],
      milestones: [],
      lineItems: [],
      budget: "250000.00",
      cashflow: [],
      timeline: [],
      cadence: "QUARTERLY",
    }).success).toBe(true);
    expect(proposalVersionSchema.safeParse({ objectives: [], budget: "-3" }).success).toBe(false);
  });
});
