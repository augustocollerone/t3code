import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, MeshBasicMaterial, WebGLRenderer } from "three";
import type { BuildingKind } from "../../model";
import type { PlanFloor, PlanSeat } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { riseLevel } from "./cutaway";
import { buildFloorSet } from "./floorSet";
import type { FloorSet } from "./floorSet";
import { applyOccupancy } from "./kit";
import type { MatKey } from "./kit";
import { GLOW_KEYS } from "./palette";
import type { InteriorMaterials } from "./palette";

const EMPTY_SCREEN = 0.18;

function buildLitFloor(
  kind: BuildingKind,
  floor: PlanFloor,
  seats: Readonly<Record<string, PlanSeat>>,
  offset: readonly [number, number],
): FloorSet {
  const set = buildFloorSet({ kind, floor, seats, offset });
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

function stepFloorSet(
  group: Group | null,
  last: { rise: number },
  fx: BuildingFx,
  mats: InteriorMaterials,
  gl: WebGLRenderer,
  t: number,
): void {
  if (!group) return;
  const rise = riseLevel(fx.cut);
  group.visible = rise > 0.002;
  if (rise !== last.rise) {
    last.rise = rise;
    group.scale.set(1, Math.max(rise, 0.002), 1);
    gl.shadowMap.needsUpdate = true;
  }
  if (!group.visible) return;
  const on = Math.min(Math.max((rise - 0.55) / 0.45, 0), 1);
  mats.screen.color.setScalar(on * (0.97 + 0.03 * Math.sin(t * 7.3)));
  mats.holo.opacity = 0.9 * on * (0.94 + 0.06 * Math.sin(t * 3.1));
  (mats.solid.ledA as MeshBasicMaterial).color.copy(mats.ledA).multiplyScalar(on);
  (mats.solid.ledB as MeshBasicMaterial).color.copy(mats.ledB).multiplyScalar(on);
}

function SolidMesh({
  matKey,
  geometry,
  mats,
}: {
  matKey: MatKey;
  geometry: BufferGeometry;
  mats: InteriorMaterials;
}) {
  const glow = GLOW_KEYS.has(matKey);
  return (
    <mesh
      geometry={geometry}
      material={mats.solid[matKey]}
      castShadow={!glow && matKey !== "floor" && matKey !== "rug"}
      receiveShadow={!glow}
    />
  );
}

/**
 * The active floor in full detail: merged geometry per material, about 20 draw calls. It rises
 * from the floor as the facade opens, then its screens light up.
 */
export function FloorSetMesh({
  kind,
  floor,
  seats,
  offset,
  mats,
  fx,
}: {
  kind: BuildingKind;
  floor: PlanFloor;
  seats: Readonly<Record<string, PlanSeat>>;
  offset: readonly [number, number];
  mats: InteriorMaterials;
  fx: BuildingFx;
}) {
  const set = buildLitFloor(kind, floor, seats, offset);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the merged GPU geometry of this floor
  useEffect(() => () => disposeSet(set), [set]);
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  const last = useRef({ rise: -1 });
  useFrame((state) =>
    stepFloorSet(group.current, last.current, fx, mats, gl, state.clock.elapsedTime),
  );
  return (
    <group ref={group} visible={false} name={`Floor_Set_${floor.index}`}>
      {[...set.solids].map(([key, geo]) => (
        <SolidMesh key={key} matKey={key} geometry={geo} mats={mats} />
      ))}
      {set.screens && <mesh geometry={set.screens} material={mats.screen} />}
      {set.holos && <mesh geometry={set.holos} material={mats.holo} renderOrder={2} />}
    </group>
  );
}
