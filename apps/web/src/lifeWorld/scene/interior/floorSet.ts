import { Color } from "three";
import type { BuildingKind } from "../../model";
import {
  CELL_DEPTH,
  DESK_DEPTH,
  DESK_HEIGHT,
  DESK_REACH,
  DESK_WIDTH,
  GRID_ROWS,
  INTERIOR,
  deskYaw,
} from "../../layout";
import type { PlanDesk, PlanFloor, PlanRoom, PlanSeat, RoomSize } from "../../layout";
import { CUTAWAY } from "./cutaway";
import type { Rect } from "./cutaway";
import {
  chair,
  crate,
  deskLamp,
  desk,
  floorLamp,
  keyboard,
  monitors,
  pegboard,
  plant,
  serverRack,
  shelf,
  wallScreen,
} from "./furniture";
import { groupColor } from "./groupColor";
import { Kit } from "./kit";
import type { KitPalette, MatKey, MergedSet, ScreenKind } from "./kit";
import { facadeWall } from "./storey";

export interface FloorSetInput {
  readonly kind: BuildingKind;
  readonly floor: PlanFloor;
  readonly seats: Readonly<Record<string, PlanSeat>>;
  /** The interior offset inside the facade: wall caps sit in facade coordinates. */
  readonly offset: readonly [number, number];
  readonly palette: KitPalette;
}

export interface FloorSet extends MergedSet {
  /** Desk id per screen station index. */
  readonly stations: ReadonlyArray<string>;
}

interface DeskStyle {
  readonly top: MatKey;
  readonly frame: MatKey;
  readonly base: "legs" | "panel" | "trestle";
  readonly edge?: MatKey;
  readonly shelf: boolean;
  readonly monitorFrame: MatKey;
  readonly holo: boolean;
  readonly seat: MatKey;
  readonly seatFrame: MatKey;
}

const DESK_STYLE: Record<BuildingKind, DeskStyle> = {
  workshop: {
    top: "steel",
    frame: "dark",
    base: "legs",
    edge: "accent",
    shelf: true,
    monitorFrame: "dark",
    holo: true,
    seat: "fabric",
    seatFrame: "steel",
  },
  office: {
    top: "panel",
    frame: "dark",
    base: "panel",
    edge: "accent",
    shelf: false,
    monitorFrame: "accent",
    holo: true,
    seat: "fabric",
    seatFrame: "dark",
  },
  home: {
    top: "wood",
    frame: "woodDark",
    base: "trestle",
    shelf: false,
    monitorFrame: "dark",
    holo: false,
    seat: "fabricAlt",
    seatFrame: "woodDark",
  },
};

const SCREEN_SETS: ReadonlyArray<ReadonlyArray<ScreenKind>> = [
  ["code", "log"],
  ["graph", "code"],
  ["map", "bars"],
  ["code"],
  ["log", "radial"],
  ["cad", "code"],
];

/** Free desks and empty chairs: dimmed so taken seats stand out. */
const FREE_SHADE = 0.17;
/** Glass partitions of a meeting room: the back wall, the sides and the knee-high front. */
const ROOM_WALL = { back: 2.1, side: 1.15, front: 0.42, door: 1.1 };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Seat frame of a desk, free or taken (the layout only seats taken desks). */
export function deskFrame(d: PlanDesk): { x: number; y: number; z: number; yaw: number } {
  const yaw = deskYaw(d.cell);
  const distance = DESK_REACH + DESK_DEPTH / 2;
  const [x, y, z] = d.center;
  return { x: x - Math.sin(yaw) * distance, y, z: z - Math.cos(yaw) * distance, yaw };
}

/** The open room of a floor in plan coordinates: the facade's ground-floor room. */
export function shellRect(kind: BuildingKind, offset: readonly [number, number]): Rect {
  const [x0, z0, x1, z1] = CUTAWAY[kind].room;
  return [x0 - offset[0], z0 - offset[1], x1 - offset[0], z1 - offset[1]];
}

