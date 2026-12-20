import type { WorldAgent, WorldBuilding } from "../../model";
import { seatsOnFloor } from "../../layout";
import type { PlanRoom } from "../../layout";
import { KINDS } from "../buildingKinds";
import { useScene } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { Crew } from "./Crew";

/** Resolves the open building's active floor from the scene store into <Crew> props. */
export function FloorCrew({ building, fx }: { building: WorldBuilding; fx: BuildingFx }) {
  const plan = useScene((s) => s.plans[building.id]);
  const floor = useScene((s) => s.floor);
  const target = useScene((s) => s.target);
  const focus = useScene((s) => s.host.focus);
  if (!plan) return null;
  const seats = seatsOnFloor(plan, floor);
  const agents = new Map<string, WorldAgent>(building.agents.map((a) => [a.key, a]));
  const rooms = new Map<string, PlanRoom>((plan.floors[floor]?.rooms ?? []).map((r) => [r.id, r]));
  let focusedKey: string | null = null;
  if (focus && focus.kind !== "group") {
    const owner = focus.kind === "pet" ? focus.parentKey : focus.key;
    if (plan.seats[owner]?.floor === floor) focusedKey = focus.key;
  }
  return (
    <Crew
      seats={seats}
      agents={agents}
      rooms={rooms}
      target={target}
      focusedKey={focusedKey}
      accent={KINDS[building.kind].accent}
      fx={fx}
    />
  );
}
