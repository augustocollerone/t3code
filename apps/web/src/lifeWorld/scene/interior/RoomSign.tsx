import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  LinearFilter,
  MeshBasicMaterial,
  Path,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Group, Mesh } from "three";
import { DESK_HEIGHT } from "../../layout";
import type { PlanRoom } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { useSceneApi } from "../state/context";
import type { SceneTarget } from "../state/store";
import { groupColor } from "./groupColor";

const PX = 260;
const SIGN_Y = 2.68;

export interface RoomLink {
  /** 1-based part number and total parts of a split group. */
  readonly part: number;
  readonly parts: number;
  /** Floor of the next part, when it is on another floor. */
  readonly otherFloor: number | null;
}

function signSize(room: PlanRoom): [number, number] {
  return room.size === "S" ? [2.0, 0.62] : [2.5, 0.7];
}

function fitText(c: CanvasRenderingContext2D, text: string, max: number): string {
  if (c.measureText(text).width <= max) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && c.measureText(`${chars.join("")}…`).width > max) chars.pop();
  return `${chars.join("")}…`;
}

function signTexture(room: PlanRoom, link: RoomLink | null, selected: boolean): CanvasTexture {
  const [sw, sh] = signSize(room);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * PX);
  canvas.height = Math.round(sh * PX);
  const c = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;
  const hue = groupColor(room.groupId);
  c.fillStyle = selected ? "#141d2e" : "#060a12";
  c.fillRect(0, 0, w, h);
  c.fillStyle = hue;
  c.fillRect(0, 0, 16, h);
  c.strokeStyle = selected ? "#ffffff" : hue;
  c.lineWidth = selected ? 9 : 5;
  c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth);
  c.fillStyle = "#f2f6fb";
  c.font = "700 66px Inter Variable, Inter, system-ui, sans-serif";
  c.fillText(fitText(c, room.name, w - 70), 42, 80);
  const count = room.memberKeys.length;
  const meta = [
    `${String(count).padStart(2, "0")} AGENT${count === 1 ? "" : "S"}`,
    `ROOM ${room.size}`,
  ];
  if (link)
    meta.push(
      link.otherFloor === null
        ? `PART ${link.part}/${link.parts}`
        : `LINKED F${link.otherFloor + 1}`,
    );
  c.fillStyle = hue;
  c.font = "700 38px ui-monospace, SFMono-Regular, Menlo, monospace";
  c.fillText(meta.join("  ·  "), 42, h - 34, w - 70);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  return map;
}

function stepSign(
  group: Group | null,
  sign: Mesh | null,
  fx: BuildingFx,
  camera: { quaternion: Group["quaternion"] },
) {
  if (!group) return;
  group.visible = fx.cut > 0.8;
  if (group.visible && sign) sign.quaternion.copy(camera.quaternion);
}

/** A sign over the back of a meeting room, turned to the camera. Hover selects the room; a click focuses it. */
export function RoomSign({
  room,
  link,
  selected,
  fx,
}: {
  room: PlanRoom;
  link: RoomLink | null;
  selected: boolean;
  fx: BuildingFx;
}) {
  const store = useSceneApi();
  const quiet = signTexture(room, link, false);
  const active = signTexture(room, link, true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the sign's canvas textures on the GPU
  useEffect(
    () => () => {
      quiet.dispose();
      active.dispose();
    },
    [quiet, active],
  );
  const group = useRef<Group>(null);
  const sign = useRef<Mesh>(null);
  useFrame(({ camera }) => stepSign(group.current, sign.current, fx, camera));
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
  const [sw, sh] = signSize(room);
  return (
    <group ref={group} visible={false}>
      <mesh
        ref={sign}
        position={[cx, y + SIGN_Y, cz - room.depth / 2 + 0.25]}
        scale={selected ? 1.1 : 1}
        renderOrder={50}
        onPointerOver={over}
        onClick={click}
      >
        <planeGeometry args={[sw, sh]} />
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

function outlineShape(width: number, depth: number, t: number): ShapeGeometry {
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

/** Floor outline and four corner light bars, merged into one geometry in room-local metres. */
function highlightGeometry(room: PlanRoom): BufferGeometry {
  const w = room.width + 0.1;
  const d = room.depth + 0.1;
  const ring = outlineShape(w, d, 0.15);
  ring.rotateX(-Math.PI / 2);
  ring.translate(0, 0.03, 0);
  const parts: BufferGeometry[] = [ring];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const h = sz < 0 ? 2.5 : 1.5;
    for (const yaw of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new PlaneGeometry(0.16, h);
      bar.rotateY(yaw);
      bar.translate((sx * (w + 0.15)) / 2, h / 2 + 0.03, (sz * (d + 0.15)) / 2);
      parts.push(bar);
    }
  }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  for (const g of parts) g.dispose();
  return merged!;
}

function highlightResources(room: PlanRoom) {
  const hue = new Color(groupColor(room.groupId));
  const bright = hue.clone().lerp(new Color("#ffffff"), 0.65);
  const additive = (color: Color, opacity: number) =>
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
  const fill = new PlaneGeometry(room.width - 0.3, room.depth - 0.3);
  fill.rotateX(-Math.PI / 2);
  const disc = new CircleGeometry(1, 40);
  disc.rotateX(-Math.PI / 2);
  disc.scale(room.tableWidth / 2 + 0.06, 1, room.tableDepth / 2 + 0.06);
  return {
    outline: highlightGeometry(room),
    fill,
    disc,
    line: additive(bright, 1),
    wash: additive(hue, 0.2),
    glow: additive(bright, 0.45),
  };
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface HighlightMats {
  line: MeshBasicMaterial;
  wash: MeshBasicMaterial;
  glow: MeshBasicMaterial;
}

function pulse(m: HighlightMats, t: number, still: boolean): void {
  const k = still ? 1 : 0.8 + 0.2 * Math.sin(t * 1.6);
  m.line.opacity = k;
  m.wash.opacity = 0.2 * k;
  m.glow.opacity = 0.45 * k;
}

/**
 * Selected meeting room: an outline with corner light bars around its footprint, a wash over the
 * room and a glowing table screen, in the group colour. A slow pulse, static for reduced motion.
 */
export function RoomHighlight({ room }: { room: PlanRoom }) {
  const res = highlightResources(room);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the highlight geometry and materials on the GPU
  useEffect(
    () => () => {
      for (const r of Object.values(res)) r.dispose();
    },
    [res],
  );
  const [still] = useState(reducedMotion);
  useFrame((state) => pulse(res, state.clock.elapsedTime, still));
  const [cx, y, cz] = room.center;
  return (
    <group position={[cx, y, cz]}>
      <mesh geometry={res.outline} material={res.line} renderOrder={40} />
      <mesh geometry={res.fill} material={res.wash} position={[0, 0.02, 0]} renderOrder={39} />
      <mesh
        geometry={res.disc}
        material={res.glow}
        position={[0, DESK_HEIGHT + 0.02, 0]}
        renderOrder={41}
      />
    </group>
  );
}
