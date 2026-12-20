import { useEffect } from "react";
import { BackSide, Color, ShaderMaterial, Vector3 } from "three";
import type { Camera } from "three";

const VERTEX = /* glsl */ `
  uniform float fadeDistance;
  varying vec3 localPosition;
  varying vec3 worldPosition;
  void main() {
    localPosition = position.xzy * (1.0 + fadeDistance);
    vec4 world = modelMatrix * vec4(localPosition, 1.0);
    worldPosition = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 cameraOnPlane;
  uniform float cellSize;
  uniform float sectionSize;
  uniform vec3 cellColor;
  uniform vec3 sectionColor;
  uniform float fadeDistance;
  uniform float fadeStrength;
  uniform float cellThickness;
  uniform float sectionThickness;
  varying vec3 localPosition;
  varying vec3 worldPosition;

  float gridLine(float size, float thickness) {
    vec2 r = localPosition.xz / size;
    vec2 grid = abs(fract(r - 0.5) - 0.5) / fwidth(r);
    float line = min(grid.x, grid.y) + 1.0 - thickness;
    return 1.0 - min(line, 1.0);
  }

  void main() {
    float g1 = gridLine(cellSize, cellThickness);
    float g2 = gridLine(sectionSize, sectionThickness);
    float d = 1.0 - min(distance(cameraOnPlane, worldPosition) / fadeDistance, 1.0);
    vec3 color = mix(cellColor, sectionColor, min(1.0, sectionThickness * g2));
    gl_FragColor = vec4(color, (g1 + g2) * pow(d, fadeStrength));
    gl_FragColor.a = mix(0.75 * gl_FragColor.a, gl_FragColor.a, g2);
    if (gl_FragColor.a <= 0.0) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface GridProps {
  readonly size: number;
  readonly cellSize: number;
  readonly cellThickness: number;
  readonly cellColor: string;
  readonly sectionSize: number;
  readonly sectionThickness: number;
  readonly sectionColor: string;
  readonly fadeDistance: number;
  readonly fadeStrength: number;
}

function gridMaterial(p: GridProps) {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    side: BackSide,
    uniforms: {
      cameraOnPlane: { value: new Vector3() },
      cellSize: { value: p.cellSize },
      sectionSize: { value: p.sectionSize },
      cellColor: { value: new Color(p.cellColor) },
      sectionColor: { value: new Color(p.sectionColor) },
      fadeDistance: { value: p.fadeDistance },
      fadeStrength: { value: p.fadeStrength },
      cellThickness: { value: p.cellThickness },
      sectionThickness: { value: p.sectionThickness },
    },
  });
}

/** Infinite ground grid that fades out around the camera; one draw call, updated only when a frame renders. */
export function GroundGrid({
  y,
  size,
  cellSize,
  cellThickness,
  cellColor,
  sectionSize,
  sectionThickness,
  sectionColor,
  fadeDistance,
  fadeStrength,
}: GridProps & { readonly y: number }) {
  const material = gridMaterial({
    size,
    cellSize,
    cellThickness,
    cellColor,
    sectionSize,
    sectionThickness,
    sectionColor,
    fadeDistance,
    fadeStrength,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the grid shader program on the GPU
  useEffect(() => () => material.dispose(), [material]);
  const onBeforeRender = (_r: unknown, _s: unknown, camera: Camera) => {
    material.uniforms.cameraOnPlane!.value.set(camera.position.x, y, camera.position.z);
  };
  return (
    <mesh
      position={[0, y, 0]}
      frustumCulled={false}
      material={material}
      onBeforeRender={onBeforeRender}
    >
      <planeGeometry args={[size, size]} />
    </mesh>
  );
}
