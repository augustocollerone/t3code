import { useId, type RefObject } from "react";
import { useRuntime, useScene } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { setHudElement } from "../state/runtime";
import { Badges } from "./Badges";
import { BuildingHeader } from "./BuildingHeader";
import { FloorRail } from "./FloorRail";
import { HintBar } from "./HintBar";
import { Legend } from "./Legend";
import { TargetArrow } from "./TargetArrow";
import { TargetCard } from "./TargetCard";
import { TopBar } from "./TopBar";

function InteriorHud() {
  const buildingId = useScene((s) => s.buildingId);
  const model = useScene((s) => s.model);
  const plan = useScene((s) => (s.buildingId ? s.plans[s.buildingId] : undefined));
  const building = buildingId ? indexModel(model).buildings.get(buildingId) : undefined;
  if (!building || !plan) return null;
  return (
    <>
      <BuildingHeader building={building} plan={plan} />
      <FloorRail building={building} plan={plan} />
      <TargetCard plan={plan} />
    </>
  );
}

export function Hud({
  arrow,
  legendOpen,
  onLegend,
}: {
  arrow: RefObject<HTMLDivElement | null>;
  legendOpen: boolean;
  onLegend: () => void;
}) {
  const runtime = useRuntime();
  const mode = useScene((s) => s.mode);
  const legendId = useId();
  return (
    <div ref={(el) => setHudElement(runtime, "root", el)} data-lw="hud" data-mode={mode}>
      {mode === "overview" && <Badges />}
      <TopBar legendOpen={legendOpen} legendId={legendId} onLegend={onLegend} />
      <div data-lw="hud-main">
        {mode === "interior" && <InteriorHud />}
        {legendOpen && <Legend id={legendId} />}
      </div>
      <TargetArrow arrow={arrow} />
      <HintBar legendOpen={legendOpen} />
    </div>
  );
}
