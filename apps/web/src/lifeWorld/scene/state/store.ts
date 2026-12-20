import { createStore } from "zustand/vanilla";
import type { StoreApi } from "zustand/vanilla";
import type { FocusTarget, WorldModel, WorldSceneProps } from "../../model";
import { neighbourSeat } from "../../layout";
import type { BuildingPlan, PlanRoom } from "../../layout";
import { indexModel } from "./modelIndex";
import { nextPlan, nextPlans, orderedSeats } from "./plans";

export type SceneMode = "overview" | "interior";
export type NavDir = "left" | "right" | "up" | "down";

/** The cursor inside a building. Confirm turns it into a host `FocusTarget`. */
export type SceneTarget =
  | { readonly kind: "agent"; readonly key: string }
  | { readonly kind: "pet"; readonly key: string; readonly parentKey: string }
  | { readonly kind: "room"; readonly roomId: string; readonly groupId: string };

export type SceneHost = Pick<
  WorldSceneProps,
  "focus" | "onFocus" | "inputActive" | "onRequestChatInput"
>;

export interface InitialView {
  readonly buildingId?: string;
  readonly floor?: number;
}

export interface SceneState {
  model: WorldModel;
  plans: Readonly<Record<string, BuildingPlan>>;
  mode: SceneMode;
  /** Overview cursor, and the open building in the interior. Null only for an empty world. */
  buildingId: string | null;
  floor: number;
  target: SceneTarget | null;
  host: SceneHost;

  setModel: (model: WorldModel) => void;
  setHost: (host: SceneHost) => void;
  selectBuilding: (id: string) => void;
  cycleBuilding: (dir: -1 | 1) => void;
  enterBuilding: (id?: string) => void;
  back: () => void;
  confirm: () => void;
  navigate: (dir: NavDir) => void;
  changeFloor: (dir: -1 | 1) => void;
  setFloor: (floor: number) => void;
  hoverTarget: (target: SceneTarget) => void;
  activate: (target: SceneTarget) => void;
  selectRoom: () => void;
  cyclePet: () => void;
  requestChat: () => void;
}

export type SceneStore = StoreApi<SceneState>;

export function sameTarget(a: SceneTarget | null, b: SceneTarget | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === "room" || b.kind === "room") {
    return a.kind === b.kind && a.kind === "room" && b.kind === "room" && a.roomId === b.roomId;
  }
  return a.kind === b.kind && a.key === b.key;
}

export function roomsOnFloor(
  plan: BuildingPlan | undefined,
  floor: number,
): ReadonlyArray<PlanRoom> {
  return plan?.floors[floor]?.rooms ?? [];
}

export function findRoom(plan: BuildingPlan | undefined, roomId: string): PlanRoom | null {
  for (const floor of plan?.floors ?? []) {
    const room = floor.rooms.find(({ id }) => id === roomId);
    if (room) return room;
  }
  return null;
}

/** Floor that shows `target`: the seat of an agent or a pet's parent, or the room's floor. */
export function targetFloor(plan: BuildingPlan | undefined, target: SceneTarget): number | null {
  if (!plan) return null;
  if (target.kind === "room") return findRoom(plan, target.roomId)?.cell.floor ?? null;
  return plan.seats[target.kind === "agent" ? target.key : target.parentKey]?.floor ?? null;
}

function firstTarget(plan: BuildingPlan | undefined, floor: number): SceneTarget | null {
  if (!plan) return null;
  const seat = orderedSeats(plan, floor)[0];
  if (seat) return { kind: "agent", key: seat.agentKey };
  const room = roomsOnFloor(plan, floor)[0];
  return room ? { kind: "room", roomId: room.id, groupId: room.groupId } : null;
}

function targetValid(
  state: Pick<SceneState, "model" | "plans" | "buildingId">,
  target: SceneTarget,
): boolean {
  if (!state.buildingId) return false;
  const plan = state.plans[state.buildingId];
  if (target.kind === "room") return findRoom(plan, target.roomId) !== null;
  if (target.kind === "pet") {
    return (
      indexModel(state.model).pets.get(target.key)?.parentKey === target.parentKey &&
      plan?.seats[target.parentKey] !== undefined
    );
  }
  return plan?.seats[target.key] !== undefined;
}

/** Nearest seat from a point on `floor` in `dir`, skipping `exclude` keys. */
function seatFromPoint(
  plan: BuildingPlan,
  floor: number,
  point: readonly [number, number],
  dir: NavDir,
  exclude: ReadonlySet<string>,
): string | null {
  const axis = dir === "left" || dir === "right" ? 0 : 2;
  const sign = dir === "left" || dir === "up" ? -1 : 1;
  const origin = axis === 0 ? point[0] : point[1];
  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const seat of orderedSeats(plan, floor)) {
    if (exclude.has(seat.agentKey)) continue;
    if ((seat.position[axis] - origin) * sign <= 0) continue;
    const d = Math.hypot(seat.position[0] - point[0], seat.position[2] - point[1]);
    if (d < bestDistance) {
      bestDistance = d;
      best = seat.agentKey;
    }
  }
  return best;
}

