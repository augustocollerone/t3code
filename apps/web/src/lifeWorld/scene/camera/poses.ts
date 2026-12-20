import { FLOOR_HEIGHT, FLOOR_LEVEL } from "../../layout";
import type { KindDef } from "../buildingKinds";
import type { CitySlot } from "../city/cityLayout";
import type { OrbitPose } from "./cameraMath";

/** Range the user can orbit and zoom around an interior pose. */
export const INTERIOR_LIMITS = {
  yaw: 0.75,
  pitchMin: -0.3,
  pitchMax: 0.35,
  distMin: 0.6,
  distMax: 1.45,
};

/** A point the interior camera should lean towards, in building-local plan metres. */
export interface FramePoint {
  readonly x: number;
  readonly z: number;
  /** 0 frames the whole floor, 1 centres the point. */
  readonly weight: number;
  /** Distance multiplier. */
  readonly zoom: number;
}

export const CURSOR_FRAME = { weight: 0.22, zoom: 1 };
export const FOCUS_FRAME = { weight: 0.6, zoom: 0.68 };

/** Writes the interior pose of one floor of a building into `out`. */
export function interiorPose(
  slot: CitySlot,
  kind: KindDef,
  floor: number,
  frame: FramePoint | null,
  out: OrbitPose,
): OrbitPose {
  const [ox, oz] = kind.interiorOffset;
  const w = frame?.weight ?? 0;
  out.tx = slot.x + ox + (frame ? frame.x * w : 0);
  out.ty = FLOOR_LEVEL + floor * FLOOR_HEIGHT + 0.8;
  out.tz = slot.z + oz + (frame ? frame.z * w : 0);
  out.yaw = kind.focus.yaw;
  out.pitch = kind.focus.pitch;
  out.dist = kind.focus.dist * (frame?.zoom ?? 1);
  return out;
}
