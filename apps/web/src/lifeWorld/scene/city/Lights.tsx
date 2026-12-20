import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Color } from "three";
import type { AmbientLight, DirectionalLight, HemisphereLight, PointLight, SpotLight } from "three";
import { FLOOR_HEIGHT, FLOOR_LEVEL } from "../../layout";
import { KINDS } from "../buildingKinds";
import { damp } from "../camera/cameraMath";
import { INTERIOR_VIEW } from "../camera/poses";
import { INTERIOR_LIGHTING } from "../interior/lighting";
import { indexModel } from "../state/modelIndex";
import { useReducedMotion, useSceneApi } from "../state/context";
import type { SceneStore } from "../state/store";
import type { CityLayout } from "./cityLayout";
import { CITY_COLOR } from "./colors";

const HEMI = 1.9;
const AMBIENT = 0.25;
const SUN = 3.2;
const SIDE_FILL = 1.1;
const BACK_RIM = 1.3;
const RIM_WHITE = new Color("#cfe0ff");

interface LightRefs {
  hemi: HemisphereLight | null;
  amb: AmbientLight | null;
  sun: DirectionalLight | null;
  side: DirectionalLight | null;
  back: DirectionalLight | null;
  key: SpotLight | null;
  rim: SpotLight | null;
  fill: PointLight | null;
}

function stepLights(
  refs: LightRefs,
  level: { value: number },
  store: SceneStore,
  layout: CityLayout,
  dt: number,
) {
  const s = store.getState();
  const goal = s.mode === "interior" ? 1 : 0;
  const prev = level.value;
  level.value = damp(prev, goal, 3.5, dt);
  if (Math.abs(level.value - goal) < 1e-3) level.value = goal;
  const { hemi, amb, sun, side, back, key, rim, fill } = refs;
  if (!hemi || !amb || !sun || !side || !back || !key || !rim || !fill) return;
  const building = s.buildingId ? indexModel(s.model).buildings.get(s.buildingId) : undefined;
  const slot = building ? layout.slots[building.id] : undefined;
  if (!building || !slot || (level.value === 0 && prev === 0)) return;
  const L = level.value;
  const kind = KINDS[building.kind];
  const lit = INTERIOR_LIGHTING[building.kind];
  const bx = slot.x + kind.interiorOffset[0];
  const bz = slot.z + kind.interiorOffset[1];
  const y = FLOOR_LEVEL + s.floor * FLOOR_HEIGHT;
  const yaw = INTERIOR_VIEW[building.kind].yaw;
  const keep = 1 - (1 - lit.ambient) * L;
  hemi.intensity = HEMI * keep;
  amb.intensity = AMBIENT * keep;
  side.intensity = SIDE_FILL * keep;
  back.intensity = BACK_RIM * keep;
  sun.intensity = SUN * (1 - 0.5 * L);
  key.position.set(bx + Math.sin(yaw) * 8, y + 10, bz + Math.cos(yaw) * 8);
  key.target.position.set(bx, y + 0.6, bz - 0.5);
  key.target.updateMatrixWorld();
  key.color.set(lit.key);
  key.intensity = lit.keyIntensity * L;
  rim.position.set(bx - Math.sin(yaw) * 3, y + 7.5, bz - 8);
  rim.target.position.set(bx, y + 1, bz + 1);
  rim.target.updateMatrixWorld();
  rim.color.set(kind.accent).lerp(RIM_WHITE, 0.5);
  rim.intensity = lit.rimIntensity * L;
  fill.position.set(bx, y + 2.6, bz);
  fill.color.set(lit.fill);
  fill.intensity = lit.fillIntensity * L;
}

/**
 * Overview: sky hemisphere, a high key and cool fills; the sun casts the only shadow map. Interior:
 * key, rim and fill move to the open building's active floor. Constant light count, so opening a
 * building never recompiles shaders.
 */
export function Lights({ layout }: { layout: CityLayout }) {
  const store = useSceneApi();
  const reduced = useReducedMotion();
  const refs = useRef<LightRefs>({
    hemi: null,
    amb: null,
    sun: null,
    side: null,
    back: null,
    key: null,
    rim: null,
    fill: null,
  });
  const level = useRef({ value: 0 });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- parents the spot light targets in the three.js scene graph
  useLayoutEffect(() => {
    for (const l of [refs.current.key, refs.current.rim]) if (l) l.parent?.add(l.target);
  }, []);
  useFrame((_, delta) =>
    stepLights(refs.current, level.current, store, layout, reduced ? 2 : Math.min(delta, 0.1)),
  );
  const shadow = Math.max(34, layout.radius);
  return (
    <>
      <hemisphereLight
        ref={(l) => void (refs.current.hemi = l)}
        args={["#9fb0d6", "#1a2130", HEMI]}
      />
      <ambientLight ref={(l) => void (refs.current.amb = l)} intensity={AMBIENT} />
      <directionalLight
        ref={(l) => void (refs.current.sun = l)}
        position={[22, 38, 30]}
        intensity={SUN}
        color={CITY_COLOR.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-shadow}
        shadow-camera-right={shadow}
        shadow-camera-top={shadow}
        shadow-camera-bottom={-shadow}
        shadow-camera-near={1}
        shadow-camera-far={160}
      />
      <directionalLight
        ref={(l) => void (refs.current.side = l)}
        position={[-34, 14, 18]}
        intensity={SIDE_FILL}
        color={CITY_COLOR.sideFill}
      />
      <directionalLight
        ref={(l) => void (refs.current.back = l)}
        position={[-10, 20, -40]}
        intensity={BACK_RIM}
        color={CITY_COLOR.backRim}
      />
      <spotLight
        ref={(l) => void (refs.current.key = l)}
        angle={0.7}
        penumbra={0.7}
        distance={36}
        decay={1.6}
        intensity={0}
      />
      <spotLight
        ref={(l) => void (refs.current.rim = l)}
        angle={0.75}
        penumbra={0.8}
        distance={24}
        decay={1.4}
        intensity={0}
      />
      <pointLight
        ref={(l) => void (refs.current.fill = l)}
        distance={11}
        decay={1.5}
        intensity={0}
      />
    </>
  );
}
