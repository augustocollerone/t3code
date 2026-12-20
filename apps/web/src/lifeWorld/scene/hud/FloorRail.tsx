import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { WorldBuilding } from "../../model";
import type { BuildingPlan } from "../../layout";
import { KINDS } from "../buildingKinds";
import { ButtonPrompt } from "../input/ButtonPrompt";
import { useRuntime, useScene, useSceneApi } from "../state/context";
import { focusWorld, setHudElement } from "../state/runtime";
import { STATUS_COLOR, STATUSES } from "../status";
import { floorStats, pad2 } from "./stats";
import { useStatusLabels } from "./StatusCounts";

export function FloorRail({ building, plan }: { building: WorldBuilding; plan: BuildingPlan }) {
  const gt = useGT();
  const labels = useStatusLabels();
  const store = useSceneApi();
  const runtime = useRuntime();
  const active = useScene((s) => s.floor);
  const stats = floorStats(building, plan).toReversed();
  return (
    <nav
      ref={(el) => setHudElement(runtime, "rail", el)}
      data-lw="rail panel"
      style={{ "--lw-b-accent": KINDS[building.kind].accent } as CSSProperties}
      aria-label={gt`Floors`}
    >
      <span data-lw="rail-heading">{gt`Floors`}</span>
      <div data-lw="rail-floors">
        {stats.map((f) => {
          const floor = f.index + 1;
          const current = f.index === active;
          const label = gt`Floor ${{ floor }} · Agents: ${{ count: f.agents }}`;
          return (
            <button
              type="button"
              key={f.index}
              data-lw="rail-floor"
              aria-current={current || undefined}
              data-alert={(!current && f.alerts > 0) || undefined}
              onClick={() => {
                focusWorld(runtime);
                store.getState().setFloor(f.index);
              }}
            >
              <span aria-label={label} data-lw="rail-name mono">
                {String(floor).padStart(2, "0")}
              </span>
              <strong aria-hidden data-lw="rail-count mono">
                {pad2(f.agents)}
              </strong>
              {f.alerts > 0 && (
                <span data-lw="rail-alert" role="img" aria-label={gt`Needs attention`}>
                  !
                </span>
              )}
              <span data-lw="rail-meter">
                {STATUSES.map((status) => (
                  <span
                    key={status}
                    data-lw="rail-segment"
                    role="img"
                    aria-label={gt`${{ status: labels[status] }}: ${{ count: f.counts[status] }}`}
                    style={{ flexGrow: f.counts[status], background: STATUS_COLOR[status] }}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      {stats.length > 1 && <ButtonPrompt action="floor" label={gt`Change floor`} keysOnly />}
    </nav>
  );
}
