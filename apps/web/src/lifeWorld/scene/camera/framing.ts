import type { OrbitPose, Vec3Like } from "./cameraMath";

/** Pixels the HUD covers on each side of the pane. */
export interface SafeArea {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
  /** Vertical field of view in degrees. */
  readonly fov: number;
}

/** An axis-aligned box in world metres. */
export interface Box3Like {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The safe area never shrinks below this share of the pane, so a tiny pane still frames. */
const MIN_SAFE_SHARE = 0.45;

/** Safe area in normalised device coordinates: [xLo, xHi, yLo, yHi]. */
export function safeNdc(view: Viewport, safe: SafeArea): [number, number, number, number] {
  const fit = (lo: number, hi: number, size: number) => {
    const room = size - lo - hi;
    const min = size * MIN_SAFE_SHARE;
    const k = room >= min || lo + hi <= 0 ? 1 : (size - min) / (lo + hi);
    return [-1 + (2 * lo * k) / size, 1 - (2 * hi * k) / size] as const;
  };
  const [xLo, xHi] = fit(safe.left, safe.right, view.width);
  const [yLo, yHi] = fit(safe.bottom, safe.top, view.height);
  return [xLo, xHi, yLo, yHi];
}

function boxCorners(b: Box3Like): Vec3Like[] {
  const out: Vec3Like[] = [];
  for (const x of [b.minX, b.maxX])
    for (const y of [b.minY, b.maxY]) for (const z of [b.minZ, b.maxZ]) out.push({ x, y, z });
  return out;
}

/** Points that must stay inside one safe area. */
export interface FrameGroup {
  readonly points: ReadonlyArray<Vec3Like>;
  readonly safe: SafeArea;
}

/**
 * The orbit pose at `yaw` / `pitch` that fits every point of every group inside its own safe area
 * with the smallest distance, centred on the first group. The target shifts in the view plane, so
 * an off-centre safe area (HUD bars of different heights, a rail on one side) still centres the
 * points in what stays visible.
 */
export function framePoints(
  groups: ReadonlyArray<FrameGroup>,
  yaw: number,
  pitch: number,
  view: Viewport,
  out: OrbitPose,
): OrbitPose {
  const tanV = Math.tan((view.fov * Math.PI) / 360);
  const tanH = tanV * (view.width / Math.max(view.height, 1));
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const f = { x: -cp * Math.sin(yaw), y: -sp, z: -cp * Math.cos(yaw) };
  const r = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  const first = groups[0]?.points ?? [];
  const mid = (pick: (p: Vec3Like) => number) =>
    first.length === 0 ? 0 : (Math.min(...first.map(pick)) + Math.max(...first.map(pick))) / 2;
  const cx = mid((p) => p.x);
  const cy = mid((p) => p.y);
  const cz = mid((p) => p.z);
  const pts = groups.flatMap(({ points, safe }) => {
    const [xLo, xHi, yLo, yHi] = safeNdc(view, safe);
    return points.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dz = p.z - cz;
      return {
        h: dx * r.x + dy * r.y + dz * r.z,
        v: dx * u.x + dy * u.y + dz * u.z,
        d: dx * f.x + dy * f.y + dz * f.z,
        xLo,
        xHi,
        yLo,
        yHi,
      };
    });
  });
  const interval = (dist: number, axis: "h" | "v") => {
    let min = Number.NEGATIVE_INFINITY;
    let max = Number.POSITIVE_INFINITY;
    for (const p of pts) {
      const k = (p.d + dist) * (axis === "h" ? tanH : tanV);
      if (k <= 0) return null;
      const lo = axis === "h" ? p.xLo : p.yLo;
      const hi = axis === "h" ? p.xHi : p.yHi;
      min = Math.max(min, p[axis] - hi * k);
      max = Math.min(max, p[axis] - lo * k);
    }
    return min <= max ? ([min, max] as const) : null;
  };
  const fits = (dist: number) => interval(dist, "h") !== null && interval(dist, "v") !== null;
  let lo = 0.5;
  let hi = 4;
  while (!fits(hi) && hi < 1e4) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (fits(m)) hi = m;
    else lo = m;
  }
  const [aMin, aMax] = interval(hi, "h") ?? [0, 0];
  const [bMin, bMax] = interval(hi, "v") ?? [0, 0];
  const a = (aMin + aMax) / 2;
  const b = (bMin + bMax) / 2;
  out.tx = cx + a * r.x + b * u.x;
  out.ty = cy + a * r.y + b * u.y;
  out.tz = cz + a * r.z + b * u.z;
  out.yaw = yaw;
  out.pitch = pitch;
  out.dist = hi;
  return out;
}

/** {@link framePoints} for the corners of `box` (and `extra` points) in one safe area. */
export function frameBox(
  box: Box3Like,
  yaw: number,
  pitch: number,
  view: Viewport,
  safe: SafeArea,
  out: OrbitPose,
  extra: ReadonlyArray<Vec3Like> = [],
): OrbitPose {
  const groups: FrameGroup[] = [{ points: boxCorners(box), safe }];
  if (extra.length > 0) groups.push({ points: extra, safe });
  return framePoints(groups, yaw, pitch, view, out);
}
