import type { Vec3 } from "../../layout";
import type { FocusTarget } from "../../model";
import { indexModel } from "../state/modelIndex";
import { findRoom, focusTargetFor, type SceneState } from "../state/store";

interface TargetPosition {
  readonly label: string;
  readonly buildingId: string;
  readonly floor: number;
  readonly position: Vec3;
}

export function targetPosition(state: SceneState, focus: FocusTarget): TargetPosition | null {
  const index = indexModel(state.model);
  if (focus.kind === "group") {
    const plan = state.plans[focus.buildingId];
    const selected =
      state.buildingId === focus.buildingId &&
      state.target?.kind === "room" &&
      state.target.groupId === focus.groupId
        ? findRoom(plan, state.target.roomId)
        : null;
    const room =
      selected ?? plan?.floors.flatMap((f) => f.rooms).find((r) => r.groupId === focus.groupId);
    return room
      ? {
          label: room.name,
          buildingId: focus.buildingId,
          floor: room.cell.floor,
          position: room.center,
        }
      : null;
  }
  const entry = index.agents.get(focus.kind === "pet" ? focus.parentKey : focus.key);
  if (!entry) return null;
  const seat = state.plans[entry.buildingId]?.seats[entry.agent.key];
  const label = focus.kind === "pet" ? index.pets.get(focus.key)?.pet.title : entry.agent.title;
  return seat && label !== undefined
    ? {
        label,
        buildingId: entry.buildingId,
        floor: seat.floor,
        position: seat.position,
      }
    : null;
}

export function arrowTargets(state: SceneState) {
  const selected = state.target ? focusTargetFor(state, state.target) : null;
  return {
    focus: state.host.focus ? targetPosition(state, state.host.focus) : null,
    cursor: selected ? targetPosition(state, selected) : null,
  };
}
