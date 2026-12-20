import { Plane, Vector3 } from "three";
import { damp } from "../camera/cameraMath";
import { clipHeight } from "./cutaway";
import type { CutawaySpec } from "./cutaway";

/** Plane constant when nothing is clipped (finite: shaders dislike Infinity). */
export const NO_CLIP = 1e5;
const SIDE_WIPE = 0.6;

/**
 * Clipping planes of one building, world space. `top` slices the facade down while the cutaway
 * opens; `left` / `right` wipe a side wall away when the camera orbits outside it.
 */
export interface BuildingClip {
  readonly spec: CutawaySpec;
  readonly bx: number;
  readonly top: Plane;
  readonly left: Plane;
  readonly right: Plane;
  readonly sides: Plane[];
  l: number;
  r: number;
}

export function createClip(spec: CutawaySpec, bx: number): BuildingClip {
  const left = new Plane(new Vector3(1, 0, 0), NO_CLIP);
  const right = new Plane(new Vector3(-1, 0, 0), NO_CLIP);
  return {
    spec,
    bx,
    top: new Plane(new Vector3(0, -1, 0), NO_CLIP),
    left,
    right,
    sides: [left, right],
    l: 0,
    r: 0,
  };
}

export function sidesToCut(spec: CutawaySpec, camLocalX: number, cut: number) {
  const open = cut > 0.5;
  return {
    left: open && camLocalX < spec.room[0] - 0.05,
    right: open && camLocalX > spec.room[2] + 0.05,
  };
}

/** Updates the planes. Returns true when one moved (the manual shadow map needs a refresh). */
export function updateClip(c: BuildingClip, cut: number, camX: number, dt: number): boolean {
  const h = clipHeight(c.spec, cut);
  const top = Number.isFinite(h) ? h : NO_CLIP;
  const want = sidesToCut(c.spec, camX - c.bx, cut);
  const snap = (v: number, g: number) => (Math.abs(v - g) < 0.01 ? g : v);
  c.l = snap(damp(c.l, want.left ? 1 : 0, 14, dt), want.left ? 1 : 0);
  c.r = snap(damp(c.r, want.right ? 1 : 0, 14, dt), want.right ? 1 : 0);
  const left = c.l > 0 ? -(c.bx + c.spec.room[0] - (1 - c.l) * SIDE_WIPE) : NO_CLIP;
  const right = c.r > 0 ? c.bx + c.spec.room[2] + (1 - c.r) * SIDE_WIPE : NO_CLIP;
  const moved = top !== c.top.constant || left !== c.left.constant || right !== c.right.constant;
  c.top.constant = top;
  c.left.constant = left;
  c.right.constant = right;
  return moved;
}
