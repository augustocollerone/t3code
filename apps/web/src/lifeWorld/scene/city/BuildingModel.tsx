import { useGLTF } from "@react-three/drei";
import { Component, Suspense } from "react";
import type { ReactNode } from "react";
import { Box3 } from "three";
import type { Object3D } from "three";
import type { BuildingClip } from "../interior/clipping";
import type { BuildingFx } from "../state/runtime";
import { FloorStack } from "./FloorStack";
import type { Footprint } from "./FloorStack";
import { useModelFx } from "./fx";
import { CITY_COLOR } from "./colors";

class ModelBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

interface ModelProps {
  url: string;
  accent: string;
  fx: BuildingFx;
  clip: BuildingClip;
  /** Plan floors above the ground floor. */
  upperFloors: number;
}

const FALLBACK: Footprint = { top: 4, cx: 0, cz: 0, width: 8, depth: 7 };

function footprintOf(object: Object3D): Footprint {
  const box = new Box3().setFromObject(object);
  return {
    top: box.max.y,
    cx: (box.min.x + box.max.x) / 2,
    cz: (box.min.z + box.max.z) / 2,
    width: (box.max.x - box.min.x) * 0.78,
    depth: (box.max.z - box.min.z) * 0.78,
  };
}

function Placeholder({ accent, fx, upperFloors }: Omit<ModelProps, "url" | "clip">) {
  return (
    <group name="Building_placeholder">
      <mesh position={[0, 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[8, 4, 7]} />
        <meshStandardMaterial color={CITY_COLOR.placeholder} roughness={0.88} />
      </mesh>
      <FloorStack floors={upperFloors} footprint={FALLBACK} accent={accent} fx={fx} />
    </group>
  );
}

function GltfModel({ url, accent, fx, clip, upperFloors }: ModelProps) {
  const { scene } = useGLTF(url, false);
  const clone = scene.clone(true);
  const footprint = footprintOf(scene);
  useModelFx(clone, accent, fx, clip);
  return (
    <>
      <primitive object={clone} />
      <FloorStack floors={upperFloors} footprint={footprint} accent={accent} fx={fx} />
    </>
  );
}

/** The building GLB as the ground-floor facade, with a placeholder when it fails to load. */
export function BuildingModel(props: ModelProps) {
  const placeholder = (
    <Placeholder accent={props.accent} fx={props.fx} upperFloors={props.upperFloors} />
  );
  return (
    <ModelBoundary fallback={placeholder}>
      <Suspense fallback={placeholder}>
        <GltfModel {...props} />
      </Suspense>
    </ModelBoundary>
  );
}
