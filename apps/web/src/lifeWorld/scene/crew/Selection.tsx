import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { AdditiveBlending, CanvasTexture, MathUtils, SRGBColorSpace } from "three";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import type { Vec3 } from "../../layout";
import type { BuildingFx } from "../state/runtime";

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
  const column = texture(256, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, `${accent}00`);
    gradient.addColorStop(0.4, `${accent}96`);
    gradient.addColorStop(1, accent);
    ctx.fillStyle = gradient;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalAlpha = 1;
    for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 1.5, 256);
  });
  return { ring, column };
}

interface SelectionRefs {
  root: Group | null;
  ring: Mesh | null;
  core: MeshBasicMaterial | null;
  beam: MeshBasicMaterial | null;
}

function stepSelection(r: SelectionRefs, fx: BuildingFx, t: number, size: number): void {
  if (!r.root || !r.ring || !r.beam || !r.core) return;
  const amount = MathUtils.smoothstep(fx.cut, 0.5, 0.87);
  r.root.visible = amount > 0.005;
  if (!r.root.visible) return;
  const pulse = Math.sin(t * 3.8);
  r.ring.rotation.z = t * 0.37;
  r.ring.scale.setScalar(size * (1 + pulse * 0.035));
  r.core.opacity = amount * (0.91 + 0.09 * pulse);
  r.beam.opacity = amount * (0.38 + 0.05 * pulse);
}

export function Selection({
  position,
  reduced,
  size = 1,
  accent,
  fx,
}: {
  position: Vec3;
  reduced: boolean;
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
    },
    [maps],
  );
  const refs = useRef<SelectionRefs>({
    root: null,
    ring: null,
    core: null,
    beam: null,
  });
  useFrame(({ clock }) => stepSelection(refs.current, fx, reduced ? 0 : clock.elapsedTime, size));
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
        <planeGeometry args={[2.15, 2.15]} />
        <meshBasicMaterial
          ref={(m) => void (refs.current.core = m)}
          map={maps.ring}
          blending={AdditiveBlending}
          toneMapped={false}
          transparent
          depthWrite={false}
        />
      </mesh>
      <group scale={[size, 1, size]}>
        <mesh position={[0, 1.6, 0]}>
          <cylinderGeometry args={[0.39, 0.94, 3.2, 48, 1, true]} />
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
    </group>
  );
}
