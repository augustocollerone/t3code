import type { WorldAgent, WorldBuilding, WorldModel } from "../../model";
import type { BuildingPlan } from "../../layout";
import { ALERT_STATUSES, emptyCounts, statusCounts } from "../status";
import type { StatusCounts } from "../status";

export function worldCounts(model: WorldModel): { counts: StatusCounts; agents: number } {
  const counts = emptyCounts();
  let agents = 0;
  for (const b of model.buildings) {
    for (const a of b.agents) {
      counts[a.status]++;
      agents++;
    }
  }
  return { counts, agents };
}

export interface FloorStat {
  readonly index: number;
  readonly agents: number;
  readonly alerts: number;
  readonly counts: StatusCounts;
}

/** Per floor of a plan: seated agents, their statuses and how many need attention. */
export function floorStats(building: WorldBuilding, plan: BuildingPlan): FloorStat[] {
  const byKey = new Map<string, WorldAgent>(building.agents.map((a) => [a.key, a]));
  const seated: WorldAgent[][] = plan.floors.map(() => []);
  for (const seat of Object.values(plan.seats)) {
    const agent = byKey.get(seat.agentKey);
    if (agent) seated[seat.floor]?.push(agent);
  }
  return seated.map((agents, index) => ({
    index,
    agents: agents.length,
    alerts: agents.filter((a) => ALERT_STATUSES.has(a.status)).length,
    counts: statusCounts(agents),
  }));
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
