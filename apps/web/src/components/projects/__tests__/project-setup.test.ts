import { describe, expect, it, vi } from "vitest";
import { projectInput, saveProjectSetup, validateSetupStep, type SetupDraft, type SetupProgress } from "../project-setup";

function draft(): SetupDraft {
  return {
    info: { code: "STEM-27", name: "Digital classrooms", startDate: "2027-01-01", endDate: "2027-03-31" },
    funding: { grantId: "grant", fundingAmount: "500000.25" },
    partnershipId: "partnership",
    opsId: "operations",
    templateId: "schools",
    templateTargets: {
      classrooms: { targetValue: "20", deadline: "" },
      teachers: { targetValue: "", deadline: "" },
      workshops: { targetValue: "0", deadline: "2027-02-15" },
    },
    milestones: [{ key: "training", title: "Teacher training", targetDate: "2027-03-01" }],
    indicators: [{
      key: "certificates",
      name: "Teachers certified",
      unit: "teachers",
      targetValue: "80",
      deadline: "2027-03-01",
      type: "OUTPUT",
      aggregation: "CUMULATIVE",
      frequency: "MONTHLY",
      milestoneKey: "training",
    }],
  };
}

describe("project setup", () => {
  it("keeps decimal allocation, sends chosen template targets, and assigns both managers at creation", () => {
    expect(projectInput(draft())).toMatchObject({
      fundingAmount: "500000.25",
      memberIds: ["partnership", "operations"],
      programTemplateId: "schools",
      kpiTargets: [
        { templateKpiId: "classrooms", targetValue: "20" },
        { templateKpiId: "workshops", targetValue: "0", deadline: "2027-02-15" },
      ],
    });
  });

  it("requires valid step data and an Operations Manager", () => {
    const form = draft();
    for (let step = 0; step < 6; step++) expect(validateSetupStep(form, step)).toBeUndefined();

    form.info.endDate = "2026-12-31";
    form.opsId = "";
    form.templateTargets.teachers = { targetValue: "", deadline: "2027-02-15" };
    expect(validateSetupStep(form, 0)?.field).toBe("endDate");
    expect(validateSetupStep(form, 2)?.field).toBe("teachers.targetValue");
    expect(validateSetupStep(form, 5)?.field).toBe("opsId");
  });

  it("retries a failed indicator without recreating the project or its milestone", async () => {
    const form = draft();
    const post = vi.fn()
      .mockResolvedValueOnce({ id: "project" })
      .mockResolvedValueOnce({ id: "milestone" })
      .mockRejectedValueOnce(new Error("Save failed"))
      .mockResolvedValueOnce({ id: "indicator" });
    let progress: SetupProgress = { projectId: null, milestones: {}, indicators: [] };
    const record = (result: SetupProgress) => { progress = result; };

    await expect(saveProjectSetup(form, progress, post, record)).rejects.toThrow("Save failed");
    expect(progress).toEqual({ projectId: "project", milestones: { training: "milestone" }, indicators: [] });
    await expect(saveProjectSetup(form, progress, post, record)).resolves.toBe("project");
    expect(post.mock.calls.map(([path]) => path)).toEqual([
      "/api/projects",
      "/api/projects/project/milestones",
      "/api/projects/project/kpis",
      "/api/projects/project/kpis",
    ]);
    expect(post).toHaveBeenLastCalledWith("/api/projects/project/kpis", expect.objectContaining({ milestoneId: "milestone" }));
  });
});
