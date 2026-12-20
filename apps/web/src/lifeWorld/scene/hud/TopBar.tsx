import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import { KINDS } from "../buildingKinds";
import { ButtonPrompt } from "../input/ButtonPrompt";
import { useRuntime, useScene } from "../state/context";
import { focusWorld, setHudElement } from "../state/runtime";
import { indexModel } from "../state/modelIndex";
import { worldCounts, pad2 } from "./stats";
import { StatusCounts } from "./StatusCounts";

export function TopBar({
  legendOpen,
  legendId,
  onLegend,
}: {
  legendOpen: boolean;
  legendId: string;
  onLegend: () => void;
}) {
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
      <span data-lw="brand" aria-label={gt`Life World`}>
        <span data-lw="brand-mark" aria-hidden />
        <span data-lw="brand-word mono" aria-hidden>
          LIFE<span data-lw="brand-slash">/</span>WORLD
        </span>
      </span>
      <span data-lw="crumbs">
        <span data-lw="chip mode-chip" data-mode={mode}>
          {mode === "overview" ? gt`Overview` : gt`Interior`}
        </span>
        {mode === "overview" && building && kind && (
          <>
            <span data-lw="crumb-code mono">{kind.code}</span>
            <span data-lw="crumb-name">{building.title}</span>
          </>
        )}
      </span>
      <span data-lw="totals">
        <StatusCounts counts={counts} />
        <span data-lw="total">
          <span data-lw="count-k">{gt`Agents`}</span>
          <strong data-lw="count-v mono">{pad2(agents)}</strong>
        </span>
      </span>
      <button
        type="button"
        data-lw="legend-toggle"
        aria-expanded={legendOpen}
        aria-controls={legendOpen ? legendId : undefined}
        onClick={() => {
          focusWorld(runtime);
          onLegend();
        }}
        aria-label={gt`Status legend`}
      >
        <ButtonPrompt action="legend" label={gt`Legend`} />
      </button>
    </header>
  );
}
