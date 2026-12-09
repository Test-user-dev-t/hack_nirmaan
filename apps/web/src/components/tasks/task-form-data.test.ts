import { describe, expect, it } from "vitest";
import { readTaskForm, readTaskStatusForm } from "./task-form-data";

function assignment() {
  const form = new FormData();
  form.set("projectId", "saksham");
  form.set("assigneeId", "ops-user-id");
  form.set("title", " Verify the Medak evidence ");
  form.set("dueDate", "2026-12-16");
  form.set("priority", "HIGH");
  return form;
}

describe("task payloads", () => {
  it("sends the user ID and date-only deadline with the selected project links", () => {
    const form = assignment();
    form.set("milestoneId", "medak");
    form.set("activityId", "verification");
    expect(readTaskForm(form)).toMatchObject({
      success: true,
      data: {
        projectId: "saksham", assigneeId: "ops-user-id", title: "Verify the Medak evidence",
        dueDate: "2026-12-16", priority: "HIGH", milestoneId: "medak", activityId: "verification",
      },
    });
  });

  it("omits blank optional values when serialised", () => {
    const form = assignment();
    for (const name of ["description", "milestoneId", "activityId"]) form.set(name, "");
    expect(JSON.parse(JSON.stringify(readTaskForm(form).data))).toEqual({
      projectId: "saksham", assigneeId: "ops-user-id", title: "Verify the Medak evidence",
      dueDate: "2026-12-16", priority: "HIGH",
    });
  });

  it("sends a status update with its trimmed note", () => {
    const form = new FormData();
    form.set("status", "BLOCKED");
    form.set("note", " Awaiting school access. ");
    expect(readTaskStatusForm(form)).toMatchObject({
      success: true,
      data: { status: "BLOCKED", note: "Awaiting school access." },
    });
  });
});
