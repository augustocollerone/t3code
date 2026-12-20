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
import type { PlanDesk, PlanFloor, PlanRoom, PlanSeat } from "../../layout";
import { CUTAWAY } from "./cutaway";
import type { Rect } from "./cutaway";
import { chair, desk, keyboard, monitors, plant } from "./furniture";
import { Kit } from "./kit";
import type { MatKey, MergedSet, ScreenKind } from "./kit";

export interface FloorSetInput {
  readonly kind: BuildingKind;
  readonly floor: PlanFloor;
  readonly seats: Readonly<Record<string, PlanSeat>>;
  /** The interior offset inside the facade: wall caps sit in facade coordinates. */
  readonly offset: readonly [number, number];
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
  readonly monitorFrame: MatKey;
  readonly holo: boolean;
  readonly seat: MatKey;
  readonly seatFrame: MatKey;
}

const DESK_STYLE: Record<BuildingKind, DeskStyle> = {
  workshop: {
    top: "steel",
    frame: "dark",
    base: "panel",
    edge: "accent",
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
    monitorFrame: "accent",
    holo: true,
    seat: "fabric",
    seatFrame: "dark",
  },
  home: {
    top: "wood",
    frame: "woodDark",
    base: "trestle",
    monitorFrame: "dark",
    holo: true,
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
function groundShell(k: Kit, input: FloorSetInput, y: number): void {
  const spec = CUTAWAY[input.kind];
  const [ox, oz] = input.offset;
  const [x0, z0, x1, z1] = spec.room;
  k.box("floor", (x0 + x1) / 2 - ox, y + 0.002, (z0 + z1) / 2 - oz, x1 - x0, 0.006, z1 - z0);
  for (const [a, b, c, d] of spec.walls) cap(k, [a - ox, b - oz, c - ox, d - oz], spec.clipY);
}

/** Upper floor: a slab, a back wall with a window band and low side walls in the theme. */
function upperShell(k: Kit, y: number): void {
  const m = 0.35;
  const x0 = INTERIOR.minX - m;
  const x1 = INTERIOR.maxX + m;
  const z0 = INTERIOR.minZ - m;
  const z1 = INTERIOR.maxZ + m;
  const w = x1 - x0;
  const d = z1 - z0;
  k.box("dark", 0, y - 0.13, 0, w + 0.3, 0.26, d + 0.3);
  k.box("floor", 0, y + 0.002, 0, w, 0.006, d);
  k.box("accent", 0, y - 0.02, z1 + 0.15, w + 0.3, 0.03, 0.02);
  k.block("wall", 0, y, z0 - 0.1, w + 0.2, 2.9, 0.2);
  k.box("accentSoft", 0, y + 1.75, z0 + 0.005, w - 0.6, 0.8, 0.01);
  k.box("accent", 0, y + 1.33, z0 + 0.012, w - 0.6, 0.02, 0.01);
  cap(k, [x0 - 0.1, z0 - 0.2, x1 + 0.1, z0], y + 2.9);
  for (const x of [x0 - 0.1, x1 + 0.1]) {
    k.block("wall", x, y, 0, 0.2, 0.5, d);
    cap(k, [x - 0.1, z0, x + 0.1, z1], y + 0.5);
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

function deskModule(k: Kit, d: PlanDesk, station: number, style: DeskStyle): void {
  const f = deskFrame(d);
  const h = hash(d.id);
  k.at(f.x, f.y, f.z, f.yaw, () => {
    chair(k, style.seat, style.seatFrame, style.edge);
    desk(k, {
      w: DESK_WIDTH,
      d: DESK_DEPTH,
      top: style.top,
      frame: style.frame,
      base: style.base,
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
    if (h % 7 === 3) plant(k, DESK_WIDTH / 2 - 0.12, DESK_HEIGHT, DESK_REACH + 0.42, 0.32);
  });
}

function roomModule(
  k: Kit,
  room: PlanRoom,
  seats: Readonly<Record<string, PlanSeat>>,
  style: DeskStyle,
): void {
  const [cx, y, cz] = room.center;
  const inset = 0.12;
  const rect: Rect = [
    cx - room.width / 2 + inset,
    cz - room.depth / 2 + inset,
    cx + room.width / 2 - inset,
    cz + room.depth / 2 - inset,
  ];
  k.box("rug", cx, y + 0.006, cz, rect[2] - rect[0], 0.008, rect[3] - rect[1]);
  floorFrame(k, "accent", rect, y + 0.012, 0.04);
  for (const x of [rect[0], rect[2]]) {
    for (const z of [rect[1], rect[3]]) {
      k.block("panel", x, y, z, 0.08, 0.9, 0.08);
      k.box("accent", x, y + 0.91, z, 0.09, 0.02, 0.09);
    }
  }
  const tw = room.tableWidth;
  const td = room.tableDepth;
  k.box(style.top, cx, y + DESK_HEIGHT - 0.03, cz, tw, 0.06, td);
  k.box("accent", cx, y + DESK_HEIGHT - 0.065, cz + td / 2, tw - 0.06, 0.02, 0.02);
  k.box("accent", cx, y + DESK_HEIGHT - 0.065, cz - td / 2, tw - 0.06, 0.02, 0.02);
  k.block(
    style.frame,
    cx,
    y,
    cz,
    Math.min(0.5, tw * 0.3),
    DESK_HEIGHT - 0.06,
    Math.min(0.5, td * 0.3),
  );
  k.screen(cx, y + DESK_HEIGHT + 0.012, cz, tw * 0.62, td * 0.62, 0, {
    kind: "map",
    station: -1,
    holo: true,
    tilt: Math.PI / 2,
  });
  for (const key of room.memberKeys) {
    const seat = seats[key];
    if (!seat) continue;
    k.at(seat.position[0], seat.position[1], seat.position[2], seat.yaw, () =>
      chair(k, style.seat, style.seatFrame),
    );
  }
}

/** One floor of a building as merged geometry: shell, corridors, desk modules and rooms. */
export function buildFloorSet(input: FloorSetInput): FloorSet {
  const k = new Kit();
  const y = input.floor.elevation;
  const style = DESK_STYLE[input.kind];
  if (input.floor.index === 0) groundShell(k, input, y);
  else upperShell(k, y);
  corridors(k, y);
  const stations = input.floor.desks.map(({ id }) => id);
  input.floor.desks.forEach((d, i) => deskModule(k, d, i, style));
  for (const room of input.floor.rooms) roomModule(k, room, input.seats, style);
  return { ...k.build(), stations };
}
