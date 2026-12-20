import { useGLTF } from "@react-three/drei";
import { Component, Suspense } from "react";
import type { ReactNode } from "react";
import type { BuildingKind } from "../../model";
import type { BuildingClip } from "../interior/clipping";
import type { BuildingFx } from "../state/runtime";
import { FloorStack } from "./FloorStack";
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
  kind: BuildingKind;
  url: string;
  accent: string;
  fx: BuildingFx;
  clip: BuildingClip;
  /** Plan floors above the ground floor. */
  upperFloors: number;
}

function Placeholder({ kind, accent, fx, upperFloors }: Omit<ModelProps, "url" | "clip">) {
  return (
    <group name="Building_placeholder">
      <mesh position={[0, 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[8, 4, 7]} />
        <meshStandardMaterial color={CITY_COLOR.placeholder} roughness={0.88} />
      </mesh>
      <FloorStack kind={kind} floors={upperFloors} accent={accent} fx={fx} roof={null} />
    </group>
  );
}

function GltfModel({ kind, url, accent, fx, clip, upperFloors }: ModelProps) {
  const { scene } = useGLTF(url, false);
  const clone = scene.clone(true);
  const roof = clone.getObjectByName("Cutaway_Roof") ?? null;
  useModelFx(clone, accent, fx, clip);
  return (
    <>
      <primitive object={clone} />
      <FloorStack kind={kind} floors={upperFloors} accent={accent} fx={fx} roof={roof} />
    </>
  );
}

/** The building GLB as the ground-floor facade, with a placeholder when it fails to load. */
export function BuildingModel(props: ModelProps) {
  const placeholder = (
    <Placeholder
      kind={props.kind}
      accent={props.accent}
      fx={props.fx}
      upperFloors={props.upperFloors}
    />
  );
  return (
    <ModelBoundary fallback={placeholder}>
      <Suspense fallback={placeholder}>
        <GltfModel {...props} />
      </Suspense>
    </ModelBoundary>
  );
}
