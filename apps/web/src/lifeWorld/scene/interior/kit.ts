/**
 * Set-building kit: boxes, cylinders and screen quads in nested local frames, merged into one
 * geometry per material key, so a floor costs about one draw call per material. Pure geometry.
 * `at(x, y, z, yaw, fn)` runs `fn` in a frame rotated by `yaw` about +Y (local +Z faces the seat).
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Lit materials (MeshStandard) and unlit glow materials (MeshBasic). See ./materials.ts. */
export type MatKey =
  | "floor"
  | "rug"
  | "wall"
  | "panel"
  | "dark"
  | "metal"
  | "steel"
  | "wood"
  | "woodDark"
  | "fabric"
  | "fabricAlt"
  | "plant"
  | "pot"
  | "white"
  | "accent"
  | "accentSoft"
  | "line"
  | "glow"
  | "ledA"
  | "ledB";

/** Screen content cell in the atlas (./screens.ts). */
export type ScreenKind = "code" | "bars" | "graph" | "log" | "map" | "radial" | "cad" | "feed";
export const SCREEN_KINDS: readonly ScreenKind[] = [
  "code",
  "bars",
  "graph",
  "log",
  "map",
  "radial",
  "cad",
  "feed",
];
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 2;

export interface ScreenOpts {
  kind: ScreenKind;
  /** Station (slot index) that owns the screen; -1 = always lit (wall displays, props). */
  station: number;
  /** Holographic: drawn additive and two-sided by the 'holo' material. */
  holo?: boolean;
  /** Tilt back about the local X axis, radians. */
  tilt?: number;
}

export interface MergedSet {
  /** One merged geometry per material key. */
  solids: Map<MatKey, BufferGeometry>;
  /** Opaque screens (MeshBasic + atlas + vertex colours). */
  screens: BufferGeometry | null;
  /** Holographic screens (additive). */
  holos: BufferGeometry | null;
  /** Per-vertex station index of `screens` / `holos` (for occupancy dimming). */
  screenStations: Int8Array;
  holoStations: Int8Array;
  triangles: number;
}

const tmpPos = new Vector3();
const tmpQuat = new Quaternion();
const tmpScale = new Vector3(1, 1, 1);
const tmpEuler = new Euler();

export class Kit {
  private solids = new Map<MatKey, BufferGeometry[]>();
  private screens: { geo: BufferGeometry; station: number }[] = [];
  private holos: { geo: BufferGeometry; station: number }[] = [];
  private frame = new Matrix4();
  private local = new Matrix4();

  /** Runs `fn` in a child frame at (x, y, z), rotated by `yaw` about +Y. */
  at(x: number, y: number, z: number, yaw: number, fn: () => void): void {
    const saved = this.frame.clone();
    this.local.makeRotationY(yaw).setPosition(x, y, z);
    this.frame.multiply(this.local);
    fn();
    this.frame.copy(saved);
  }

  private place(
    geo: BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
  ): BufferGeometry {
    tmpEuler.set(rx, ry, rz, "YXZ");
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(x, y, z);
    this.local.compose(tmpPos, tmpQuat, tmpScale);
    geo.applyMatrix4(this.local.premultiply(this.frame));
    return geo;
  }

  private add(mat: MatKey, geo: BufferGeometry): void {
    let list = this.solids.get(mat);
    if (!list) this.solids.set(mat, (list = []));
    list.push(geo);
  }

  /** Box centred at (x, y, z) with size (sx, sy, sz). `ry` / `rx` rotate it in place. */
  box(
    mat: MatKey,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ): void {
    this.add(mat, this.place(new BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz));
  }

  /** Box from its bottom face: (x, z) centre, y0 bottom, height h. */
  block(
    mat: MatKey,
    x: number,
    y0: number,
    z: number,
    sx: number,
    h: number,
    sz: number,
    ry = 0,
  ): void {
    this.box(mat, x, y0 + h / 2, z, sx, h, sz, ry);
  }

