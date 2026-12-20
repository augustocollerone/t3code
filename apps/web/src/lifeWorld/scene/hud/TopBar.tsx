import type { CSSProperties } from "react";
import { T, useGT } from "gt-react";
import { KINDS } from "../buildingKinds";
import { useRuntime, useScene } from "../state/context";
import { setHudElement } from "../state/runtime";
import { indexModel } from "../state/modelIndex";
import { worldCounts, pad2 } from "./stats";
import { StatusCounts } from "./StatusCounts";

export function TopBar() {
  const gt = useGT();
  const runtime = useRuntime();
  const model = useScene((s) => s.model);
  const mode = useScene((s) => s.mode);
  const buildingId = useScene((s) => s.buildingId);
  const building = buildingId ? indexModel(model).buildings.get(buildingId) : undefined;
  const kind = building ? KINDS[building.kind] : null;
  const { counts, agents } = worldCounts(model);
  return (
    <header
      ref={(el) => setHudElement(runtime, "top", el)}
      data-lw="topbar panel"
      style={kind ? ({ "--lw-b-accent": kind.accent } as CSSProperties) : undefined}
    >
      <span data-lw="brand">
        <span data-lw="brand-mark" aria-hidden />
        <span data-lw="mono">
          LIFE<span data-lw="brand-slash">/</span>WORLD
        </span>
      </span>
      <span data-lw="crumbs">
        <span data-lw="chip mode-chip" data-mode={mode}>
          {mode === "overview" ? gt`Overview` : gt`Interior`}
        </span>
        {building && kind && (
          <>
            <span data-lw="crumb-code mono">{kind.code}</span>
            <span data-lw="crumb-name">{building.title}</span>
          </>
        )}
      </span>
      <span data-lw="totals">
        <StatusCounts counts={counts} />
        <span data-lw="total">
          <span data-lw="count-k">
            <T>Agents</T>
          </span>
          <span data-lw="count-v mono">{pad2(agents)}</span>
        </span>
      </span>
    </header>
  );
}
