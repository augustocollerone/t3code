import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, MeshBasicMaterial, WebGLRenderer } from "three";
import type { BuildingKind } from "../../model";
import type { PlanFloor, PlanSeat } from "../../layout";
import { useReducedMotion } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { riseLevel } from "./cutaway";
import { buildFloorSet } from "./floorSet";
import type { FloorSet } from "./floorSet";
import { applyOccupancy } from "./kit";
import type { Bucket, KitPalette } from "./kit";
import type { InteriorMaterials } from "./palette";

/** Screens of free desks stay off. */
const EMPTY_SCREEN = 0.03;
/** A floor switch slides the new floor in over this many seconds. */
export const FLOOR_SWITCH_S = 0.32;

function buildLitFloor(
  kind: BuildingKind,
  floor: PlanFloor,
  seats: Readonly<Record<string, PlanSeat>>,
  offset: readonly [number, number],
  palette: KitPalette,
): FloorSet {
  const set = buildFloorSet({ kind, floor, seats, offset, palette });
  const occupied = new Set<number>();
  floor.desks.forEach((d, i) => {
    if (d.agentKey !== null) occupied.add(i);
  });
  if (set.screens) applyOccupancy(set.screens, set.screenStations, occupied, EMPTY_SCREEN);
  if (set.holos) applyOccupancy(set.holos, set.holoStations, occupied, EMPTY_SCREEN);
  return set;
}

function disposeSet(set: FloorSet): void {
  for (const g of set.solids.values()) g.dispose();
  set.screens?.dispose();
  set.holos?.dispose();
}

interface StepState {
  rise: number;
  born: number;
  elevation: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function stepFloorSet(
  group: Group | null,
  last: StepState,
  fx: BuildingFx,
  mats: InteriorMaterials,
  gl: WebGLRenderer,
  time: number,
  reduced: boolean,
): void {
  if (!group) return;
  if (last.born < 0) last.born = time;
  const enter = reduced ? 1 : smooth(Math.min((time - last.born) / FLOOR_SWITCH_S, 1));
  const t = reduced ? 0 : time;
  const rise = riseLevel(fx.cut) * enter;
  group.visible = rise > 0.002;
  if (rise !== last.rise) {
    last.rise = rise;
    group.scale.set(1, Math.max(rise, 0.002), 1);
    group.position.y = last.elevation + (enter - 1) * 0.5;
    gl.shadowMap.needsUpdate = true;
  }
  if (!group.visible) return;
  const on = Math.min(Math.max((rise - 0.55) / 0.45, 0), 1);
  mats.screen.color.setScalar(on * (0.97 + 0.03 * Math.sin(t * 7.3)));
  mats.holo.opacity = 0.9 * on * (0.94 + 0.06 * Math.sin(t * 3.1));
  (mats.buckets.glow as MeshBasicMaterial).color.setScalar(0.25 + 0.75 * on);
}

function SolidMesh({
  bucket,
  geometry,
  mats,
}: {
  bucket: Bucket;
  geometry: BufferGeometry;
  mats: InteriorMaterials;
}) {
  const lit = bucket !== "glow" && bucket !== "glass";
  return (
    <mesh
      geometry={geometry}
      material={mats.buckets[bucket]}
      castShadow={lit}
      receiveShadow={lit}
      renderOrder={bucket === "glass" ? 1 : 0}
    />
  );
}

/**
 * The active floor in full detail: merged geometry per bucket, seven draw calls at most. It rises
 * from the floor as the facade opens (or slides in on a floor switch), then its screens light up.
 */
export function FloorSetMesh({
  kind,
  floor,
  seats,
  offset,
  palette,
  mats,
  fx,
}: {
  kind: BuildingKind;
  floor: PlanFloor;
  seats: Readonly<Record<string, PlanSeat>>;
  offset: readonly [number, number];
  palette: KitPalette;
  mats: InteriorMaterials;
  fx: BuildingFx;
}) {
  const reduced = useReducedMotion();
  const set = buildLitFloor(kind, floor, seats, offset, palette);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the merged GPU geometry of this floor
  useEffect(() => () => disposeSet(set), [set]);
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  const last = useRef<StepState>({ rise: -1, born: -1, elevation: floor.elevation });
  useFrame((state) =>
    stepFloorSet(group.current, last.current, fx, mats, gl, state.clock.elapsedTime, reduced),
  );
  return (
    <group ref={group} visible={false} name={`Floor_Set_${floor.index}`}>
      <group position={[0, -floor.elevation, 0]}>
        {[...set.solids].map(([key, geo]) => (
          <SolidMesh key={key} bucket={key} geometry={geo} mats={mats} />
        ))}
        {set.screens && <mesh geometry={set.screens} material={mats.screen} />}
        {set.holos && <mesh geometry={set.holos} material={mats.holo} renderOrder={2} />}
      </group>
    </group>
  );
}