function floorFrame(k: Kit, mat: MatKey, [x0, z0, x1, z1]: Rect, y: number, t = 0.03): void {
  k.box(mat, (x0 + x1) / 2, y, z0, x1 - x0, 0.004, t);
  k.box(mat, (x0 + x1) / 2, y, z1, x1 - x0, 0.004, t);
  k.box(mat, x0, y, (z0 + z1) / 2, t, 0.004, z1 - z0);
  k.box(mat, x1, y, (z0 + z1) / 2, t, 0.004, z1 - z0);
}

function cap(k: Kit, [x0, z0, x1, z1]: Rect, y: number): void {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  k.box("dark", cx, y - 0.03, cz, x1 - x0 + 0.02, 0.06, z1 - z0 + 0.02);
  if (x1 - x0 >= z1 - z0) k.box("accent", cx, y + 0.003, cz, x1 - x0 + 0.02, 0.006, 0.035);
  else k.box("accent", cx, y + 0.003, cz, 0.035, 0.006, z1 - z0 + 0.02);
}

/** Ground floor: a plate over the facade floor and caps on the sliced walls. */
function groundShell(k: Kit, input: FloorSetInput, rect: Rect, y: number): void {
  const spec = CUTAWAY[input.kind];
  const [ox, oz] = input.offset;
  const [x0, z0, x1, z1] = rect;
  k.box("floor", (x0 + x1) / 2, y + 0.002, (z0 + z1) / 2, x1 - x0, 0.006, z1 - z0);
  for (const [a, b, c, d] of spec.walls) cap(k, [a - ox, b - oz, c - ox, d - oz], spec.clipY);
}

const UPPER_WALL = 2.9;
const SIDE_WALL = 0.55;

/**
 * Upper floor on the ground floor's footprint: a slab, the facade's back wall seen from inside
 * and knee-high side walls, in the building's own facade style.
 */
function upperShell(k: Kit, kind: BuildingKind, rect: Rect, y: number): void {
  const [x0, z0, x1, z1] = rect;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  k.box("dark", cx, y - 0.13, cz, w + 0.5, 0.26, d + 0.5);
  k.box("floor", cx, y + 0.002, cz, w, 0.006, d);
  k.box("accent", cx, y - 0.02, z1 + 0.25, w + 0.5, 0.03, 0.02);
  k.box("accentSoft", x0 - 0.25, y - 0.02, cz, 0.02, 0.03, d + 0.5);
  k.box("accentSoft", x1 + 0.25, y - 0.02, cz, 0.02, 0.03, d + 0.5);
  k.at(cx, y, z0 - 0.2, Math.PI, () => facadeWall(k, kind, w + 0.4, UPPER_WALL, true));
  cap(k, [x0 - 0.2, z0 - 0.2, x1 + 0.2, z0 - 0.02], y + UPPER_WALL);
  for (const x of [x0 - 0.1, x1 + 0.1]) {
    k.block("wall", x, y, cz, 0.2, SIDE_WALL, d);
    cap(k, [x - 0.1, z0, x + 0.1, z1], y + SIDE_WALL);
  }
}

function corridors(k: Kit, y: number): void {
  for (let row = 1; row < GRID_ROWS; row++) {
    const z = INTERIOR.minZ + row * CELL_DEPTH;
    k.box("line", 0, y + 0.004, z, INTERIOR.maxX - INTERIOR.minX, 0.003, 0.05);
  }
  floorFrame(
    k,
    "accentSoft",
    [INTERIOR.minX, INTERIOR.minZ, INTERIOR.maxX, INTERIOR.maxZ],
    y + 0.005,
  );
}

type Prop = "rack" | "shelf" | "tools" | "crates" | "plant" | "lamp" | "screen";

/** Props along the back wall, cycled left to right; each kind keeps its own character. */
const BACK_PROPS: Record<BuildingKind, ReadonlyArray<Prop>> = {
  workshop: ["rack", "tools", "crates", "screen", "tools", "rack", "plant"],
  office: ["plant", "rack", "screen", "rack", "shelf", "screen", "plant"],
  home: ["shelf", "plant", "screen", "lamp", "shelf", "plant"],
};

const BOOKS: ReadonlyArray<MatKey> = ["fabric", "accentSoft", "white", "fabricAlt", "pot"];

