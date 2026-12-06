import { describe, expect, it } from "vitest";
import type { KpiProgress } from "@nirman/shared";
import { impactFigures } from "../impact-band";

const kpi = (name: string, unit: string, type: KpiProgress["type"], achieved: string) =>
  ({ kpiId: name, name, unit, type, aggregation: "CUMULATIVE", achieved, target: "100" }) as unknown as KpiProgress;

describe("impactFigures", () => {
  it("adds approved outcomes with the same unit across projects", () => {
    const result = impactFigures([[kpi("Students enrolled", "students", "OUTCOME", "345")], [kpi("Students enrolled", "students", "OUTCOME", "55")]]);
    expect(result).toEqual([{ label: "Students enrolled", value: 400 }]);
  });

  it("never mixes units and ignores activity and output KPIs", () => {
    const result = impactFigures([
      [kpi("Students enrolled", "students", "OUTCOME", "345"), kpi("Sessions held", "sessions", "ACTIVITY", "20")],
      [kpi("People screened", "people", "OUTCOME", "940"), kpi("Camps held", "camps", "OUTPUT", "6")],
    ]);
    expect(result).toEqual([
      { label: "People screened", value: 940 },
      { label: "Students enrolled", value: 345 },
    ]);
  });

  it("labels a unit by its unit name when several KPIs share it", () => {
    const result = impactFigures([[kpi("Girls enrolled", "students", "OUTCOME", "10"), kpi("Boys enrolled", "students", "OUTCOME", "12")]]);
    expect(result).toEqual([{ label: "Students", value: 22 }]);
  });
});