export function focusTargetFor(
  state: Pick<SceneState, "model" | "buildingId">,
  target: SceneTarget,
): FocusTarget | null {
  const index = indexModel(state.model);
  if (target.kind === "agent") {
    const entry = index.agents.get(target.key);
    return entry ? { kind: "agent", key: target.key, ref: entry.agent.ref } : null;
  }
  if (target.kind === "pet") {
    const entry = index.pets.get(target.key);
    return entry
      ? { kind: "pet", key: target.key, ref: entry.pet.ref, parentKey: entry.parentKey }
      : null;
  }
  return state.buildingId
    ? { kind: "group", buildingId: state.buildingId, groupId: target.groupId }
    : null;
}

function focusKey(focus: FocusTarget | null): string {
  if (!focus) return "";
  return focus.kind === "group"
    ? `group:${focus.buildingId}:${focus.groupId}`
    : `${focus.kind}:${focus.key}`;
}

export function createSceneStore(
  model: WorldModel,
  host: SceneHost,
  initial: InitialView = {},
): SceneStore {
  const ids = model.buildings.map(({ id }) => id);
  const startId =
    initial.buildingId && ids.includes(initial.buildingId) ? initial.buildingId : (ids[0] ?? null);
  const inside = initial.buildingId !== undefined && startId === initial.buildingId;
  const plans = nextPlans({}, model.buildings, inside ? startId : null);
  const startPlan = startId ? plans[startId] : undefined;
  const startFloor = inside
    ? Math.min(Math.max(initial.floor ?? 0, 0), (startPlan?.floors.length ?? 1) - 1)
    : 0;

  const store = createStore<SceneState>((set, get) => {
    /** The building the user leaves gets a compacted plan. */
    const leave = (id: string | null) => {
      const s = get();
      const building = id ? indexModel(s.model).buildings.get(id) : undefined;
      if (!id || !building) return s.plans;
      return { ...s.plans, [id]: nextPlan(s.plans[id], building, false) };
    };

    const openBuilding = (id: string, floor: number | null, target: SceneTarget | null) => {
      const s = get();
      const plans = s.mode === "interior" && s.buildingId !== id ? leave(s.buildingId) : s.plans;
      const plan = plans[id];
      const floors = plan?.floors.length ?? 1;
      const nextFloor = Math.min(Math.max(floor ?? 0, 0), floors - 1);
      set({
        plans,
        mode: "interior",
        buildingId: id,
        floor: nextFloor,
        target: target ?? firstTarget(plan, nextFloor),
      });
    };

    const applyFocus = (focus: FocusTarget | null) => {
      if (!focus) return;
      const s = get();
      const index = indexModel(s.model);
      let buildingId: string | undefined;
      let target: SceneTarget | null = null;
      if (focus.kind === "agent") {
        buildingId = index.agents.get(focus.key)?.buildingId;
        target = { kind: "agent", key: focus.key };
      } else if (focus.kind === "pet") {
        buildingId = index.agents.get(focus.parentKey)?.buildingId;
        target = { kind: "pet", key: focus.key, parentKey: focus.parentKey };
      } else {
        buildingId = focus.buildingId;
        const room = s.plans[focus.buildingId]?.floors
          .flatMap(({ rooms }) => rooms)
          .find(({ groupId }) => groupId === focus.groupId);
        if (room) target = { kind: "room", roomId: room.id, groupId: room.groupId };
      }
      if (!buildingId || !target) return;
      const floor = targetFloor(s.plans[buildingId], target);
      if (floor === null) return;
      if (
        s.mode === "interior" &&
        s.buildingId === buildingId &&
        s.floor === floor &&
        sameTarget(s.target, target)
      )
        return;
      openBuilding(buildingId, floor, target);
    };

    const setTarget = (target: SceneTarget | null) => {
      if (!sameTarget(get().target, target)) set({ target });
    };

    return {
      model,
      plans,
      mode: inside && startId ? "interior" : "overview",
      buildingId: startId,
      floor: startFloor,
      target: inside ? firstTarget(startPlan, startFloor) : null,
      host: { ...host, focus: null },

      setModel: (next) => {
        const s = get();
        if (next === s.model) return;
        const ids = next.buildings.map(({ id }) => id);
        const buildingId =
          s.buildingId && ids.includes(s.buildingId) ? s.buildingId : (ids[0] ?? null);
        const mode = s.mode === "interior" && buildingId === s.buildingId ? "interior" : "overview";
        const plans = nextPlans(s.plans, next.buildings, mode === "interior" ? buildingId : null);
        const floors = buildingId ? (plans[buildingId]?.floors.length ?? 1) : 1;
        const floor = Math.min(s.floor, floors - 1);
        const draft = { model: next, plans, buildingId };
        let target = s.target && targetValid(draft, s.target) ? s.target : null;
        if (
          !target &&
          s.target?.kind === "pet" &&
          plans[buildingId ?? ""]?.seats[s.target.parentKey]
        ) {
          target = { kind: "agent", key: s.target.parentKey };
        }
        if (!target && mode === "interior")
          target = firstTarget(buildingId ? plans[buildingId] : undefined, floor);
        set({ model: next, plans, buildingId, mode, floor, target });
      },

      setHost: (next) => {
        const before = focusKey(get().host.focus);
        set({ host: next });
        if (focusKey(next.focus) !== before) applyFocus(next.focus);
      },

      selectBuilding: (id) => {
        if (get().buildingId !== id && indexModel(get().model).buildings.has(id))
          set({ buildingId: id });
      },

      cycleBuilding: (dir) => {
        const s = get();
        const ids = s.model.buildings.map(({ id }) => id);
        if (ids.length === 0) return;
        const i = s.buildingId ? ids.indexOf(s.buildingId) : -1;
        const next = ids[(i + dir + ids.length) % ids.length]!;
        if (s.mode === "interior") openBuilding(next, 0, null);
        else set({ buildingId: next });
      },

      enterBuilding: (id) => {
        const s = get();
        const target = id ?? s.buildingId;
        if (!target || !indexModel(s.model).buildings.has(target)) return;
        if (s.mode === "interior" && s.buildingId === target) return;
        openBuilding(target, 0, null);
      },

      back: () => {
        const s = get();
        if (s.host.focus) return s.host.onFocus(null);
        if (s.mode === "overview") return;
        set({ plans: leave(s.buildingId), mode: "overview", target: null, floor: 0 });
      },

      confirm: () => {
        const s = get();
        if (s.mode === "overview") return s.enterBuilding();
        if (!s.target) return;
        const focus = focusTargetFor(s, s.target);
        if (focus) s.host.onFocus(focus);
      },

      navigate: (dir) => {
        const s = get();
        if (s.mode !== "interior" || !s.buildingId) return;
        const plan = s.plans[s.buildingId];
        if (!plan) return;
        const target = s.target;
        if (!target) return setTarget(firstTarget(plan, s.floor));
        if (target.kind === "agent") {
          const next = neighbourSeat(plan, target.key, dir);
          if (next) setTarget({ kind: "agent", key: next });
          return;
        }
        if (target.kind === "pet") {
          if (dir === "up" || dir === "down")
            return setTarget({ kind: "agent", key: target.parentKey });
          const pets = indexModel(s.model).agents.get(target.parentKey)?.agent.pets ?? [];
          const i = pets.findIndex(({ key }) => key === target.key);
          const pet = pets[(i + (dir === "left" ? -1 : 1) + pets.length) % pets.length];
          if (pet) setTarget({ kind: "pet", key: pet.key, parentKey: target.parentKey });
          return;
        }
        const room = findRoom(plan, target.roomId);
        if (!room) return;
        const next = seatFromPoint(
          plan,
          s.floor,
          [room.center[0], room.center[2]],
          dir,
          new Set(room.memberKeys),
        );
        if (next) setTarget({ kind: "agent", key: next });
      },

      changeFloor: (dir) => get().setFloor(get().floor + dir),

      setFloor: (floor) => {
        const s = get();
        if (s.mode !== "interior" || !s.buildingId) return;
        const plan = s.plans[s.buildingId];
        const next = Math.min(Math.max(floor, 0), (plan?.floors.length ?? 1) - 1);
        if (next === s.floor) return;
        const keep = s.target && targetFloor(plan, s.target) === next;
        set({ floor: next, target: keep ? s.target : firstTarget(plan, next) });
      },

      hoverTarget: (target) => {
        if (get().mode === "interior") setTarget(target);
      },

      activate: (target) => {
        const s = get();
        if (s.mode !== "interior") return;
        setTarget(target);
        const focus = focusTargetFor(s, target);
        if (focus) s.host.onFocus(focus);
      },

      selectRoom: () => {
        const s = get();
        if (s.mode !== "interior" || !s.buildingId) return;
        const plan = s.plans[s.buildingId];
        const rooms = roomsOnFloor(plan, s.floor);
        if (rooms.length === 0) return;
        const target = s.target;
        const seatRoom = target?.kind === "agent" ? plan?.seats[target.key]?.roomId : null;
        let room = rooms.find(({ id }) => id === seatRoom);
        if (!room) {
          const i =
            target?.kind === "room" ? rooms.findIndex(({ id }) => id === target.roomId) : -1;
          room = rooms[(i + 1) % rooms.length]!;
        }
        setTarget({ kind: "room", roomId: room.id, groupId: room.groupId });
      },

      cyclePet: () => {
        const s = get();
        const target = s.target;
        if (s.mode !== "interior" || !target || target.kind === "room") return;
        const parentKey = target.kind === "agent" ? target.key : target.parentKey;
        const pets = indexModel(s.model).agents.get(parentKey)?.agent.pets ?? [];
        const i = target.kind === "pet" ? pets.findIndex(({ key }) => key === target.key) : -1;
        const pet = pets[i + 1];
        setTarget(
          pet ? { kind: "pet", key: pet.key, parentKey } : { kind: "agent", key: parentKey },
        );
      },

      requestChat: () => get().host.onRequestChatInput(),
    };
  });
  store.getState().setHost(host);
  return store;
}
