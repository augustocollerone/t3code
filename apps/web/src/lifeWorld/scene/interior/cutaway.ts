import type { BuildingKind } from "../../model";

/** [x0, z0, x1, z1] on the ground, building-local metres. */
export type Rect = readonly [number, number, number, number];

/**
 * How the ground-floor GLB opens in the interior view: the walls are sliced at `clipY`, the
 * `walls` footprints get a cap there, and the model's own Interior_* furniture collapses.
 * Numbers follow the Blender scripts of the Phase 2 models.
 */
export interface CutawaySpec {
  readonly clipY: number;
  readonly room: Rect;
  readonly walls: ReadonlyArray<Rect>;
  readonly legacy?: ReadonlyArray<string>;
}

export const CUTAWAY: Record<BuildingKind, CutawaySpec> = {
  workshop: {
    clipY: 3.2,
    room: [-5.65, -4.75, 5.65, 4.75],
    walls: [
      [-5.9, -5.0, 5.9, -4.75],
      [-6.0, -4.75, -5.65, 4.75],
      [5.65, -4.75, 6.0, 4.75],
    ],
    legacy: ["Neon_Cell"],
  },
  office: {
    clipY: 2.85,
    room: [-4.8, -4.3, 4.8, 4.4],
    walls: [
      [-5.0, -4.5, 5.0, -4.3],
      [-5.0, -4.3, -4.8, 4.5],
      [4.8, -4.3, 5.0, 4.5],
      [-4.8, -4.3, -3.1, -2.7],
    ],
  },
  home: {
    clipY: 2.75,
    room: [-4.3, -3.3, 4.3, 3.3],
    walls: [
      [-4.5, -3.5, 4.5, -3.3],
      [-4.5, -3.3, -4.3, 3.5],
      [4.3, -3.3, 4.5, 3.5],
    ],
  },
};

export function isLegacyInterior(name: string, spec: CutawaySpec): boolean {
  return name.startsWith("Interior_") || (spec.legacy?.includes(name) ?? false);
}

/** Clip plane height while the cutaway opens (`cut` 0..1): sweeps down from `top`. */
export function clipHeight(spec: CutawaySpec, cut: number, top = 14): number {
  if (cut <= 0) return Number.POSITIVE_INFINITY;
  const e = cut * cut * (3 - 2 * cut);
  return top + (spec.clipY - top) * e;
}

/** The interior set rises with the cutaway: 0 until `cut` 0.15, 1 at `cut` 1. */
export function riseLevel(cut: number): number {
  const t = Math.min(Math.max((cut - 0.15) / 0.85, 0), 1);
  return t * t * (3 - 2 * t);
}

/** The model's own furniture collapses while the set rises; gone by `cut` 0.5. */
export function legacyInteriorLevel(cut: number): number {
  const t = Math.min(Math.max(cut / 0.5, 0), 1);
  return 1 - t * t * (3 - 2 * t);
}
