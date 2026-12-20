import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  LinearFilter,
  Path,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
} from "three";
import type { Group, MeshBasicMaterial } from "three";
import { DESK_HEIGHT } from "../../layout";
import type { PlanRoom } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { useSceneApi } from "../state/context";
import type { SceneTarget } from "../state/store";

const SIGN_W = 1.7;
const SIGN_H = 0.44;
const PX = 300;

function signTexture(
  name: string,
  members: number,
  accent: string,
  selected: boolean,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_W * PX;
  canvas.height = SIGN_H * PX;
  const c = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;
  c.fillStyle = selected ? "#132033" : "#070c15";
  c.fillRect(0, 0, w, h);
  c.fillStyle = accent;
  c.fillRect(0, 0, 10, h);
  c.strokeStyle = selected ? "#f5ffff" : accent;
  c.lineWidth = selected ? 8 : 4;
  c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth);
  const chars = Array.from(name);
  const label = chars.length > 22 ? `${chars.slice(0, 21).join("")}…` : name;
  c.fillStyle = "#e8eef5";
  c.font = "700 50px Inter Variable, Inter, system-ui, sans-serif";
  c.fillText(label, 34, 66, w - 60);
  c.fillStyle = accent;
  c.font = "700 32px ui-monospace, SFMono-Regular, Menlo, monospace";
  c.fillText(`ROOM · ${String(members).padStart(2, "0")} AGENTS`, 34, 112, w - 60);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  return map;
}

function setVisible(group: Group | null, fx: BuildingFx): void {
  if (group) group.visible = fx.cut > 0.8;
}

/** A sign over the back edge of a meeting room. Hover selects the room; a click focuses it. */
export function RoomSign({
  room,
  accent,
  selected,
  fx,
}: {
  room: PlanRoom;
  accent: string;
  selected: boolean;
  fx: BuildingFx;
}) {
  const store = useSceneApi();
  const quiet = signTexture(room.name, room.memberKeys.length, accent, false);
  const active = signTexture(room.name, room.memberKeys.length, accent, true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the sign's canvas textures on the GPU
  useEffect(
    () => () => {
      quiet.dispose();
      active.dispose();
    },
    [quiet, active],
  );
  const group = useRef<Group>(null);
  useFrame(() => setVisible(group.current, fx));
  const target: SceneTarget = { kind: "room", roomId: room.id, groupId: room.groupId };
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    store.getState().hoverTarget(target);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 6) store.getState().activate(target);
  };
  const [cx, y, cz] = room.center;
  return (
    <group ref={group} visible={false}>
      <mesh
        position={[cx, y + 2.05, cz - room.depth / 2 + 0.2]}
        scale={selected ? 1.12 : 1}
        renderOrder={50}
        onPointerOver={over}
        onClick={click}
      >
        <planeGeometry args={[SIGN_W, SIGN_H]} />
        <meshBasicMaterial map={selected ? active : quiet} toneMapped={false} />
      </mesh>
      <mesh
        position={[cx, y + DESK_HEIGHT / 2, cz]}
        visible={false}
        onPointerOver={over}
        onClick={click}
      >
        <boxGeometry args={[room.tableWidth, DESK_HEIGHT, room.tableDepth]} />
      </mesh>
    </group>
  );
}

function outlineGeometry(width: number, depth: number, t: number): ShapeGeometry {
  const outer = new Shape();
  outer.moveTo(-width / 2 - t, -depth / 2 - t);
  outer.lineTo(width / 2 + t, -depth / 2 - t);
  outer.lineTo(width / 2 + t, depth / 2 + t);
  outer.lineTo(-width / 2 - t, depth / 2 + t);
  const hole = new Path();
  hole.moveTo(-width / 2, -depth / 2);
  hole.lineTo(-width / 2, depth / 2);
  hole.lineTo(width / 2, depth / 2);
  hole.lineTo(width / 2, -depth / 2);
  outer.holes.push(hole);
  return new ShapeGeometry(outer);
}

function pulse(material: MeshBasicMaterial | null, t: number): void {
  if (material) material.opacity = 0.75 + 0.25 * Math.sin(t * 3.8);
}

/** Selected meeting room: a glowing outline on the floor around the room. */
export function RoomHighlight({ room, accent }: { room: PlanRoom; accent: string }) {
  const geometry = outlineGeometry(room.width - 0.1, room.depth - 0.1, 0.09);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the outline geometry on the GPU
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useRef<MeshBasicMaterial>(null);
  useFrame((state) => pulse(material.current, state.clock.elapsedTime));
  const [cx, y, cz] = room.center;
  return (
    <mesh
      geometry={geometry}
      position={[cx, y + 0.03, cz]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={40}
    >
      <meshBasicMaterial
        ref={material}
        color={accent}
        blending={AdditiveBlending}
        transparent
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  );
}
