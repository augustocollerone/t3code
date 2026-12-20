/**
 * Furniture and props for the interior sets, built with the Kit (./kit.ts). Station pieces work in
 * the station-local frame of a slot: origin on the slot floor, the character faces +Z, the desk
 * edge is at z = DESK_REACH and the work surface at y = DESK_HEIGHT (contract of ./slots.ts).
 */
import type { Kit, MatKey, ScreenKind } from "./kit";
import { DESK_HEIGHT, DESK_REACH } from "../../layout";

/** Seat top of chairs and stools (characters track sits at this height). */
export const SEAT_HEIGHT = 0.48;
const TOP = 0.05; // desk top thickness

export interface DeskOpts {
  w: number;
  d: number;
  top: MatKey;
  frame: MatKey;
  /** Accent light strip along the front edge. */
  edge?: MatKey;
  /** 'legs' (4 posts), 'panel' (two side panels), 'trestle' (A frames). */
  base?: "legs" | "panel" | "trestle";
  /** Lower shelf (benches). */
  shelf?: boolean;
}

/** Work surface: front edge at DESK_REACH, top at DESK_HEIGHT. */
export function desk(k: Kit, o: DeskOpts): void {
  const zc = DESK_REACH + o.d / 2;
  k.box(o.top, 0, DESK_HEIGHT - TOP / 2, zc, o.w, TOP, o.d);
  if (o.edge)
    k.box(o.edge, 0, DESK_HEIGHT - TOP - 0.012, DESK_REACH + 0.02, o.w - 0.04, 0.02, 0.02);
  const legH = DESK_HEIGHT - TOP;
  const base = o.base ?? "legs";
  if (base === "legs") {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        k.block(o.frame, sx * (o.w / 2 - 0.06), 0, zc + sz * (o.d / 2 - 0.06), 0.05, legH, 0.05);
  } else if (base === "panel") {
    for (const sx of [-1, 1])
      k.block(o.frame, sx * (o.w / 2 - 0.03), 0, zc, 0.04, legH, o.d - 0.04);
    k.block(o.frame, 0, 0.3, zc + o.d / 2 - 0.06, o.w - 0.08, legH - 0.35, 0.02); // modesty panel
  } else {
    for (const sx of [-1, 1]) {
      k.box(o.frame, sx * (o.w / 2 - 0.1), legH / 2, zc, 0.05, legH * 1.05, 0.05, 0, 0.32);
      k.box(o.frame, sx * (o.w / 2 - 0.1), legH / 2, zc, 0.05, legH * 1.05, 0.05, 0, -0.32);
    }
    k.box(o.frame, 0, 0.22, zc, o.w - 0.2, 0.04, 0.04);
  }
  if (o.shelf) k.box(o.top, 0, 0.18, zc, o.w - 0.1, 0.03, o.d - 0.1);
}

/** Office chair centred on the slot: seat top at SEAT_HEIGHT, back behind the character. */
export function chair(k: Kit, seat: MatKey, frame: MatKey, accent?: MatKey): void {
  k.box(seat, 0, SEAT_HEIGHT - 0.04, -0.04, 0.48, 0.08, 0.36);
  k.box(seat, 0, 0.78, -0.25, 0.44, 0.52, 0.06, 0, -0.12);
  if (accent) k.box(accent, 0, 1.02, -0.27, 0.36, 0.025, 0.07, 0, -0.12);
  k.box(frame, 0, 0.56, -0.24, 0.05, 0.16, 0.05);
  k.cyl(frame, 0, 0.08, 0, 0.03, SEAT_HEIGHT - 0.16, 6);
  k.box(frame, 0, 0.06, 0, 0.56, 0.04, 0.05);
  k.box(frame, 0, 0.06, 0, 0.05, 0.04, 0.56);
}

/** Round stool, seat top at SEAT_HEIGHT. */
export function stool(k: Kit, seat: MatKey, frame: MatKey): void {
  k.cyl(seat, 0, SEAT_HEIGHT - 0.06, 0, 0.21, 0.06, 14);
  k.cyl(frame, 0, 0, 0, 0.03, SEAT_HEIGHT - 0.06, 6);
  k.cyl(frame, 0, 0, 0, 0.2, 0.03, 10);
  k.cyl(frame, 0, 0.2, 0, 0.17, 0.02, 10, 0.17);
}

/** Lounge armchair centred on the slot (seat top at SEAT_HEIGHT). */
export function armchair(k: Kit, fabric: MatKey, base: MatKey): void {
  k.block(fabric, 0, 0.1, 0, 0.62, SEAT_HEIGHT - 0.1, 0.6);
  k.box(fabric, 0, 0.75, -0.3, 0.74, 0.62, 0.16, 0, -0.1);
  for (const sx of [-1, 1]) k.block(fabric, sx * 0.36, 0.1, -0.02, 0.12, 0.5, 0.62);
  k.block(base, 0, 0, 0, 0.66, 0.1, 0.56);
}

