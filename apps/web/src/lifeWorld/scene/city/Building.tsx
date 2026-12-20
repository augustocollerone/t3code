import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { BoxGeometry, EdgesGeometry, MeshBasicMaterial } from "three";
import type { Group, LineBasicMaterial, PointLight } from "three";
import type { WorldBuilding } from "../../model";
import { KINDS } from "../buildingKinds";
import { damp } from "../camera/cameraMath";
import { FloorCrew } from "../crew/FloorCrew";
import { BuildingInterior } from "../interior/BuildingInterior";
import { createClip } from "../interior/clipping";
import { CUTAWAY } from "../interior/cutaway";
import { useReducedMotion, useRuntime, useScene, useSceneApi } from "../state/context";
import { buildingFx } from "../state/runtime";
import type { BuildingFx } from "../state/runtime";
import type { SceneStore } from "../state/store";
import { BuildingModel } from "./BuildingModel";
import type { CitySlot } from "./cityLayout";
import { fxGoals, stepFx } from "./fx";
import type { FxGoals } from "./fx";
import { CITY_COLOR } from "./colors";

export const CLICK_DRAG_PX = 6;

interface MarkerRefs {
  light: PointLight | null;
  marker: Group | null;
  ring: MeshBasicMaterial | null;
  edge: LineBasicMaterial | null;
}

function stepBuilding(
  store: SceneStore,
  id: string,
  fx: BuildingFx,
  goals: FxGoals,
  refs: MarkerRefs,
  bracket: MeshBasicMaterial,
  hovered: boolean,
  t: number,
  dt: number,
): void {
  const { mode, buildingId } = store.getState();
  stepFx(fx, fxGoals(mode, buildingId, id, goals), dt);
  const sel = mode === "overview" ? fx.sel : fx.sel * 0.35;
  if (refs.light) refs.light.intensity = 14 * (1 - 0.75 * fx.cut) * (1 - 0.7 * fx.dim);
  if (refs.ring) refs.ring.opacity = (0.2 + 0.25 * Math.sin(t * 2.4) ** 2) * sel * (1 - fx.dim);
  bracket.opacity = 0.95 * sel * (1 - fx.dim);
  if (refs.edge) {
    const goal = hovered || fx.sel > 0.5 ? 0.9 : 0.35;
    refs.edge.opacity = damp(refs.edge.opacity, goal, 8, dt) * (1 - 0.6 * fx.dim);
  }
  if (refs.marker) {
    const s = 1 + 0.03 * Math.sin(t * 2.4) * sel + 0.06 * (1 - sel);
    refs.marker.scale.set(s, 1, s);
    refs.marker.visible = sel > 0.01;
  }
}

function Bracket({
  x,
  z,
  sx,
  sz,
  material,
}: {
  x: number;
  z: number;
  sx: number;
  sz: number;
  material: MeshBasicMaterial;
}) {
  const len = 2.2;
  return (
    <group position={[x, 0.16, z]}>
      <mesh position={[(-sx * len) / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[len, 0.16]} />
      </mesh>
      <mesh position={[0, 0, (-sz * len) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[0.16, len]} />
      </mesh>
    </group>
  );
}

const CORNERS = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

/** The interior stays mounted after the building closes until its cutaway has eased shut. */
function useInteriorMounted(open: boolean, fx: BuildingFx): boolean {
  const [closing, setClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setClosing(!open);
  }
  useFrame(() => {
    if (closing && fx.cut < 0.02) setClosing(false);
  });
  return open || closing;
}

export function Building({ building, slot }: { building: WorldBuilding; slot: CitySlot }) {
  const kind = KINDS[building.kind];
  const store = useSceneApi();
  const runtime = useRuntime();
  const reduced = useReducedMotion();
  const fx = buildingFx(runtime, building.id);
  const floors = useScene((s) => s.plans[building.id]?.floors.length ?? 1);
  const open = useScene((s) => s.mode === "interior" && s.buildingId === building.id);
  const mounted = useInteriorMounted(open, fx);
  const clip = createClip(CUTAWAY[building.kind], slot.x);
  const [px, pz] = kind.pad;
  const padEdges = new EdgesGeometry(new BoxGeometry(px, 0.24, pz));
  const bracket = new MeshBasicMaterial({
    color: kind.accent,
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthWrite: false,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees GPU geometry and material owned by this building
  useEffect(
    () => () => {
      padEdges.dispose();
      bracket.dispose();
    },
    [padEdges, bracket],
  );
  const goals = useRef<FxGoals>({ cut: 0, dim: 0, sel: 0 });
  const refs = useRef<MarkerRefs>({ light: null, marker: null, ring: null, edge: null });
  const hovered = useRef(false);

  useFrame((state, delta) => {
    stepBuilding(
      store,
      building.id,
      fx,
      goals.current,
      refs.current,
      bracket,
      hovered.current,
      reduced ? 0 : state.clock.elapsedTime,
      reduced ? 2 : Math.min(delta, 0.1),
    );
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hovered.current = true;
    const s = store.getState();
    if (s.mode === "overview") s.selectBuilding(building.id);
  };
  const onOut = () => {
    hovered.current = false;
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_DRAG_PX) return;
    e.stopPropagation();
    const s = store.getState();
    if (s.mode === "interior" && s.buildingId === building.id) return;
    s.enterBuilding(building.id);
  };

  const ringR = Math.max(px, pz) * 0.62;
  const [ox, oz] = kind.interiorOffset;
  return (
    <group position={[slot.x, 0, slot.z]} name={`Building_${building.id}`}>
      <group onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[px, 0.12, pz]} />
          <meshStandardMaterial color={CITY_COLOR.pad} roughness={0.95} />
        </mesh>
        <lineSegments geometry={padEdges} position={[0, 0.06, 0]}>
          <lineBasicMaterial
            ref={(m) => {
              refs.current.edge = m;
            }}
            color={kind.accent}
            transparent
            opacity={0.35}
            toneMapped={false}
          />
        </lineSegments>
        <BuildingModel
          kind={building.kind}
          url={kind.model}
          accent={kind.accent}
          fx={fx}
          clip={clip}
          upperFloors={floors - 1}
        />
      </group>
      {mounted && (
        <group position={[ox, 0, oz]}>
          <BuildingInterior building={building} fx={fx} clip={clip} />
          <FloorCrew building={building} fx={fx} />
        </group>
      )}
      <group
        ref={(g) => {
          refs.current.marker = g;
        }}
      >
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
          <ringGeometry args={[ringR, ringR + 0.12, 96]} />
          <meshBasicMaterial
            ref={(m) => {
              refs.current.ring = m;
            }}
            color={kind.accent}
            transparent
            opacity={0}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
        {CORNERS.map(([sx, sz]) => (
          <Bracket
            key={`${sx}${sz}`}
            x={(sx * (px + 1.2)) / 2}
            z={(sz * (pz + 1.2)) / 2}
            sx={sx}
            sz={sz}
            material={bracket}
          />
        ))}
      </group>
      <pointLight
        ref={(l) => {
          refs.current.light = l;
        }}
        position={[0, 3.6, 0]}
        color={kind.accent}
        intensity={14}
        distance={16}
        decay={1.6}
      />
    </group>
  );
}
