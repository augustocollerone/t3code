/**
 * Procedural storeys in each building kind's facade style: the interior's upper floors and the
 * overview's stacked floors use the same walls, so a tall building reads as one building.
 */
import type { BuildingKind } from "../../model";
import type { Rect } from "./cutaway";
import type { Kit } from "./kit";

/** Storey height of the stacked floors in the overview, per facade rhythm. */
export const STOREY_HEIGHT: Record<BuildingKind, number> = {
  workshop: 3.3,
  office: 3.05,
  home: 2.9,
};

const WALL_T = 0.18;

function officeFace(k: Kit, len: number, h: number, z: number, dir: 1 | -1): void {
  const top = h - 0.42;
  const bottom = 0.32;
  k.box("window", 0, (top + bottom) / 2, z + dir * 0.01, len - 0.12, top - bottom, 0.02);
  const bays = Math.max(2, Math.round(len / 1.25));
  for (let i = 0; i <= bays; i++) {
    const x = -len / 2 + 0.06 + (i * (len - 0.12)) / bays;
    k.box("metal", x, (top + bottom) / 2, z + dir * 0.035, 0.07, top - bottom, 0.05);
  }
  k.box("metal", 0, bottom + (top - bottom) * 0.62, z + dir * 0.035, len - 0.12, 0.05, 0.05);
  k.box("panel", 0, top + 0.21, z + dir * 0.03, len, 0.42, 0.04);
}

function workshopFace(k: Kit, len: number, h: number, z: number, dir: 1 | -1, ribs: boolean) {
  const w0 = h * 0.5;
  const w1 = h * 0.78;
  k.box("window", 0, (w0 + w1) / 2, z + dir * 0.012, len - 0.5, w1 - w0, 0.02);
  for (const y of [w0, w1]) k.box("steel", 0, y, z + dir * 0.04, len - 0.4, 0.07, 0.06);
  const bays = Math.max(2, Math.round(len / 2.4));
  for (let i = 1; i < bays; i++) {
    const x = -len / 2 + (i * len) / bays;
    k.box("steel", x, (w0 + w1) / 2, z + dir * 0.04, 0.08, w1 - w0, 0.06);
  }
  if (!ribs) return;
  const n = Math.floor((len - 0.5) / 0.42);
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + 0.25 + i * 0.42;
    k.box("steel", x, w0 / 2, z + dir * 0.02, 0.05, w0 - 0.04, 0.03);
    k.box("steel", x, (w1 + h) / 2, z + dir * 0.02, 0.05, h - w1 - 0.04, 0.03);
  }
}

function homeFace(k: Kit, len: number, h: number, z: number, dir: 1 | -1): void {
  k.box("woodDark", 0, 0.09, z + dir * 0.02, len, 0.18, 0.04);
  k.box("woodDark", 0, h - 0.1, z + dir * 0.02, len, 0.2, 0.04);
  const n = Math.max(1, Math.round(len / 2.3));
  const ww = 1.0;
  const wh = Math.min(1.1, h * 0.4);
  const wy = h * 0.52;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + ((i + 0.5) * len) / n;
    k.box("white", x, wy, z + dir * 0.025, ww + 0.14, wh + 0.14, 0.05);
    k.box("window", x, wy, z + dir * 0.055, ww, wh, 0.02);
    k.box("white", x, wy, z + dir * 0.07, 0.05, wh, 0.02);
    k.box("white", x, wy, z + dir * 0.07, ww, 0.05, 0.02);
    k.box("woodDark", x, wy - wh / 2 - 0.1, z + dir * 0.08, ww + 0.3, 0.06, 0.12);
  }
}

/**
 * One wall in the local frame: it spans x in [-len/2, len/2] from y = 0 to `h`, its outer face
 * at z = 0 facing +Z. `inner` also details the inside face (the interior's back wall).
 */
export function facadeWall(
  k: Kit,
  kind: BuildingKind,
  len: number,
  h: number,
  inner: boolean,
): void {
  const core = kind === "office" ? "dark" : "wall";
  k.box(core, 0, h / 2, -WALL_T / 2, len, h, WALL_T);
  const faces: Array<[z: number, dir: 1 | -1]> = [[0, 1]];
  if (inner) faces.push([-WALL_T, -1]);
  for (const [z, dir] of faces) {
    if (kind === "office") officeFace(k, len, h, z, dir);
    else if (kind === "workshop") workshopFace(k, len, h, z, dir, dir === 1);
    else homeFace(k, len, h, z, dir);
  }
}

/** A closed storey on `rect` from y0: slab, four facade walls and a neon line at the slab. */
export function closedStorey(k: Kit, kind: BuildingKind, rect: Rect, y0: number, h: number): void {
  const [x0, z0, x1, z1] = rect;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  k.box("dark", cx, y0 + 0.11, cz, w + 0.16, 0.22, d + 0.16);
  k.box("accent", cx, y0 + 0.2, z1 + 0.085, w + 0.12, 0.035, 0.02);
  k.box("accent", cx, y0 + 0.2, z0 - 0.085, w + 0.12, 0.035, 0.02);
  k.box("accent", x0 - 0.085, y0 + 0.2, cz, 0.02, 0.035, d + 0.12);
  k.box("accent", x1 + 0.085, y0 + 0.2, cz, 0.02, 0.035, d + 0.12);
  const wh = h - 0.22;
  const walls: Array<[x: number, z: number, yaw: number, len: number]> = [
    [cx, z1, 0, w],
    [cx, z0, Math.PI, w],
    [x0, cz, -Math.PI / 2, d - 2 * WALL_T],
    [x1, cz, Math.PI / 2, d - 2 * WALL_T],
  ];
  for (const [x, z, yaw, len] of walls)
    k.at(x, y0 + 0.22, z, yaw, () => facadeWall(k, kind, len, wh, false));
  if (kind === "office") {
    for (const x of [x0 + 0.04, x1 - 0.04])
      k.box("accent", x, y0 + 0.22 + wh / 2, z1 + 0.04, 0.04, wh, 0.04);
  }
}
