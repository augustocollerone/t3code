import { describe, expect, it } from "vite-plus/test";
import { buildDemoModel } from "../../demo/demoModel";
import { planBuilding, toBuildingInput } from "../../layout";
import { KINDS } from "../buildingKinds";
import { STATUS_COLOR } from "../status";
import { buildFloorSet } from "./floorSet";
import { GROUP_PALETTE, groupColor } from "./groupColor";
import { themePalette } from "./palette";

describe("floor set budget", () => {
  it.each([15, 40, 60])(
    "stays within 7 draw calls and 60k triangles per floor at %s agents",
    (n) => {
      for (const building of buildDemoModel(n).buildings) {
        const plan = planBuilding(null, toBuildingInput(building));
        const kind = KINDS[building.kind];
        for (const floor of plan.floors) {
          const set = buildFloorSet({
            kind: building.kind,
            floor,
            seats: plan.seats,
            offset: kind.interiorOffset,
            palette: themePalette(building.kind, kind.accent),
          });
          const calls = set.solids.size + (set.screens ? 1 : 0) + (set.holos ? 1 : 0);
          expect(calls).toBeLessThanOrEqual(7);
          expect(set.triangles).toBeLessThan(60_000);
          expect(set.stations).toHaveLength(floor.desks.length);
        }
      }
    },
  );
});

describe("group colours", () => {
  it("are stable per id and stay clear of the status colours", () => {
    expect(groupColor("office-group-0")).toBe(groupColor("office-group-0"));
    const statuses = new Set(Object.values(STATUS_COLOR));
    for (const hex of GROUP_PALETTE) expect(statuses.has(hex)).toBe(false);
    const used = new Set(Array.from({ length: 40 }, (_, i) => groupColor(`g-${i}`)));
    expect(used.size).toBeGreaterThan(3);
  });
});
