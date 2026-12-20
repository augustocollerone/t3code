import type { WorldBuilding } from "../../model";
import { compactPlan, planBuilding, toBuildingInput } from "../../layout";
import type { BuildingPlan, PlanFloor, PlanSeat } from "../../layout";

function sameSeat(a: PlanSeat, b: PlanSeat): boolean {
  return (
    a.floor === b.floor &&
    a.yaw === b.yaw &&
    a.pose === b.pose &&
    a.roomId === b.roomId &&
    a.deskId === b.deskId &&
    a.navRow === b.navRow &&
    a.navCol === b.navCol &&
    a.position[0] === b.position[0] &&
    a.position[1] === b.position[1] &&
    a.position[2] === b.position[2]
  );
}

/**
 * Reuses every unchanged floor and seat object of `prev`, and `prev` itself when nothing moved, so
 * memoized geometry and robots survive status-only updates.
 */
export function stabilizePlan(prev: BuildingPlan | undefined, next: BuildingPlan): BuildingPlan {
  if (!prev || prev.buildingId !== next.buildingId) return next;
  let changed = prev.floors.length !== next.floors.length;
  const floors = next.floors.map((floor, i): PlanFloor => {
    const old = prev.floors[i];
    if (old && JSON.stringify(old) === JSON.stringify(floor)) return old;
    changed = true;
    return floor;
  });
  const seats: Record<string, PlanSeat> = {};
  const prevKeys = Object.keys(prev.seats);
  const nextKeys = Object.keys(next.seats);
  if (prevKeys.length !== nextKeys.length) changed = true;
  for (const key of nextKeys) {
    const seat = next.seats[key]!;
    const old = prev.seats[key];
    if (old && sameSeat(old, seat)) seats[key] = old;
    else {
      seats[key] = seat;
      changed = true;
    }
  }
  return changed ? { buildingId: next.buildingId, floors, seats } : prev;
}

/** Sticky plan while the user is inside the building, compacted while outside. */
export function nextPlan(
  prev: BuildingPlan | undefined,
  building: WorldBuilding,
  inside: boolean,
): BuildingPlan {
  const input = toBuildingInput(building);
  const plan = inside ? planBuilding(prev ?? null, input) : compactPlan(input);
  return stabilizePlan(prev, plan);
}

export function nextPlans(
  prev: Readonly<Record<string, BuildingPlan>>,
  buildings: ReadonlyArray<WorldBuilding>,
  insideId: string | null,
): Record<string, BuildingPlan> {
  const plans: Record<string, BuildingPlan> = {};
  for (const building of buildings) {
    plans[building.id] = nextPlan(prev[building.id], building, building.id === insideId);
  }
  return plans;
}

/** Seats of one floor in D-pad reading order: back row first, left to right. */
export function orderedSeats(plan: BuildingPlan, floor: number): PlanSeat[] {
  return Object.values(plan.seats)
    .filter((seat) => seat.floor === floor)
    .sort((a, b) => a.position[2] - b.position[2] || a.position[0] - b.position[0]);
}