/** Standing mat (stand slots). */
export function standMat(k: Kit, mat: MatKey, edge?: MatKey): void {
  k.box(mat, 0, 0.008, 0.02, 0.9, 0.016, 0.62);
  if (edge) k.box(edge, 0, 0.018, 0.33, 0.9, 0.006, 0.02);
}

export interface MonitorOpts {
  station: number;
  kinds: readonly ScreenKind[];
  frame: MatKey;
  /** Extra yaw (radians) turning the array towards the camera. */
  turn?: number;
  w?: number;
  h?: number;
  holo?: boolean;
  /** Distance of the screens behind the desk front edge. */
  depth?: number;
  /** Bottom of the screens above the desk top. */
  lift?: number;
}

/**
 * Monitor array on the desk, facing the character (local -Z), each wing angled in. `turn` swings
 * the whole array about its centre so the camera sees the screens of side-facing stations.
 */
export function monitors(k: Kit, o: MonitorOpts): void {
  const n = o.kinds.length;
  const w = o.w ?? 0.56;
  const h = o.h ?? 0.34;
  const z = DESK_REACH + (o.depth ?? 0.45);
  const lift = o.lift ?? 0.14;
  const yc = DESK_HEIGHT + lift + h / 2;
  k.at(0, 0, z, o.turn ?? 0, () => {
    for (let i = 0; i < n; i++) {
      const off = i - (n - 1) / 2;
      const wing = off * 0.42;
      const x = off * (w + 0.03) * Math.cos(wing);
      const zz = -Math.abs(off) * (w * 0.5) * Math.sin(Math.abs(wing));
      k.at(x, 0, zz, wing, () => {
        if (o.holo) {
          // Emitter bar on the desk and a thin top rail; the pane itself stays see-through.
          k.box(o.frame, 0, DESK_HEIGHT + 0.015, 0, w * 0.92, 0.03, 0.06);
          k.box(o.frame, 0, yc + h / 2 + 0.01, 0, w, 0.012, 0.012);
          k.screen(0, yc, 0, w, h, Math.PI, { kind: o.kinds[i]!, station: o.station, holo: true });
        } else {
          k.box(o.frame, 0, yc, 0.025, w + 0.03, h + 0.03, 0.035);
          k.box(o.frame, 0, DESK_HEIGHT + lift / 2, 0.06, 0.04, lift, 0.04);
          k.box(o.frame, 0, DESK_HEIGHT + 0.006, 0.06, 0.2, 0.012, 0.14);
          k.screen(0, yc, 0.005, w, h, Math.PI, { kind: o.kinds[i]!, station: o.station });
        }
      });
    }
  });
}

/** Keyboard + small pad at the desk front, under the hands. */
export function keyboard(k: Kit, mat: MatKey, glow?: MatKey): void {
  k.box(mat, 0, DESK_HEIGHT + 0.012, DESK_REACH + 0.16, 0.44, 0.024, 0.15);
  if (glow) k.box(glow, 0, DESK_HEIGHT + 0.026, DESK_REACH + 0.09, 0.4, 0.004, 0.01);
  k.box(mat, 0.34, DESK_HEIGHT + 0.01, DESK_REACH + 0.16, 0.08, 0.02, 0.12);
}

/** Potted plant standing on y0: a pot and a fan of sharp leaf blades. */
export function plant(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  h: number,
  pot: MatKey = "pot",
  leaf: MatKey = "plant",
): void {
  const pr = 0.1 + h * 0.05;
  const ph = Math.min(0.12 + h * 0.18, 0.4);
  k.cyl(pot, x, y0, z, pr * 0.78, ph, 10, pr);
  const blades = 7;
  const lh = h - ph;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + h;
    const lean = 0.18 + (i % 3) * 0.16;
    const bh = lh * (0.7 + ((i * 5) % 4) * 0.1);
    k.at(x, y0 + ph - 0.02, z, a, () =>
      k.box(leaf, 0, bh / 2, Math.sin(lean) * bh * 0.5, pr * 0.55, bh, 0.02, 0, lean),
    );
  }
}

/** Desk lamp at (x, z) on a surface at y0. `bulb` should be a glow material. */
export function deskLamp(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  frame: MatKey,
  bulb: MatKey,
  yaw = 0,
): void {
  k.at(x, y0, z, yaw, () => {
    k.cyl(frame, 0, 0, 0, 0.08, 0.02, 10);
    k.box(frame, 0, 0.2, 0.04, 0.02, 0.4, 0.02, 0, 0.2);
    k.box(frame, 0, 0.4, 0.12, 0.02, 0.02, 0.2);
    k.cyl(frame, 0, 0.32, 0.22, 0.04, 0.08, 10, 0.08);
    k.cyl(bulb, 0, 0.315, 0.22, 0.06, 0.008, 10);
  });
}