function backProp(
  k: Kit,
  kind: BuildingKind,
  prop: Prop,
  x: number,
  z: number,
  y: number,
  room: number,
) {
  const tall = room >= 0.62;
  if (prop === "rack" && tall) serverRack(k, x, y, z + 0.3, 1.9);
  else if (prop === "rack" || prop === "shelf") {
    const frame = kind === "home" ? "woodDark" : "steel";
    const items = kind === "home" ? BOOKS : (["dark", "panel", "accentSoft"] as const);
    shelf(k, x, y, z + 0.18, 1.0, tall ? 1.7 : 1.3, frame, items);
  } else if (prop === "tools") pegboard(k, x, y + 1.45, z + 0.01, 1.1);
  else if (prop === "crates" && tall) {
    crate(k, x - 0.2, y, z + 0.3, 0.5, "woodDark", "steel", 0.1);
    crate(k, x + 0.32, y, z + 0.26, 0.42, "panel", "accentSoft", -0.15);
    crate(k, x - 0.15, y + 0.4, z + 0.3, 0.38, "woodDark", "steel", 0.4);
  } else if (prop === "plant") plant(k, x, y, z + 0.28, tall ? 1.3 : 0.95);
  else if (prop === "lamp") floorLamp(k, x, y, z + 0.25, "woodDark");
  else if (prop === "screen")
    wallScreen(
      k,
      x,
      y + 1.75,
      z + 0.04,
      1.2,
      0.62,
      0,
      kind === "workshop" ? "cad" : "feed",
      -1,
      "dark",
      "accent",
    );
}

/**
 * Set dressing in the band between the desk grid and the walls: props on the back wall, plants at
 * the corridor ends. Nothing enters the grid, so seats, corridors and the camera stay clear.
 */
function dressing(k: Kit, kind: BuildingKind, rect: Rect, y: number, floor: number): void {
  const [x0, z0, x1] = rect;
  const room = INTERIOR.minZ - 0.12 - z0;
  const core = kind === "office" ? -3.2 : Number.NEGATIVE_INFINITY;
  const props = BACK_PROPS[kind];
  const step = 1.4;
  const count = Math.floor((x1 - x0 - 0.4) / step);
  const start = (x0 + x1) / 2 - ((count - 1) * step) / 2;
  for (let i = 0; i < count; i++) {
    const x = start + i * step;
    if (x - 0.55 < core) continue;
    const prop = props[(i + floor * 2) % props.length]!;
    if (room < 0.3 && prop !== "screen") continue;
    backProp(k, kind, prop, x, z0, y, room);
  }
  const side = Math.min(INTERIOR.minX - x0, x1 - INTERIOR.maxX);
  if (side < 0.32) return;
  for (let row = 0; row <= GRID_ROWS; row++) {
    const z = INTERIOR.minZ + row * CELL_DEPTH;
    for (const [x, edge] of [
      [(x0 + INTERIOR.minX) / 2, INTERIOR.minX - x0],
      [(x1 + INTERIOR.maxX) / 2, x1 - INTERIOR.maxX],
    ] as const) {
      if (edge < 0.32 || (row === 0 && x < core + 0.6)) continue;
      plant(k, x, y, z, row % 2 === 0 ? 1.1 : 0.8);
    }
  }
}

