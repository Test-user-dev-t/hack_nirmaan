import { describe, expect, it } from "vitest";
import type { ProjectListItem, SubmissionListItem } from "@nirman/shared";
import { accountRequestInput, emptyAccountRequest } from "./account-request-input";
import { returnedUpdates, summarizeAssignedTasks, type TaskDto } from "./ops-data";

const task: TaskDto = {
  id: "task",
  projectId: "project",
  projectName: "Digital classrooms",
  title: "Update classroom progress",
  description: null,
  assignee: { id: "ops", name: "Ops", role: "ops" },
  createdBy: { id: "partnership", name: "Partnership", role: "partnership" },
  dueDate: "2026-12-09",
  priority: "NORMAL",
  status: "TODO",
  milestoneId: null,
  activityId: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

describe("Operations workload", () => {
  it("counts assigned open tasks by date and orders urgent work first", () => {
    const result = summarizeAssignedTasks([
      { ...task, id: "upcoming", dueDate: "2026-12-10", priority: "HIGH" },
      { ...task, id: "due" },
      { ...task, id: "overdue", dueDate: "2026-12-08", status: "BLOCKED" },
      { ...task, id: "due-high", priority: "HIGH" },
      { ...task, id: "done", dueDate: "2026-12-08", status: "DONE" },
    ], "2026-12-09");
    expect(result.dueToday).toBe(2);
    expect(result.overdue).toBe(1);
    expect(result.open.map(({ id }) => id)).toEqual(["overdue", "due-high", "due", "upcoming"]);
  });

  it("only shows returned submissions that have no replacement", () => {
    const project: ProjectListItem = { id: "p", code: "NIR-1", name: "Project", status: "ACTIVE", partners: [], nextMilestoneDate: null };
    const submission: SubmissionListItem = {
      id: "current", periodStart: "2026-11-01", periodEnd: "2026-11-30", submittedAt: "2026-12-01T00:00:00Z",
      submittedByName: "Ops", state: "changes_requested", supersedesId: null, supersededById: null, photoCount: 0,
    };
    expect(returnedUpdates(project, [
      { ...submission, id: "replaced", supersededById: "current" },
      { ...submission, id: "approved", state: "approved" },
      submission,
    ])).toEqual([{ project, submission }]);
  });
});

describe("Field account request input", () => {
  const valid = {
    projectId: "project", siteId: "site", fullName: "  Anita Rao  ", email: "  anita@example.test ",
    reason: " Submit monthly updates. ", phone: " ",
  };

  it("trims the request and omits a blank optional phone in JSON", () => {
    expect(JSON.parse(JSON.stringify(accountRequestInput.parse(valid)))).toEqual({
      projectId: "project", siteId: "site", fullName: "Anita Rao", email: "anita@example.test",
      reason: "Submit monthly updates.",
    });
    expect(accountRequestInput.parse({ ...valid, phone: " +91 12345 67890 " }).phone).toBe("+91 12345 67890");
  });

  it("requires a project, site, name, valid email and reason", () => {
    const result = accountRequestInput.safeParse({ ...emptyAccountRequest, email: "invalid" });
    expect(result.error?.issues.map(({ path }) => path[0])).toEqual(["projectId", "siteId", "fullName", "email", "reason"]);
  });
});
