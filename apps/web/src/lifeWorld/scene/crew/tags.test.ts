import { describe, expect, it } from "vite-plus/test";
import { buildDemoModel } from "../../demo/demoModel";
import { compactPlan, toBuildingInput } from "../../layout";
import { layoutTags, overlaps, tagText } from "./tags";
import { placePets } from "./pet";

describe("floor tags", () => {
  it("keeps 23 competing tags and a selected face clear in a narrow pane", () => {
    const requests = Array.from({ length: 23 }, (_, i) => ({
      x: 450,
      y: 320,
      w: i === 22 ? 290 : 160,
      h: i === 22 ? 60 : 26,
      priority: i === 22 ? 4 : 0,
    }));
    const face = { x: 510, y: 387, w: 72, h: 72 };
    const bounds = { x: 15, y: 135, w: 990, h: 675 };
    const placed = layoutTags(requests, bounds, [face], 4);
    expect(placed).toHaveLength(requests.length);
    expect(placed[0]!.rect).toMatchObject({ x: 450, y: 320 });
    for (const [i, { rect }] of placed.entries()) {
      expect(overlaps(face, rect)).toBe(false);
      expect(placed.slice(i + 1).some((p) => overlaps(p.rect, rect))).toBe(false);
      expect(rect.x).toBeGreaterThanOrEqual(bounds.x);
      expect(rect.x + rect.w).toBeLessThanOrEqual(bounds.x + bounds.w);
      expect(rect.y).toBeGreaterThanOrEqual(bounds.y);
      expect(rect.y + rect.h).toBeLessThanOrEqual(bounds.y + bounds.h);
    }
  });
  it("keeps all running children and approval on both densities, including hidden pets", () => {
    const base = buildDemoModel(15).buildings[1]!.agents[0]!;
    const agent = {
      ...base,
      homeBuildingId: "home",
      model: { ...base.model, label: "Opus 5.5", company: "anthropic" as const, harness: "Cursor" },
      pets: base.pets.map((p, i) => ({ ...p, needsApproval: i === 5 })),
    };
    expect(agent.pets).toHaveLength(6);
    for (const full of [true, false]) {
      expect(tagText(agent, full)).toMatchObject({
        model: "Opus 5.5",
        company: "anthropic",
        count: "×7",
        approval: true,
        visitor: true,
      });
    }
    expect(tagText(agent, true).harness).toBe(" · Cursor");
    expect(tagText({ ...agent, petCount: 0, pets: [] }, false).count).toBe("");
  });
  it("brings an overflow child onto the desk without losing focus or counting it twice", () => {
    const building = buildDemoModel(15).buildings[1]!;
    const agent = building.agents[0]!;
    const seat = compactPlan(toBuildingInput(building)).seats[agent.key]!;
    const { pets, overflow } = placePets(
      [{ agent, seat, selected: false, dim: false, focused: false }],
      new Map(),
      agent.pets[5]!.key,
      agent.pets[4]!.key,
    );
    expect(pets).toHaveLength(5);
    expect(pets.find((p) => p.selected)?.key).toBe(agent.pets[5]!.key);
    expect(pets.find((p) => p.focused)?.key).toBe(agent.pets[4]!.key);
    expect(overflow[0]?.more).toBe(2);
  });
});