function deskModule(
  k: Kit,
  kind: BuildingKind,
  d: PlanDesk,
  station: number,
  style: DeskStyle,
): void {
  const f = deskFrame(d);
  const h = hash(d.id);
  const draw = () =>
    k.at(f.x, f.y, f.z, f.yaw, () => {
      if (!d.agentKey) {
        // Unassigned stations are parked with the chair tucked in and displays folded.
        k.at(0, 0, 0.36, 0, () => chair(k, style.seat, style.seatFrame));
        desk(k, { w: DESK_WIDTH, d: DESK_DEPTH, top: "fabric", frame: "fabric" });
        return;
      }
      chair(k, style.seat, style.seatFrame, style.edge);
      desk(k, {
        w: DESK_WIDTH,
        d: DESK_DEPTH,
        top: style.top,
        frame: style.frame,
        base: style.base,
        shelf: style.shelf,
        ...(style.edge ? { edge: style.edge } : {}),
      });
      const kinds = SCREEN_SETS[h % SCREEN_SETS.length]!;
      monitors(k, {
        station,
        kinds,
        frame: style.monitorFrame,
        w: kinds.length > 1 ? 0.44 : 0.56,
        h: 0.28,
        depth: 0.36,
        lift: style.holo ? 0.05 : 0.1,
        holo: style.holo,
      });
      keyboard(k, "dark", style.edge);
      const right = DESK_WIDTH / 2 - 0.12;
      const back = DESK_REACH + 0.42;
      if (kind === "home" && h % 3 !== 0)
        deskLamp(k, -right + 0.04, DESK_HEIGHT, back, "woodDark", "glow", 0.5);
      if (kind === "workshop" && h % 3 === 1)
        crate(k, right - 0.06, 0, DESK_REACH + 0.1, 0.32, "woodDark", "accentSoft");
      if (h % 5 === 3 || (kind === "home" && h % 4 === 1)) plant(k, right, DESK_HEIGHT, back, 0.32);
    });
  if (d.agentKey === null) k.shade(FREE_SHADE, draw);
  else draw();
}

/** Seat offsets on a room's oval, same as the layout's (`layout/geometry.ts`). */
function ovalSlots(rx: number, rz: number, count: number): Array<readonly [number, number]> {
  const steps = 256;
  const lengths = [0];
  for (let i = 1; i <= steps; i++) {
    const a = ((i - 1) * 2 * Math.PI) / steps;
    const b = (i * 2 * Math.PI) / steps;
    lengths.push(
      lengths[i - 1]! +
        Math.hypot(rx * (Math.cos(b) - Math.cos(a)), rz * (Math.sin(b) - Math.sin(a))),
    );
  }
  return Array.from({ length: count }, (_, index) => {
    const distance = (index * lengths[steps]!) / count;
    const upper = lengths.findIndex((length) => length > distance);
    const lower = upper - 1;
    const fraction = (distance - lengths[lower]!) / (lengths[upper]! - lengths[lower]!);
    const angle = ((lower + fraction) * 2 * Math.PI) / steps;
    return [rx * Math.cos(angle), rz * Math.sin(angle)] as const;
  });
}

const ROOM_SLOTS: Record<RoomSize, ReadonlyArray<readonly [number, number]>> = {
  S: ovalSlots(0.92, 0.88, 4),
  M: ovalSlots(1.45, 1.27, 8),
  L: ovalSlots(1.74, 2.2, 14),
};

export function roomRect(room: PlanRoom, inset = 0.1): Rect {
  const [cx, , cz] = room.center;
  return [
    cx - room.width / 2 + inset,
    cz - room.depth / 2 + inset,
    cx + room.width / 2 - inset,
    cz + room.depth / 2 - inset,
  ];
}

type Side = "left" | "right" | "back" | "front";

/** The side of `a` that touches `b`, when the two rooms share an edge. */
function sharedSide(a: PlanRoom, b: PlanRoom): Side | null {
  const [ax0, az0, ax1, az1] = roomRect(a, 0);
  const [bx0, bz0, bx1, bz1] = roomRect(b, 0);
  const zOverlap = Math.min(az1, bz1) - Math.max(az0, bz0) > 0.5;
  const xOverlap = Math.min(ax1, bx1) - Math.max(ax0, bx0) > 0.5;
  if (zOverlap && Math.abs(ax1 - bx0) < 0.01) return "right";
  if (zOverlap && Math.abs(ax0 - bx1) < 0.01) return "left";
  if (xOverlap && Math.abs(az1 - bz0) < 0.01) return "front";
  if (xOverlap && Math.abs(az0 - bz1) < 0.01) return "back";
  return null;
}