  /** Vertical cylinder standing on y0. `axis` 'x' / 'z' lays it down (centre at y0 then). */
  cyl(
    mat: MatKey,
    x: number,
    y0: number,
    z: number,
    r: number,
    h: number,
    seg = 12,
    rTop = r,
    axis: "y" | "x" | "z" = "y",
  ): void {
    const g = new CylinderGeometry(rTop, r, h, seg);
    if (axis === "y") this.add(mat, this.place(g, x, y0 + h / 2, z, 0, 0, 0));
    else if (axis === "x") this.add(mat, this.place(g, x, y0, z, 0, 0, Math.PI / 2));
    else this.add(mat, this.place(g, x, y0, z, Math.PI / 2, 0, 0));
  }

  /**
   * Screen quad centred at (x, y, z), facing local +Z after `ry` (and tilted back by `tilt`),
   * showing an atlas cell.
   */
  screen(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry: number,
    opts: ScreenOpts,
  ): void {
    const g = new PlaneGeometry(w, h);
    const cell = SCREEN_KINDS.indexOf(opts.kind);
    const cu = (cell % ATLAS_COLS) / ATLAS_COLS;
    const cv = 1 - (Math.floor(cell / ATLAS_COLS) + 1) / ATLAS_ROWS;
    // Crop the cell to the quad's aspect so content is not stretched (cells are square).
    const aspect = w / h;
    const uw = aspect >= 1 ? 1 : aspect;
    const vh = aspect >= 1 ? 1 / aspect : 1;
    const uv = g.getAttribute("uv") as BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = (uv.getX(i) - 0.5) * uw + 0.5;
      const v = (uv.getY(i) - 0.5) * vh + 0.5;
      uv.setXY(i, cu + (u * 0.96 + 0.02) / ATLAS_COLS, cv + (v * 0.96 + 0.02) / ATLAS_ROWS);
    }
    this.place(g, x, y, z, -(opts.tilt ?? 0), ry, 0);
    (opts.holo ? this.holos : this.screens).push({ geo: g, station: opts.station });
  }

  /** Merges everything. The kit can be dropped afterwards. */
  build(): MergedSet {
    const solids = new Map<MatKey, BufferGeometry>();
    let triangles = 0;
    for (const [mat, list] of this.solids) {
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`interior kit: cannot merge ${mat}`);
      for (const g of list) g.dispose();
      triangles += triCount(merged);
      solids.set(mat, merged);
    }
    const s = mergeScreens(this.screens);
    const h = mergeScreens(this.holos);
    triangles += (s.geo ? triCount(s.geo) : 0) + (h.geo ? triCount(h.geo) : 0);
    return {
      solids,
      screens: s.geo,
      holos: h.geo,
      screenStations: s.stations,
      holoStations: h.stations,
      triangles,
    };
  }
}

function triCount(g: BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute("position").count) / 3;
}

function mergeScreens(list: { geo: BufferGeometry; station: number }[]): {
  geo: BufferGeometry | null;
  stations: Int8Array;
} {
  if (list.length === 0) return { geo: null, stations: new Int8Array(0) };
  let total = 0;
  for (const s of list) total += s.geo.getAttribute("position").count;
  const stations = new Int8Array(total);
  let o = 0;
  for (const s of list) {
    const n = s.geo.getAttribute("position").count;
    stations.fill(s.station, o, o + n);
    s.geo.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    o += n;
  }
  const geo = mergeGeometries(
    list.map((s) => s.geo),
    false,
  );
  for (const s of list) s.geo.dispose();
  return { geo, stations };
}

/**
 * Writes screen brightness per vertex: stations in `occupied` (and station -1) at 1, empty
 * stations at `emptyLevel`. Returns true if any value changed.
 */
export function applyOccupancy(
  geo: BufferGeometry,
  stations: Int8Array,
  occupied: ReadonlySet<number>,
  emptyLevel: number,
): boolean {
  const col = geo.getAttribute("color") as BufferAttribute;
  const arr = col.array as Float32Array;
  let changed = false;
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i]!;
    const v = Math.fround(s < 0 || occupied.has(s) ? 1 : emptyLevel);
    if (arr[i * 3] !== v) {
      arr[i * 3] = v;
      arr[i * 3 + 1] = v;
      arr[i * 3 + 2] = v;
      changed = true;
    }
  }
  if (changed) col.needsUpdate = true;
  return changed;
}
