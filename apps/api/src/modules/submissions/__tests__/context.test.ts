import { Prisma } from "@prisma/client";
import { expect, it } from "vitest";
import { latestReportedValues } from "../context";

it("uses the newest approved entry for each indicator and site", () => {
  const value = (kpiId: string, siteId: string | null, amount: number) =>
    ({ kpiId, siteId, value: new Prisma.Decimal(amount) });

  expect(latestReportedValues([
    { kpiValues: [value("students", "north", 12), value("sessions", "north", 0)] },
    { kpiValues: [value("students", "north", 8), value("students", "south", 4), value("sessions", null, 7)] },
  ])).toEqual([
    { kpiId: "students", siteId: "north", value: "12" },
    { kpiId: "sessions", siteId: "north", value: "0" },
    { kpiId: "students", siteId: "south", value: "4" },
    { kpiId: "sessions", siteId: null, value: "7" },
  ]);
});
