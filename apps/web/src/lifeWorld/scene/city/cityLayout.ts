import type { Bounds2D, OrbitPose } from "../camera/cameraMath";
import { framePoints } from "../camera/framing";
import type { SafeArea, Viewport } from "../camera/framing";

export interface CitySlot {
  readonly x: number;
  readonly z: number;
  readonly row: number;
}

export interface CityRoad {
  readonly z: number;
  readonly x0: number;
  readonly x1: number;
}

export interface CityLayout {
  readonly slots: Readonly<Record<string, CitySlot>>;
  /** Campus boundary: every plot plus a margin. */
  readonly bounds: Bounds2D;
  readonly roads: ReadonlyArray<CityRoad>;
  /** Radius around the campus centre that holds every building. */
  readonly radius: number;
  readonly center: readonly [number, number];
}

export const ROW_CAPACITY = 5;
export const SPACING_X = 16;
export const ROW_DEPTH = 30;
/** Every other building of a row of three or more sits back, as in the three-building campus. */
export const STAGGER = 7;
export const ROAD_OFFSET = 9.5;
const MARGIN = 14;

/** Ordered plots: rows of up to five, front row first, centred on x = 0. */
export function cityLayout(ids: ReadonlyArray<string>): CityLayout {
  const slots: Record<string, CitySlot> = {};
  const roads: CityRoad[] = [];
  const rows = Math.max(1, Math.ceil(ids.length / ROW_CAPACITY));
  for (let row = 0; row < rows; row++) {
    const members = ids.slice(row * ROW_CAPACITY, (row + 1) * ROW_CAPACITY);
    const rowZ = -row * ROW_DEPTH;
    members.forEach((id, i) => {
      const stagger = members.length >= 3 && i % 2 === 1 ? -STAGGER : 0;
      slots[id] = { x: (i - (members.length - 1) / 2) * SPACING_X, z: rowZ + stagger, row };
    });
    const half = (Math.max(members.length, 3) - 1) * (SPACING_X / 2) + MARGIN;
    roads.push({ z: rowZ + ROAD_OFFSET, x0: -half, x1: half });
  }
  const xs = Object.values(slots).map((s) => s.x);
  const zs = Object.values(slots).map((s) => s.z);
  const halfWidth = Math.max(16, ...xs.map(Math.abs)) + MARGIN;
  const bounds: Bounds2D = {
    minX: -halfWidth,
    maxX: halfWidth,
    minZ: Math.min(-STAGGER, ...zs) - MARGIN - 1,
    maxZ: ROAD_OFFSET + 7.5,
  };
  const center = [0, (bounds.minZ + bounds.maxZ) / 2] as const;
  const radius = Math.hypot(halfWidth, (bounds.maxZ - bounds.minZ) / 2);
  return { slots, bounds, roads, radius, center };
}

/** Three-quarter default so facades and signs read. Scales out for a larger campus. */
export function overviewPose(layout: CityLayout): OrbitPose {
  const scale = Math.max(1, layout.radius / 36);
  return {
    tx: layout.center[0] + 2,
    ty: 1,
    tz: layout.center[1] + 1,
    yaw: 0.52,
    pitch: 0.76,
    dist: 60 * scale,
  };
}

export function overviewLimits(layout: CityLayout) {
  const scale = Math.max(1, layout.radius / 36);
  return {
    minDist: 18,
    maxDist: 88 * scale,
    minPitch: 0.32,
    maxPitch: 1.38,
    bounds: layout.bounds,
  };
}

/** Overview safe areas: plots clear the HUD bars; badge anchors also leave room for the badge. */
export const OVERVIEW_SAFE: SafeArea = { top: 110, bottom: 100, left: 40, right: 40 };
export const BADGE_SAFE: SafeArea = { top: 250, bottom: 100, left: 200, right: 200 };
const PLOT_HALF = [7.5, 6.5] as const;

/**
 * The default overview: the three-quarter angle of {@link overviewPose}, as close as the pane
 * allows with every plot and every badge (anchored at `anchors[id]` metres up) in view.
 */
export function overviewFrame(
  layout: CityLayout,
  anchors: Readonly<Record<string, number>>,
  view: Viewport,
  out: OrbitPose,
): OrbitPose {
  const base = overviewPose(layout);
  const slots = Object.entries(layout.slots);
  if (slots.length === 0) return Object.assign(out, base);
  const [hx, hz] = PLOT_HALF;
  const ground = slots.flatMap(([, s]) =>
    [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: s.x + sx * hx, y: 0, z: s.z + sz * hz }))),
  );
  const tops = slots.map(([id, s]) => ({ x: s.x, y: anchors[id] ?? 0, z: s.z }));
  return framePoints(
    [
      { points: ground, safe: OVERVIEW_SAFE },
      { points: tops, safe: BADGE_SAFE },
    ],
    base.yaw,
    base.pitch,
    view,
    out,
  );
}
