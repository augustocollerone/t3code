import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import { FLOOR_HEIGHT } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { createStackPalette, disposeStackPalette } from "./materials";

export interface Footprint {
  readonly top: number;
  readonly cx: number;
  readonly cz: number;
  readonly width: number;
  readonly depth: number;
}

const STOREY = FLOOR_HEIGHT * 0.86;

function setStackVisible(group: Group | null, fx: BuildingFx): void {
  if (group) group.visible = fx.cut < 0.35;
}

/**
 * Upper floors of the plan, stacked on the GLB facade in the overview so a busy building visibly
 * grows. The interior view replaces them with the plan's own floors.
 */
export function FloorStack({
  floors,
  footprint,
  accent,
  fx,
}: {
  floors: number;
  footprint: Footprint;
  accent: string;
  fx: BuildingFx;
}) {
  const palette = createStackPalette(accent);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the GPU materials of this stack
  useEffect(() => () => disposeStackPalette(palette), [palette]);
  const group = useRef<Group>(null);
  useFrame(() => setStackVisible(group.current, fx));
  if (floors <= 0) return null;
  const w = footprint.width;
  const d = footprint.depth;
  return (
    <group ref={group} position={[footprint.cx, footprint.top, footprint.cz]} name="Floor_Stack">
      {Array.from({ length: floors }, (_, i) => (
        <group key={i} position={[0, i * STOREY, 0]}>
          <mesh position={[0, 0.12, 0]} material={palette.slab} castShadow receiveShadow>
            <boxGeometry args={[w, 0.24, d]} />
          </mesh>
          <mesh position={[0, 0.24 + (STOREY - 0.5) / 2, 0]} material={palette.glass}>
            <boxGeometry args={[w - 0.5, STOREY - 0.5, d - 0.5]} />
          </mesh>
          {[-1, 1].flatMap((sx) =>
            [-1, 1].map((sz) => (
              <mesh
                key={`${sx}${sz}`}
                position={[(sx * (w - 0.5)) / 2, 0.24 + (STOREY - 0.5) / 2, (sz * (d - 0.5)) / 2]}
                material={palette.frame}
                castShadow
              >
                <boxGeometry args={[0.16, STOREY - 0.5, 0.16]} />
              </mesh>
            )),
          )}
          <mesh position={[0, 0.25, d / 2 + 0.005]} material={palette.neon}>
            <boxGeometry args={[w - 0.1, 0.04, 0.02]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, floors * STOREY + 0.1, 0]} material={palette.slab} castShadow>
        <boxGeometry args={[w + 0.1, 0.2, d + 0.1]} />
      </mesh>
      <mesh position={[0, floors * STOREY + 0.22, d / 2 + 0.05]} material={palette.neon}>
        <boxGeometry args={[w, 0.05, 0.03]} />
      </mesh>
    </group>
  );
}
