import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import type { WebGLRenderer } from "three";
import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
} from "three";

export const ENVIRONMENT_INTENSITY = 0.48;

const SOFTBOXES: ReadonlyArray<readonly [number, number, number, number, number, string, number]> =
  [
    [-3, 4, 4, 4, 2, "#f4f7ff", 3.2],
    [4, 1, 2, 0.65, 4, "#c6dcff", 2.1],
    [0, 5, -1, 3, 2, "#ffffff", 1.6],
    [-2, 2, -4, 4, 0.45, "#9dbaff", 2.4],
  ];

function studioScene() {
  const scene = new Scene();
  scene.add(
    new Mesh(
      new BoxGeometry(20, 20, 20),
      new MeshBasicMaterial({ color: "#080c14", side: BackSide }),
    ),
  );
  for (const [x, y, z, w, h, color, power] of SOFTBOXES) {
    const box = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }),
    );
    box.position.set(x, y, z);
    box.lookAt(0, 0, 0);
    scene.add(box);
  }
  return scene;
}

function installEnvironment(gl: WebGLRenderer, scene: Scene): () => void {
  const pmrem = new PMREMGenerator(gl);
  const studio = studioScene();
  const target = pmrem.fromScene(studio, 0.035);
  studio.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    (node.material as MeshBasicMaterial).dispose();
  });
  pmrem.dispose();
  scene.environment = target.texture;
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;
  return () => {
    scene.environment = null;
    target.dispose();
  };
}

/** Image-based lighting from a procedural softbox studio, filtered once. No image file. */
export function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the PMREM environment texture of the three.js scene
  useLayoutEffect(() => installEnvironment(gl, scene), [gl, scene]);
  return null;
}
