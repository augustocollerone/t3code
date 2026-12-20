import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { AdditiveBlending, CanvasTexture, MathUtils, SRGBColorSpace } from "three";
import type { Camera, Group, Mesh, MeshBasicMaterial, Sprite } from "three";
import type { Vec3 } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { uiScale } from "./identity";

function texture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function selectionMaps(accent: string) {
  const ring = texture(512, 512, (ctx) => {
    ctx.translate(256, 256);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 256);
    halo.addColorStop(0, `${accent}12`);
    halo.addColorStop(0.65, `${accent}42`);
    halo.addColorStop(0.79, `${accent}bc`);
    halo.addColorStop(1, `${accent}00`);
    ctx.fillStyle = halo;
    ctx.fillRect(-256, -256, 512, 512);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    const circle = (r: number, width: number, color: string, arc = Math.PI * 2) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, -arc / 2, arc / 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    circle(181, 5, accent);
    circle(202, 14, accent);
    circle(202, 6, "#ffffff");
    for (let i = 0; i < 8; i++) {
      circle(222, 9, accent, 0.41);
      circle(222, 4, "#ffffff", 0.3);
      ctx.rotate(Math.PI / 4);
    }
  });
  const column = texture(4, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, `${accent}00`);
    gradient.addColorStop(0.4, `${accent}72`);
    gradient.addColorStop(1, accent);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 256);
  });
  const arrow = texture(144, 96, (ctx) => {
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(12, 16);
    ctx.lineTo(72, 46);
    ctx.lineTo(132, 16);
    for (const [color, width] of [
      ["#06101e", 50],
      [accent, 38],
      ["#ffffff", 18],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  });
  return { ring, column, arrow };
}

interface SelectionRefs {
  root: Group | null;
  ring: Mesh | null;
  core: MeshBasicMaterial | null;
  beam: MeshBasicMaterial | null;
  arrow: Sprite | null;
}

function stepSelection(
  r: SelectionRefs,
  fx: BuildingFx,
  t: number,
  camera: Camera,
  viewWidth: number,
  viewHeight: number,
): void {
  if (!r.root || !r.ring || !r.beam || !r.core || !r.arrow) return;
  const amount = MathUtils.smoothstep(fx.cut, 0.5, 0.87);
  r.root.visible = amount > 0.005;
  if (!r.root.visible) return;
  const pulse = Math.sin(t * 3.8);
  r.ring.rotation.z = t * 0.37;
  r.ring.scale.setScalar(1 + pulse * 0.028);
  r.core.opacity = amount * (0.91 + 0.09 * pulse);
  r.beam.opacity = amount * (0.22 + 0.04 * pulse);
  const unit =
    (2 * uiScale(viewWidth, viewHeight)) / (viewHeight * camera.projectionMatrix.elements[5]!);
  r.arrow.scale.set(42 * unit, 28 * unit, 1);
  r.arrow.center.y = 1.14 + 0.11 * pulse;
  r.arrow.material.opacity = amount;
}

/**
 * The selection marker: floor reticle, an additive beam (a mesh, not a light) and a screen-sized
 * chevron above the head. `size` scales the floor parts (1 for an agent, smaller for a pet).
 */
export function Selection({
  position,
  yaw,
  chevronY,
  size = 1,
  accent,
  fx,
}: {
  position: Vec3;
  yaw: number;
  chevronY: number;
  size?: number;
  accent: string;
  fx: BuildingFx;
}) {
  const maps = selectionMaps(accent);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the marker's canvas textures on the GPU
  useEffect(
    () => () => {
      maps.ring.dispose();
      maps.column.dispose();
      maps.arrow.dispose();
    },
    [maps],
  );
  const refs = useRef<SelectionRefs>({
    root: null,
    ring: null,
    core: null,
    beam: null,
    arrow: null,
  });
  useFrame(({ clock, camera, size: view }) =>
    stepSelection(refs.current, fx, clock.elapsedTime, camera, view.width, view.height),
  );
  return (
    <group
      ref={(g) => void (refs.current.root = g)}
      position={[position[0], position[1], position[2]]}
      visible={false}
    >
      <mesh
        ref={(m) => void (refs.current.ring = m)}
        position={[0, 0.034, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={size}
      >
        <planeGeometry args={[2.72, 2.72]} />
        <meshBasicMaterial
          ref={(m) => void (refs.current.core = m)}
          map={maps.ring}
          blending={AdditiveBlending}
          toneMapped={false}
          transparent
          depthWrite={false}
        />
      </mesh>
      <group rotation={[0, yaw, 0]} scale={[size, 1, size]}>
        <mesh position={[0, 1.45, 0.25]}>
          <cylinderGeometry args={[0.58, 1.12, 2.9, 48, 1, true]} />
          <meshBasicMaterial
            ref={(m) => void (refs.current.beam = m)}
            map={maps.column}
            blending={AdditiveBlending}
            toneMapped={false}
            transparent
            depthWrite={false}
          />
        </mesh>
      </group>
      <sprite
        ref={(s) => void (refs.current.arrow = s)}
        position={[0, chevronY, 0]}
        renderOrder={102}
        frustumCulled={false}
      >
        <spriteMaterial
          map={maps.arrow}
          toneMapped={false}
          sizeAttenuation={false}
          depthTest={false}
          depthWrite={false}
          transparent
        />
      </sprite>
    </group>
  );
}
