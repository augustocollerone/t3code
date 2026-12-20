import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, Material, Object3D } from "three";
import type { BuildingKind } from "../../model";
import { Kit } from "../interior/kit";
import type { Bucket } from "../interior/kit";
import { createBucketMaterials, themePalette } from "../interior/palette";
import { STOREY_HEIGHT, closedStorey } from "../interior/storey";
import type { BuildingFx } from "../state/runtime";
import { FACADE, stackHeight, stackLevel } from "./stack";

function buildStack(kind: BuildingKind, accent: string, floors: number) {
  const k = new Kit(themePalette(kind, accent));
  const { rect } = FACADE[kind];
  const h = STOREY_HEIGHT[kind];
  for (let i = 0; i < floors; i++) closedStorey(k, kind, rect, i * h, h);
  return k.build();
}

interface StackState {
  level: number;
  height: number;
  roofY: number | null;
}

function stepStack(
  group: Group | null,
  roof: Object3D | null,
  last: StackState,
  fx: BuildingFx,
  height: number,
  invalidateShadows: () => void,
): void {
  const level = stackLevel(fx.cut);
  if (roof && last.roofY === null) last.roofY = roof.position.y;
  if (level === last.level && height === last.height) return;
  last.level = level;
  last.height = height;
  if (group) {
    group.visible = level > 0.002;
    group.scale.y = Math.max(level, 0.002);
  }
  if (roof && last.roofY !== null) roof.position.y = last.roofY + height * level;
  invalidateShadows();
}

/**
 * Upper floors of the plan stacked on the GLB facade in the overview, in the building's facade
 * style, with the model's roof lifted on top. They sink into the facade while it opens.
 */
export function FloorStack({
  kind,
  floors,
  accent,
  fx,
  roof,
}: {
  kind: BuildingKind;
  floors: number;
  accent: string;
  fx: BuildingFx;
  roof: Object3D | null;
}) {
  const set = buildStack(kind, accent, Math.max(0, floors));
  const mats = createBucketMaterials();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the merged GPU geometry and materials of this stack
  useEffect(
    () => () => {
      for (const g of set.solids.values()) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
    [set, mats],
  );
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  const last = useRef<StackState>({ level: -1, height: -1, roofY: null });
  const height = stackHeight(kind, floors);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- puts the lifted three.js roof back when the stack unmounts
  useEffect(() => {
    const state = last.current;
    return () => {
      if (roof && state.roofY !== null) roof.position.y = state.roofY;
      state.roofY = null;
      state.level = -1;
    };
  }, [roof]);
  useFrame(() =>
    stepStack(group.current, roof, last.current, fx, height, () => {
      gl.shadowMap.needsUpdate = true;
    }),
  );
  if (floors <= 0) return null;
  return (
    <group ref={group} position={[0, FACADE[kind].top, 0]} name="Floor_Stack">
      {[...set.solids].map(([bucket, geometry]) => (
        <StackMesh key={bucket} bucket={bucket} geometry={geometry} mats={mats} />
      ))}
    </group>
  );
}

function StackMesh({
  bucket,
  geometry,
  mats,
}: {
  bucket: Bucket;
  geometry: BufferGeometry;
  mats: Record<Bucket, Material>;
}) {
  const lit = bucket !== "glow" && bucket !== "glass";
  return <mesh geometry={geometry} material={mats[bucket]} castShadow={lit} receiveShadow={lit} />;
}
