import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { Vector3 } from "three";
import type { Camera } from "three";
import type { WorldBuilding } from "../../model";
import { FLOOR_HEIGHT } from "../../layout";
import { useRuntime, useSceneApi } from "../state/context";
import { measureHud } from "../state/runtime";
import type { SceneRuntime } from "../state/runtime";
import type { SceneStore } from "../state/store";
import type { CityLayout } from "./cityLayout";

/** Badge anchor above the facade per kind, before the stacked floors. */
const BADGE_HEIGHT = { workshop: 8.2, office: 12, home: 8.6 } as const;

function projectBadges(
  runtime: SceneRuntime,
  store: SceneStore,
  buildings: ReadonlyArray<WorldBuilding>,
  layout: CityLayout,
  camera: Camera,
  width: number,
  height: number,
  v: Vector3,
): void {
  measureHud(runtime, `${width}x${height}`);
  const { plans } = store.getState();
  const { top, bottom } = runtime.badgeBounds;
  for (const b of buildings) {
    const slot = layout.slots[b.id];
    const badge = runtime.badges.get(b.id);
    const el = badge?.el;
    if (!slot || !badge || !el) continue;
    const floors = plans[b.id]?.floors.length ?? 1;
    v.set(slot.x, BADGE_HEIGHT[b.kind] + (floors - 1) * FLOOR_HEIGHT * 0.86, slot.z).project(
      camera,
    );
    const onScreen = v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.6;
    let x = (v.x * 0.5 + 0.5) * width;
    let y = (-v.y * 0.5 + 0.5) * height;
    y = Math.min(Math.max(y, top + badge.height), bottom);
    const half = badge.width / 2 + 8;
    x = Math.min(Math.max(x, half), width - half);
    if (onScreen !== badge.visible) {
      badge.visible = onScreen;
      el.style.visibility = onScreen ? "visible" : "hidden";
    }
    if (!onScreen) continue;
    // Written as !(<=) so the initial NaN position always counts as moved.
    if (!(Math.abs(x - badge.x) <= 0.3 && Math.abs(y - badge.y) <= 0.3)) {
      badge.x = x;
      badge.y = y;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }
}

/** Moves each DOM badge (../hud/Badges.tsx) to its building every frame. No React renders. */
export function BadgeProjector({
  buildings,
  layout,
}: {
  buildings: ReadonlyArray<WorldBuilding>;
  layout: CityLayout;
}) {
  const runtime = useRuntime();
  const store = useSceneApi();
  const v = useRef(new Vector3());
  useFrame(({ camera, size }) =>
    projectBadges(runtime, store, buildings, layout, camera, size.width, size.height, v.current),
  );
  return null;
}
