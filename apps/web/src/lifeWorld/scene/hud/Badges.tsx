import { useLayoutEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { WorldBuilding } from "../../model";
import { KINDS } from "../buildingKinds";
import { useRuntime, useScene, useSceneApi } from "../state/context";
import { focusWorld, badgeSlot, measureBadge, registerBadge } from "../state/runtime";
import { statusCounts } from "../status";
import { pad2 } from "./stats";
import { StatusCounts } from "./StatusCounts";

/**
 * A building badge. ../city/BadgeProjector.tsx moves it every frame through its runtime slot;
 * React renders it only when its data or the selection change.
 */
function Badge({ building }: { building: WorldBuilding }) {
  const gt = useGT();
  const ref = useRef<HTMLDivElement>(null);
  const runtime = useRuntime();
  const store = useSceneApi();
  const selected = useScene((s) => s.buildingId === building.id);
  const floors = useScene((s) => s.plans[building.id]?.floors.length ?? 1);
  const kind = KINDS[building.kind];
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the badge node with the per-frame projector
  useLayoutEffect(
    () => (ref.current ? registerBadge(runtime, building.id, ref.current) : undefined),
    [runtime, building.id],
  );
  const agents = building.agents.length;
  const counts = statusCounts(building.agents);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- re-measures the DOM badge after its content changed, for the projector's clamping
  useLayoutEffect(() => measureBadge(badgeSlot(runtime, building.id)));
  return (
    <div
      ref={ref}
      data-lw="badge"
      data-selected={selected || undefined}
      style={{ "--lw-b-accent": kind.accent } as CSSProperties}
    >
      <button
        type="button"
        aria-label={gt`Enter ${{ building: building.title }}`}
        data-lw="badge-card"
        onPointerEnter={() => store.getState().selectBuilding(building.id)}
        onClick={() => {
          focusWorld(runtime);
          store.getState().enterBuilding(building.id);
        }}
      >
        <span data-lw="badge-head">
          <span data-lw="crumb-code mono">{kind.code}</span>
          <span data-lw="badge-name">{building.title}</span>
        </span>
        <span data-lw="badge-stats">
          <span data-lw="total">
            <span data-lw="count-k">{gt`Agents`}</span>
            <span data-lw="count-v mono">{pad2(agents)}</span>
          </span>
          {floors > 1 && (
            <span data-lw="total">
              <span data-lw="count-k">{gt`${{ floors }} floors`}</span>
            </span>
          )}
        </span>
        <StatusCounts counts={counts} compact />
      </button>
      <span data-lw="badge-stem" aria-hidden />
    </div>
  );
}

export function Badges() {
  const buildings = useScene((s) => s.model.buildings);
  return (
    <div data-lw="badge-layer">
      {buildings.map((b) => (
        <Badge key={b.id} building={b} />
      ))}
    </div>
  );
}
