import { useRuntime, useScene } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { setHudElement } from "../state/runtime";
import { Badges } from "./Badges";
import { BuildingHeader } from "./BuildingHeader";
import { FloorRail } from "./FloorRail";
import { HintBar } from "./HintBar";
import { TargetStrip } from "./TargetStrip";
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
      <TargetStrip plan={plan} />
    </>
  );
}

/** DOM overlay of the scene pane. Badges sit under the bars, which bound their positions. */
export function Hud() {
  const runtime = useRuntime();
  const mode = useScene((s) => s.mode);
  return (
    <div ref={(el) => setHudElement(runtime, "root", el)} data-lw="hud" data-mode={mode}>
      {mode === "overview" && <Badges />}
      <TopBar />
      <div data-lw="hud-main">{mode === "interior" && <InteriorHud />}</div>
      <HintBar />
    </div>
  );
}
