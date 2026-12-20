import { useFrame } from "@react-three/fiber";
import { useGT } from "gt-react";
import { useRef, type RefObject } from "react";
import { Vector3, type Camera } from "three";
import type { CityLayout } from "../city/cityLayout";
import { KINDS } from "../buildingKinds";
import { useRuntime, useScene, useSceneApi } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { measureHud, type SceneRuntime } from "../state/runtime";
import type { SceneState } from "../state/store";
import { arrowTargets } from "./targetPosition";

type ArrowTarget = NonNullable<ReturnType<typeof arrowTargets>["focus"]>;

function direction(
  target: ArrowTarget | null,
  state: SceneState,
  layout: CityLayout,
  v: Vector3,
  camera: Camera,
) {
  if (!target) return null;
  const building = indexModel(state.model).buildings.get(target.buildingId);
  const slot = layout.slots[target.buildingId];
  if (!building || !slot) return null;
  const elsewhere = target.buildingId !== state.buildingId || state.mode === "overview";
  if (!elsewhere && target.floor !== state.floor) {
    return { x: 0, y: target.floor > state.floor ? -1 : 1 };
  }
  const [offsetX, offsetZ] = KINDS[building.kind].interiorOffset;
  const [x, y, z] = target.position;
  v.set(slot.x + offsetX + x, y + 1.1, slot.z + offsetZ + z).applyMatrix4(
    camera.matrixWorldInverse,
  );
  const behind = v.z >= 0;
  v.applyMatrix4(camera.projectionMatrix);
  if (!elsewhere && !behind && Math.abs(v.z) <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1)
    return null;
  return behind ? { x: -v.x, y: v.y } : { x: v.x, y: -v.y };
}

function projectArrow(
  node: HTMLDivElement,
  state: SceneState,
  layout: CityLayout,
  camera: Camera,
  width: number,
  height: number,
  vector: Vector3,
  runtime: SceneRuntime,
) {
  const targets = arrowTargets(state);
  camera.updateMatrixWorld();
  const focus = direction(targets.focus, state, layout, vector, camera);
  const dir = focus ?? direction(targets.cursor, state, layout, vector, camera);
  if (!dir || !Number.isFinite(dir.x) || !Number.isFinite(dir.y)) {
    node.hidden = true;
    return;
  }
  measureHud(runtime, `${width}x${height}`);
  const top = runtime.badgeBounds.top + (state.mode === "interior" ? 76 : 18);
  const bottom = Math.max(top, runtime.badgeBounds.bottom - 24);
  const gutter = Math.min(width * 0.23, 156);
  const x = dir.x * width * 0.5;
  const y = dir.y * height * 0.5;
  const norm = Math.max(
    Math.abs(x) / Math.max(1, width * 0.5 - gutter),
    Math.abs(y) / Math.max(1, (bottom - top) / 2),
  );
  const px = norm ? width * 0.5 + x / norm : width * 0.5;
  const py = norm ? (top + bottom) * 0.5 + y / norm : top;
  node.style.transform = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0) translate(-50%, -50%)`;
  node.style.setProperty(
    "--lw-arrow-angle",
    `${Math.round((Math.atan2(y, x) * 180) / Math.PI)}deg`,
  );
  node.dataset.target = focus ? "focus" : "cursor";
  node.hidden = false;
}

export function TargetProjector({
  layout,
  arrow,
}: {
  layout: CityLayout;
  arrow: RefObject<HTMLDivElement | null>;
}) {
  const store = useSceneApi();
  const runtime = useRuntime();
  const vector = useRef(new Vector3());
  const last = useRef(0);
  useFrame(({ camera, size }, dt) => {
    last.current += dt;
    const node = arrow.current;
    if (!node || last.current < 1 / 12) return;
    last.current = 0;
    const state = store.getState();
    projectArrow(node, state, layout, camera, size.width, size.height, vector.current, runtime);
  });
  return null;
}

export function TargetArrow({ arrow }: { arrow: RefObject<HTMLDivElement | null> }) {
  const gt = useGT();
  const state = useScene((s) => s);
  const { focus, cursor } = arrowTargets(state);
  return (
    <div ref={arrow} data-lw="target-arrow panel" hidden>
      <span data-lw="arrow-icon" aria-hidden>
        ➤
      </span>
      {focus && (
        <span data-lw="arrow-focus" aria-label={gt`Off screen · ${{ title: focus.label }}`}>
          {focus.label}
        </span>
      )}
      {cursor && (
        <span data-lw="arrow-cursor" aria-label={gt`Off screen · ${{ title: cursor.label }}`}>
          {cursor.label}
        </span>
      )}
    </div>
  );
}
