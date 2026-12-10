import { expect, it } from "vitest";
import { rollupKpiKey } from "../rollup";

it("groups matching indicators while keeping types, units and counting methods distinct", () => {
  const kpi = { name: "Students Enrolled", unit: "Students", type: "OUTPUT", aggregation: "CUMULATIVE" } as const;
  const key = rollupKpiKey(kpi);
  expect(rollupKpiKey({ ...kpi, name: "students enrolled", unit: "students" })).toBe(key);
  expect(rollupKpiKey({ ...kpi, type: "OUTCOME" })).not.toBe(key);
  expect(rollupKpiKey({ ...kpi, unit: "schools" })).not.toBe(key);
  expect(rollupKpiKey({ ...kpi, aggregation: "INCREMENTAL" })).not.toBe(key);
});
