import { expect, it } from "vitest";
import { endOfFieldWeek } from "../queries";

it("ends the field week on Sunday, including across months and years", () => {
  expect(endOfFieldWeek("2026-12-10")).toBe("2026-12-13");
  expect(endOfFieldWeek("2026-12-13")).toBe("2026-12-13");
  expect(endOfFieldWeek("2026-12-28")).toBe("2027-01-03");
});
