import type { CSSProperties } from "react";
import { T, Var } from "gt-react";
import type { WorldBuilding } from "../../model";
import type { BuildingPlan } from "../../layout";
import { KINDS } from "../buildingKinds";
import { useScene } from "../state/context";
import { statusCounts } from "../status";
import { pad2 } from "./stats";
import { StatusCounts } from "./StatusCounts";

/** Interior chrome, top left: building, floor N of M, agent count and statuses. */
export function BuildingHeader({
  building,
  plan,
}: {
  building: WorldBuilding;
  plan: BuildingPlan;
}) {
  const floor = useScene((s) => s.floor);
  const kind = KINDS[building.kind];
  const floorNumber = floor + 1;
  const floors = plan.floors.length;
  const agents = building.agents.length;
  return (
    <section data-lw="bhead panel" style={{ "--lw-b-accent": kind.accent } as CSSProperties}>
      <span data-lw="code mono">{kind.code}</span>
      <h2 data-lw="bhead-title">{building.title}</h2>
      <span data-lw="bhead-floor mono">
        <T>
          Floor <Var>{floorNumber}</Var> of <Var>{floors}</Var>
        </T>
      </span>
      <span data-lw="total">
        <span data-lw="count-k">
          <T>Agents</T>
        </span>
        <span data-lw="count-v mono">{pad2(agents)}</span>
      </span>
      <StatusCounts counts={statusCounts(building.agents)} compact />
    </section>
  );
}
