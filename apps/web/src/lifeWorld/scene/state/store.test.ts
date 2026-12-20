import { describe, expect, it, vi } from "vite-plus/test";
import { buildDemoModel } from "../../demo/demoModel";
import type { FocusTarget } from "../../model";
import { createSceneStore } from "./store";
import type { SceneHost } from "./store";

function setup(agents = 40) {
  const model = buildDemoModel(agents);
  const onFocus = vi.fn<(target: FocusTarget | null) => void>();
  const host: SceneHost = { focus: null, onFocus, inputActive: true, onRequestChatInput: vi.fn() };
  return { model, host, onFocus, store: createSceneStore(model, host) };
}

describe("scene store", () => {
  it("enters a building at floor 0 with the first seat selected, and backs out", () => {
    const { store } = setup();
    store.getState().cycleBuilding(1);
    store.getState().enterBuilding();
    const s = store.getState();
    expect([s.mode, s.buildingId, s.floor, s.target?.kind]).toEqual([
      "interior",
      "office",
      0,
      "agent",
    ]);
    s.back();
    expect(store.getState().mode).toBe("overview");
  });

  it("confirms the cursor as a host focus and clears it on back", () => {
    const { store, onFocus, host } = setup();
    store.getState().enterBuilding("office");
    store.getState().confirm();
    const focus = onFocus.mock.calls[0]![0];
    expect(focus).toMatchObject({ kind: "agent", ref: { environmentId: "demo" } });
    store.getState().setHost({ ...host, focus });
    store.getState().back();
    expect(onFocus).toHaveBeenLastCalledWith(null);
    expect(store.getState().mode).toBe("interior");
  });

  it("frames an outside focus: building, floor and target follow", () => {
    const { store, model, host } = setup();
    const plan = store.getState().plans.office!;
    const upstairs = Object.values(plan.seats).find((seat) => seat.floor === 1)!;
    const agent = model.buildings[1]!.agents.find((a) => a.key === upstairs.agentKey)!;
    store.getState().setHost({ ...host, focus: { kind: "agent", key: agent.key, ref: agent.ref } });
    const s = store.getState();
    expect([s.mode, s.buildingId, s.floor]).toEqual(["interior", "office", 1]);
    expect(s.target).toEqual({ kind: "agent", key: agent.key });
  });

  it("moves between floors, rooms and pets", () => {
    const { store } = setup();
    store.getState().enterBuilding("office");
    store.getState().changeFloor(1);
    expect(store.getState().floor).toBe(1);
    store.getState().changeFloor(1);
    expect(store.getState().floor).toBe(1);
    store.getState().changeFloor(-1);
    store.getState().selectRoom();
    expect(store.getState().target?.kind).toBe("room");
    store.getState().navigate("down");
    expect(store.getState().target?.kind).toBe("agent");
  });

  it("keeps seats sticky while inside when an agent leaves", () => {
    const { store, model } = setup();
    store.getState().enterBuilding("office");
    const before = store.getState().plans.office!;
    const office = model.buildings[1]!;
    const leaving = office.agents.find((a) => a.groupId === null)!;
    const next = {
      ...model,
      buildings: model.buildings.map((b) =>
        b === office ? { ...b, agents: b.agents.filter((a) => a !== leaving) } : b,
      ),
    };
    store.getState().setModel(next);
    const after = store.getState().plans.office!;
    for (const [key, seat] of Object.entries(after.seats))
      expect(seat.deskId).toBe(before.seats[key]!.deskId);
  });
});
