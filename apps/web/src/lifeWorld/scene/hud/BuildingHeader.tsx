import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { WorldBuilding } from "../../model";
import type { BuildingPlan } from "../../layout";
import { KINDS } from "../buildingKinds";
import { setHudElement } from "../state/runtime";
import { useScene, useRuntime } from "../state/context";
import { pad2 } from "./stats";

export function BuildingHeader({
  building,
  plan,
}: {
  building: WorldBuilding;
  plan: BuildingPlan;
}) {
  const gt = useGT();
  const runtime = useRuntime();
  const floor = useScene((s) => s.floor + 1);
  const kind = KINDS[building.kind];
  const floors = plan.floors.length;
  const rooms = plan.floors.reduce((total, f) => total + f.rooms.length, 0);
  return (
    <section
      ref={(el) => setHudElement(runtime, "header", el)}
      data-lw="bhead panel"
      style={{ "--lw-b-accent": kind.accent } as CSSProperties}
    >
      <span data-lw="code mono">{kind.code}</span>
      <h2 data-lw="bhead-title">{building.title}</h2>
      <span data-lw="bhead-floor mono">{gt`Floor ${{ floor }} of ${{ floors }}`}</span>
      <span data-lw="total">
        <span data-lw="count-k">{gt`Agents`}</span>
        <strong data-lw="count-v">{pad2(building.agents.length)}</strong>
      </span>
      <span data-lw="total">
        <span data-lw="count-k">{gt`Rooms`}</span>
        <strong data-lw="count-v">{pad2(rooms)}</strong>
      </span>
    </section>
  );
}
