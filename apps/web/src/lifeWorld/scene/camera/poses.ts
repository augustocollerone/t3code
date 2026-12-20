import { FLOOR_HEIGHT, FLOOR_LEVEL, INTERIOR } from "../../layout";
import type { BuildingKind } from "../../model";
import type { CitySlot } from "../city/cityLayout";
import { clamp } from "./cameraMath";
import type { OrbitPose } from "./cameraMath";
import { frameBox } from "./framing";
import type { Box3Like, SafeArea, Viewport } from "./framing";

/** Pixels of the pane the interior HUD covers: top bar and header, hint bar, floor rail. */
export const INTERIOR_SAFE: SafeArea = { top: 170, bottom: 100, left: 36, right: 150 };

/** A seated robot's head plus its tag clearance above the floor. */
export const HEAD_HEIGHT = 1.6;
/** Top of a meeting room sign over the back of its room (../interior/RoomSign.tsx). */
export const ROOM_SIGN_TOP = 3.05;

/** Three-quarter view from the front, high enough that back rows clear the front rows. */
export const INTERIOR_VIEW: Record<BuildingKind, { readonly yaw: number; readonly pitch: number }> =
  {
    workshop: { yaw: 0.09, pitch: 0.91 },
    office: { yaw: -0.09, pitch: 0.91 },
    home: { yaw: 0.09, pitch: 0.91 },
  };

/** Range the user can orbit (offsets from the view) and zoom (distance factor). */
export const INTERIOR_LIMITS = {
  yaw: 0.6,
  pitchMin: -0.34,
  pitchMax: 0.3,
  pitchAbsMin: 0.6,
  pitchAbsMax: 1.32,
  distMin: 0.55,
  distMax: 1.5,
};

/** Focus framing: a target and its neighbours, a little lower to read faces. */
export const FOCUS_SPAN = { halfW: 2.8, halfD: 2.0, pitchDrop: 0.1 };

/** What the interior camera frames, in building-local plan metres. */
export interface FrameTarget {
  readonly x: number;
  readonly z: number;
  readonly halfW: number;
  readonly halfD: number;
}

const FLOOR_PAD = 0.15;

/** World box of one floor (or of a target on it, kept inside the floor). */
export function interiorBox(
  slot: CitySlot,
  offset: readonly [number, number],
  floor: number,
  target: FrameTarget | null,
): Box3Like {
  const bx = slot.x + offset[0];
  const bz = slot.z + offset[1];
  const y = FLOOR_LEVEL + floor * FLOOR_HEIGHT;
  const x0 = INTERIOR.minX - FLOOR_PAD;
  const x1 = INTERIOR.maxX + FLOOR_PAD;
  const z0 = INTERIOR.minZ - FLOOR_PAD;
  const z1 = INTERIOR.maxZ + FLOOR_PAD;
  if (!target) {
    return {
      minX: bx + x0,
      maxX: bx + x1,
      minY: y,
      maxY: y + HEAD_HEIGHT,
      minZ: bz + z0,
      maxZ: bz + z1,
    };
  }
  const hw = Math.min(target.halfW, (x1 - x0) / 2);
  const hd = Math.min(target.halfD, (z1 - z0) / 2);
  const cx = clamp(target.x, x0 + hw, x1 - hw);
  const cz = clamp(target.z, z0 + hd, z1 - hd);
  return {
    minX: bx + cx - hw,
    maxX: bx + cx + hw,
    minY: y,
    maxY: y + HEAD_HEIGHT,
    minZ: bz + cz - hd,
    maxZ: bz + cz + hd,
  };
}

/**
 * Writes the interior pose of one floor into `out`: the whole floor fits the safe area at the
 * pane's aspect (with the tops of its room `signs`), or the focused target with its neighbours. `yawOff` / `pitchOff` are the user's
 * orbit, so the floor stays framed while orbiting.
 */
export function interiorPose(
  slot: CitySlot,
  kind: BuildingKind,
  offset: readonly [number, number],
  floor: number,
  target: FrameTarget | null,
  yawOff: number,
  pitchOff: number,
  view: Viewport,
  out: OrbitPose,
  signs: ReadonlyArray<{ readonly x: number; readonly z: number }> = [],
  safe: SafeArea = INTERIOR_SAFE,
): OrbitPose {
  const base = INTERIOR_VIEW[kind];
  const pitch = clamp(
    base.pitch + pitchOff - (target ? FOCUS_SPAN.pitchDrop : 0),
    INTERIOR_LIMITS.pitchAbsMin,
    INTERIOR_LIMITS.pitchAbsMax,
  );
  const y = FLOOR_LEVEL + floor * FLOOR_HEIGHT + ROOM_SIGN_TOP;
  const tops = signs.map(({ x, z }) => ({
    x: slot.x + offset[0] + x,
    y,
    z: slot.z + offset[1] + z,
  }));
  return frameBox(
    interiorBox(slot, offset, floor, target),
    base.yaw + yawOff,
    pitch,
    view,
    safe,
    out,
    target ? [] : tops,
  );
}
