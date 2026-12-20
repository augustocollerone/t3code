import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { WorldBuilding } from "../../model";
import type { BuildingPlan } from "../../layout";
import { KINDS } from "../buildingKinds";
import { useScene, useSceneApi } from "../state/context";
import { floorStats, pad2 } from "./stats";

/**
 * One entry per floor, top floor first: agent count and an alert mark when a floor holds an agent
 * that needs review or is blocked. A click changes the floor.
 */
export function FloorRail({ building, plan }: { building: WorldBuilding; plan: BuildingPlan }) {
  const gt = useGT();
  const store = useSceneApi();
  const active = useScene((s) => s.floor);
  const stats = floorStats(building, plan).toReversed();
  if (stats.length < 2) return null;
  return (
    <nav
      data-lw="rail panel"
      style={{ "--lw-b-accent": KINDS[building.kind].accent } as CSSProperties}
      aria-label={gt`Floors`}
    >
      {stats.map((f) => (
        <div
          key={f.index}
          data-lw="rail-floor"
          data-active={f.index === active || undefined}
          data-alert={f.alerts > 0 || undefined}
          onClick={() => store.getState().setFloor(f.index)}
        >
          <span data-lw="rail-name mono">F{f.index + 1}</span>
          <span data-lw="rail-count mono">{pad2(f.agents)}</span>
          <span data-lw="rail-alert" aria-label={f.alerts > 0 ? gt`Needs attention` : undefined} />
        </div>
      ))}
    </nav>
  );
}
