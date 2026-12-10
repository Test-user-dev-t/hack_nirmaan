import { Prisma } from "@prisma/client";
import { expect, it } from "vitest";
import { compareApprovedValue, latestApprovedValues } from "../comparison";

it("keeps the latest approved figure for each KPI and site, including older values missing from the newest update", () => {
  const value = (kpiId: string, siteId: string | null, amount: number) => ({ kpiId, siteId, value: new Prisma.Decimal(amount) });
  const values = latestApprovedValues([
    { kpiValues: [value("a", "north", 9), value("a", null, 8)] },
    { kpiValues: [value("a", "north", 2), value("a", "south", 3), value("b", "north", 4)] },
  ]);
  expect([...values.values()].map(String)).toEqual(["9", "8", "3", "4"]);
});


it("distinguishes first, equal and changed figures and subtracts decimals precisely", () => {
  const current = new Prisma.Decimal("2.0002");
  expect(compareApprovedValue(current, undefined)).toMatchObject({ previous: null, difference: null, change: "new" });
  expect(compareApprovedValue(current, current)).toMatchObject({ difference: 0, change: "same" });
  expect(compareApprovedValue(current, new Prisma.Decimal("2.0001"))).toMatchObject({ difference: 0.0001, change: "up" });
  expect(compareApprovedValue(current, new Prisma.Decimal("2.0003"))).toMatchObject({ difference: -0.0001, change: "down" });
});