/** A glass partition from (ax, az) to (bx, bz) with a neon top edge and a dark kick plate. */
function partition(k: Kit, ax: number, az: number, bx: number, bz: number, y: number, h: number) {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.05) return;
  const yaw = Math.atan2(bx - ax, bz - az) - Math.PI / 2;
  k.at((ax + bx) / 2, y, (az + bz) / 2, yaw, () => {
    k.block("glass", 0, 0.06, 0, len, h - 0.06, 0.03);
    k.box("accent", 0, h, 0, len, 0.025, 0.045);
    k.block("dark", 0, 0, 0, len, 0.06, 0.06);
  });
}

function post(k: Kit, x: number, z: number, y: number, h: number): void {
  k.block("steel", x, y, z, 0.06, h, 0.06);
  k.box("accent", x, y + h + 0.012, z, 0.07, 0.025, 0.07);
}

/** A wall along one side, split around an opening of `gap` metres centred on it. */
function wallWithGap(
  k: Kit,
  from: readonly [number, number],
  to: readonly [number, number],
  y: number,
  h: number,
  gap: number,
): void {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (gap <= 0) return partition(k, from[0], from[1], to[0], to[1], y, h);
  const t = (len - gap) / 2 / len;
  const mid0 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t] as const;
  const mid1 = [to[0] - (to[0] - from[0]) * t, to[1] - (to[1] - from[1]) * t] as const;
  partition(k, from[0], from[1], mid0[0], mid0[1], y, h);
  partition(k, mid1[0], mid1[1], to[0], to[1], y, h);
  post(k, mid0[0], mid0[1], y, h);
  post(k, mid1[0], mid1[1], y, h);
}

function roomModule(
  k: Kit,
  room: PlanRoom,
  floor: PlanFloor,
  seats: Readonly<Record<string, PlanSeat>>,
  style: DeskStyle,
): void {
  const [cx, y, cz] = room.center;
  const hue = new Color(groupColor(room.groupId));
  const rect = roomRect(room);
  const [x0, z0, x1, z1] = rect;
  const linked = room.linkedRoomId
    ? floor.rooms.find(({ id }) => id === room.linkedRoomId)
    : undefined;
  const back = room.linkedRoomId
    ? floor.rooms.find(({ linkedRoomId }) => linkedRoomId === room.id)
    : undefined;
  const doors = new Set<Side>();
  for (const other of [linked, back]) {
    const side = other && other.id !== room.id ? sharedSide(room, other) : null;
    if (side) doors.add(side);
  }
  k.paint("accent", hue, () =>
    k.paint("accentSoft", hue.clone().multiplyScalar(0.45), () =>
      k.paint("glass", hue, () =>
        k.paint("rug", hue.clone().multiplyScalar(0.035), () => {
          k.box("rug", cx, y + 0.006, cz, x1 - x0, 0.008, z1 - z0);
          floorFrame(k, "accent", rect, y + 0.012, 0.05);
          floorFrame(
            k,
            "accentSoft",
            [x0 + 0.16, z0 + 0.16, x1 - 0.16, z1 - 0.16],
            y + 0.012,
            0.02,
          );
          const sideH = (side: Side) => (doors.has(side) ? ROOM_WALL.door : 0);
          wallWithGap(k, [x0, z0], [x1, z0], y, ROOM_WALL.back, sideH("back"));
          wallWithGap(k, [x0, z0], [x0, z1], y, ROOM_WALL.side, sideH("left"));
          wallWithGap(k, [x1, z0], [x1, z1], y, ROOM_WALL.side, sideH("right"));
          wallWithGap(
            k,
            [x0, z1],
            [x1, z1],
            y,
            ROOM_WALL.front,
            Math.max(ROOM_WALL.door, sideH("front")),
          );
          for (const [px, pz, ph] of [
            [x0, z0, ROOM_WALL.back],
            [x1, z0, ROOM_WALL.back],
            [x0, z1, ROOM_WALL.side],
            [x1, z1, ROOM_WALL.side],
          ] as const)
            post(k, px, pz, y, ph);
          for (const side of doors) threshold(k, rect, side, y);
          table(k, room, style);
        }),
      ),
    ),
  );
  const taken = new Map<number, PlanSeat>();
  for (const key of room.memberKeys) {
    const seat = seats[key];
    if (seat?.roomSlot !== undefined) taken.set(seat.roomSlot, seat);
  }
  ROOM_SLOTS[room.size].forEach(([dx, dz], slot) => {
    const draw = () =>
      k.at(cx + dx, y, cz + dz, Math.atan2(-dx, -dz), () =>
        chair(k, style.seat, style.seatFrame, style.edge),
      );
    if (taken.has(slot)) draw();
    else k.shade(FREE_SHADE, draw);
  });
}

