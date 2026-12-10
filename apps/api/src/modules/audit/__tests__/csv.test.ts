import { expect, it } from "vitest";
import { csvRow } from "../csv";

it("keeps commas, quotes and line breaks in their original cells", () => {
  expect(csvRow(["owner", 'Role, "admin"\nNow active'])).toBe('"owner","Role, ""admin""\nNow active"\r\n');
});

it("neutralizes spreadsheet formulas, including leading whitespace", () => {
  expect(csvRow(["=1+1", " +SUM(1)", "\ttext", "@now", "plain"]))
    .toBe('"\'=1+1","\' +SUM(1)","\'\ttext","\'@now","plain"\r\n');
});