/** Wall display panel (bezel + screen) centred at (x, y, z), facing +Z after `ry`. */
export function wallScreen(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry: number,
  kind: ScreenKind,
  station: number,
  bezel: MatKey,
  glow?: MatKey,
): void {
  k.at(x, y, z, ry, () => {
    k.box(bezel, 0, 0, -0.03, w + 0.08, h + 0.08, 0.05);
    if (glow) k.box(glow, 0, -h / 2 - 0.05, -0.01, w + 0.08, 0.015, 0.03);
    k.screen(0, 0, 0.0, w, h, 0, { kind, station });
  });
}

/** Wooden or plastic crate on y0. */
export function crate(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  s: number,
  mat: MatKey,
  band: MatKey,
  yaw = 0,
): void {
  k.block(mat, x, y0, z, s, s * 0.8, s, yaw);
  k.at(x, y0, z, yaw, () => k.box(band, 0, s * 0.62, 0, s + 0.01, 0.04, s + 0.01));
}

/** Server rack standing on y0 against a wall, front facing local +Z: LED rows and a vent. */
export function serverRack(k: Kit, x: number, y0: number, z: number, h: number, yaw = 0): void {
  k.at(x, y0, z, yaw, () => {
    k.block("dark", 0, 0, 0, 0.62, h, 0.56);
    k.box("steel", 0, h + 0.01, 0, 0.64, 0.02, 0.58);
    const units = Math.floor((h - 0.3) / 0.2);
    for (let i = 0; i < units; i++) {
      const y = 0.22 + i * 0.2;
      k.box("panel", 0, y, 0.285, 0.54, 0.14, 0.01);
      k.box(i % 3 === 1 ? "ledB" : "ledA", -0.2, y, 0.292, 0.08, 0.018, 0.006);
      k.box("line", 0.08, y, 0.292, 0.3, 0.01, 0.004);
    }
  });
}

/** Open shelf with boxes or books, on y0 against a wall, front facing local +Z. */
export function shelf(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  frame: MatKey,
  items: readonly MatKey[],
  yaw = 0,
): void {
  const d = 0.34;
  k.at(x, y0, z, yaw, () => {
    for (const sx of [-1, 1]) k.block(frame, (sx * (w - 0.04)) / 2, 0, 0, 0.04, h, d);
    k.block(frame, 0, 0, -d / 2 + 0.01, w, h, 0.02);
    const levels = Math.max(2, Math.round(h / 0.42));
    for (let i = 0; i <= levels; i++) {
      const y = (i * (h - 0.03)) / levels;
      k.box(frame, 0, y + 0.015, 0, w, 0.03, d);
      if (i === levels) continue;
      let cx = -w / 2 + 0.08;
      let j = i * 3;
      while (cx < w / 2 - 0.12) {
        const bw = 0.05 + ((j * 7) % 5) * 0.025;
        const bh = (h / levels) * (0.5 + ((j * 3) % 4) * 0.1);
        k.block(items[j % items.length]!, cx + bw / 2, y + 0.03, 0.02, bw, bh, d * 0.7);
        cx += bw + 0.02 + ((j * 5) % 3) * 0.05;
        j++;
      }
    }
  });
}

/** Tool wall: a pegboard panel with a few hanging tools, centred at height `y` on a wall. */
export function pegboard(k: Kit, x: number, y: number, z: number, w: number, yaw = 0): void {
  k.at(x, y, z, yaw, () => {
    k.box("panel", 0, 0, 0.01, w, 0.9, 0.02);
    k.box("accentSoft", 0, -0.46, 0.022, w, 0.012, 0.006);
    const tools = Math.floor(w / 0.22);
    for (let i = 0; i < tools; i++) {
      const tx = -w / 2 + 0.14 + i * 0.22;
      const long = i % 3 === 0;
      k.box(
        long ? "metal" : "steel",
        tx,
        long ? -0.05 : 0.08,
        0.035,
        0.035,
        long ? 0.5 : 0.24,
        0.02,
      );
      if (!long) k.box("dark", tx, 0.24, 0.035, 0.09, 0.05, 0.025);
    }
  });
}

/** Floor lamp on y0 with a glowing shade. */
export function floorLamp(k: Kit, x: number, y0: number, z: number, frame: MatKey): void {
  k.cyl(frame, x, y0, z, 0.14, 0.03, 10);
  k.cyl(frame, x, y0, z, 0.02, 1.45, 6);
  k.cyl("glow", x, y0 + 1.38, z, 0.2, 0.24, 12, 0.13);
}