/** A glowing doorway sill between two linked rooms. */
function threshold(k: Kit, [x0, z0, x1, z1]: Rect, side: Side, y: number): void {
  const w = ROOM_WALL.door;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (side === "left" || side === "right") {
    const x = side === "left" ? x0 - 0.1 : x1 + 0.1;
    k.box("accent", x, y + 0.014, cz, 0.24, 0.006, w);
    for (const dz of [-0.3, 0, 0.3]) k.box("glow", x, y + 0.018, cz + dz, 0.1, 0.004, 0.1);
  } else {
    const z = side === "back" ? z0 - 0.1 : z1 + 0.1;
    k.box("accent", cx, y + 0.014, z, w, 0.006, 0.24);
  }
  const vertical = side === "left" || side === "right";
  const x = side === "left" ? x0 : side === "right" ? x1 : cx;
  const z = side === "back" ? z0 : side === "front" ? z1 : cz;
  const lintel = ROOM_WALL.back;
  k.box("accent", x, y + lintel, z, vertical ? 0.06 : w, 0.06, vertical ? w : 0.06);
  for (const s of [-1, 1]) {
    post(k, vertical ? x : x + (s * w) / 2, vertical ? z + (s * w) / 2 : z, y, lintel);
  }
  k.box(
    "glow",
    x,
    y + lintel - 0.05,
    z,
    vertical ? 0.02 : w - 0.1,
    0.02,
    vertical ? w - 0.1 : 0.02,
  );
}

/** Rounded table on a pedestal with a neon rim, a holo emitter and its table screen. */
function table(k: Kit, room: PlanRoom, style: DeskStyle): void {
  const [cx, y, cz] = room.center;
  const rx = room.tableWidth / 2;
  const rz = room.tableDepth / 2;
  const top = y + DESK_HEIGHT;
  k.oval(style.top, cx, top - 0.06, cz, rx, rz, 0.06, 40);
  k.oval("accent", cx, top - 0.075, cz, rx + 0.012, rz + 0.012, 0.018, 40);
  k.oval(style.frame, cx, y + 0.02, cz, 0.21, 0.21, DESK_HEIGHT - 0.08, 12);
  k.oval(style.frame, cx, y, cz, Math.min(rx * 0.5, 0.55), Math.min(rz * 0.5, 0.55), 0.03, 20);
  k.oval("dark", cx, top, cz, 0.2, 0.2, 0.025, 16);
  k.oval("accent", cx, top + 0.025, cz, 0.12, 0.12, 0.006, 16);
  k.screen(cx, top + 0.012, cz, rx * 1.15, rz * 1.15, 0, {
    kind: "map",
    station: -1,
    holo: true,
    tilt: Math.PI / 2,
  });
  k.screen(cx, top + 0.34, cz, Math.min(0.8, rx * 1.1), 0.42, 0, {
    kind: room.size === "S" ? "radial" : "graph",
    station: -1,
    holo: true,
    tilt: 0.25,
  });
}

/** One floor of a building as merged geometry: shell, dressing, corridors, desks and rooms. */
export function buildFloorSet(input: FloorSetInput): FloorSet {
  const k = new Kit(input.palette);
  const y = input.floor.elevation;
  const style = DESK_STYLE[input.kind];
  const rect = shellRect(input.kind, input.offset);
  if (input.floor.index === 0) groundShell(k, input, rect, y);
  else upperShell(k, input.kind, rect, y);
  dressing(k, input.kind, rect, y, input.floor.index);
  corridors(k, y);
  const stations = input.floor.desks.map(({ id }) => id);
  input.floor.desks.forEach((d, i) => deskModule(k, input.kind, d, i, style));
  for (const room of input.floor.rooms) roomModule(k, room, input.floor, input.seats, style);
  return { ...k.build(), stations };
}
