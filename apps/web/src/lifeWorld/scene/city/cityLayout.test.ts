import { describe, expect, it } from "vite-plus/test";
import { cityLayout } from "./cityLayout";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `b${i}`);

describe("city layout", () => {
  it("keeps the three-building campus of Phase 2", () => {
    expect(Object.values(cityLayout(["workshop", "office", "home"]).slots)).toEqual([
      { x: -16, z: 0, row: 0 },
      { x: 0, z: -7, row: 0 },
      { x: 16, z: 0, row: 0 },
    ]);
  });

  it.each([1, 2, 4, 5, 6, 11])("places %i buildings without overlap inside the campus", (n) => {
    const layout = cityLayout(ids(n));
    const slots = Object.values(layout.slots);
    expect(slots).toHaveLength(n);
    for (const [i, a] of slots.entries()) {
      expect(a.x).toBeGreaterThan(layout.bounds.minX);
      expect(a.x).toBeLessThan(layout.bounds.maxX);
      expect(a.z).toBeGreaterThan(layout.bounds.minZ);
      for (const b of slots.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(15);
    }
    expect(layout.roads).toHaveLength(Math.ceil(n / 5));
  });
});
