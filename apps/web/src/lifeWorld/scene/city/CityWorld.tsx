import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import type { WebGLRenderer } from "three";
import type { WorldModel } from "../../model";
import { CameraRig } from "../camera/CameraRig";
import { BadgeProjector } from "./BadgeProjector";
import { Building } from "./Building";
import type { CityLayout } from "./cityLayout";
import { Ground } from "./Ground";
import { Lights } from "./Lights";
import { StudioEnvironment } from "./StudioEnvironment";

export const SCENE_BG = "#05070a";

function configureRenderer(gl: WebGLRenderer): void {
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
  gl.localClippingEnabled = true;
}

function RendererSetup() {
  const gl = useThree((s) => s.gl);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- configures the WebGL renderer: manual shadow map and local clipping
  useLayoutEffect(() => configureRenderer(gl), [gl]);
  return null;
}

/** The campus inside <Canvas>: lights, ground, buildings, camera rig and badge projection. */
export function CityWorld({ model, layout }: { model: WorldModel; layout: CityLayout }) {
  const fogFar = 175 * Math.max(1, layout.radius / 36);
  return (
    <>
      <color attach="background" args={[SCENE_BG]} />
      <fog attach="fog" args={[SCENE_BG, fogFar * 0.4, fogFar]} />
      <RendererSetup />
      <StudioEnvironment />
      <Lights layout={layout} />
      <Ground model={model} layout={layout} />
      {model.buildings.map((b) => {
        const slot = layout.slots[b.id];
        return slot ? <Building key={b.id} building={b} slot={slot} /> : null;
      })}
      <CameraRig layout={layout} />
      <BadgeProjector buildings={model.buildings} layout={layout} />
    </>
  );
}
