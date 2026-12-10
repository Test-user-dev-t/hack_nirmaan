import { expect, it } from "vitest";
import { auditDiff } from "./audit-diff";

it("includes added, removed and changed fields while ignoring object key order", () => {
  expect(auditDiff(
    { name: "same", removed: null, role: "ops", settings: [{ a: 1, b: 2 }] },
    { name: "same", role: "partnership", settings: [{ b: 2, a: 1 }], added: null },
  )).toEqual({
    fields: ["added", "removed", "role"],
    before: { removed: null, role: "ops" },
    after: { added: null, role: "partnership" },
  });
});
