import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_FORM_STATE } from "../form-state";
import { addMilestoneAction, createProjectAction } from "../project-actions";

vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "session=test" }) }));

function apiAnswers(status: number, body: unknown) {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("project form actions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends the chosen members as a list and opens the new project", async () => {
    const fetch = apiAnswers(201, { id: "p1" });
    vi.stubEnv("API_URL", "http://localhost:4000/");
    const form = new FormData();
    form.set("code", "X-1");
    form.set("$ACTION_KEY", "framework metadata");
    form.append("memberIds", "a");
    form.append("memberIds", "b");

    const state = await createProjectAction(EMPTY_FORM_STATE, form);
    expect(state.redirectTo).toBe("/projects/p1");
    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/api/projects", expect.objectContaining({
      method: "POST",
      headers: { cookie: "session=test", "Content-Type": "application/json" },
    }));
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ code: "X-1", memberIds: ["a", "b"] });
  });

  it("shows field errors from the API on the form", async () => {
    apiAnswers(400, {
      error: { code: "validation_failed", message: "x", fieldErrors: { title: "Title is required." } },
    });
    await expect(addMilestoneAction("p1", EMPTY_FORM_STATE, new FormData())).resolves.toEqual({
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: { title: "Title is required." },
    });
  });
});
