import type { WorldBuilding } from "../model";
import { planBuilding } from "./planBuilding";
import type { BuildingInput, BuildingPlan, PlanRoom, PlanSeat, RoomSize } from "./types";

export type * from "./types";
export {
  CELLS_PER_FLOOR,
  CELL_DEPTH,
  CELL_WIDTH,
  DESK_DEPTH,
  DESK_HEIGHT,
  DESK_REACH,
  DESK_WIDTH,
  FLOOR_HEIGHT,
  FLOOR_LEVEL,
  GRID_COLS,
  GRID_ROWS,
  INTERIOR,
  MAX_DESK_PETS,
  MAX_TABLE_PETS,
  cellCenter,
  deskPetAnchors,
  deskYaw,
  tablePetAnchors,
} from "./geometry";
export { planBuilding };

export function toBuildingInput(building: WorldBuilding): BuildingInput {
  return {
    buildingId: building.id,
    agents: building.agents.map(({ key, groupId }) => ({ key, groupId })),
    groups: building.groups,
  };
}

export function compactPlan(input: BuildingInput): BuildingPlan {
  return planBuilding(null, input);
}

export function seatsOnFloor(plan: BuildingPlan, floor: number): PlanSeat[] {
  return Object.values(plan.seats).filter((seat) => seat.floor === floor);
}

export function roomOfSeat(plan: BuildingPlan, seat: PlanSeat): PlanRoom | null {
  return plan.floors[seat.floor]?.rooms.find(({ id }) => id === seat.roomId) ?? null;
}

function getSeat(plan: BuildingPlan, key: string): PlanSeat | undefined {
  return Object.hasOwn(plan.seats, key) ? plan.seats[key] : undefined;
}

export function floorOfAgent(plan: BuildingPlan, key: string): number | null {
  return getSeat(plan, key)?.floor ?? null;
}

export function neighbourSeat(
  plan: BuildingPlan,
  fromKey: string,
  direction: "left" | "right" | "up" | "down",
): string | null {
  const seat = getSeat(plan, fromKey);
  if (!seat) return null;
  const seats = seatsOnFloor(plan, seat.floor);
  if (direction === "left" || direction === "right") {
    const col = seat.navCol + (direction === "left" ? -1 : 1);
    return (
      seats.find((other) => other.navRow === seat.navRow && other.navCol === col)?.agentKey ?? null
    );
  }

  const sign = direction === "up" ? -1 : 1;
  let nearest: PlanSeat | undefined;
  for (const other of seats) {
    const rows = (other.navRow - seat.navRow) * sign;
    if (rows <= 0) continue;
    const nearestRows = nearest ? (nearest.navRow - seat.navRow) * sign : Infinity;
    if (
      rows < nearestRows ||
      (rows === nearestRows &&
        nearest &&
        Math.abs(other.position[0] - seat.position[0]) <
          Math.abs(nearest.position[0] - seat.position[0]))
    ) {
      nearest = other;
    }
  }
  return nearest?.agentKey ?? null;
}

export function planStats(plan: BuildingPlan) {
  const rooms: Record<RoomSize, number> = { S: 0, M: 0, L: 0 };
  let freeDesks = 0;
  for (const floor of plan.floors) {
    for (const room of floor.rooms) rooms[room.size]++;
    for (const desk of floor.desks) if (desk.agentKey === null) freeDesks++;
  }
  return { floors: plan.floors.length, seats: Object.keys(plan.seats).length, freeDesks, rooms };
}
