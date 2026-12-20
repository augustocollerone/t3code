import type { BuildingKind } from "../../model";

/**
 * Interior lighting per building kind while it is open: a key from the camera side, a rim from
 * behind the back wall, a fill over the room, and how much overview light stays on.
 */
export interface InteriorLighting {
  readonly key: string;
  readonly keyIntensity: number;
  readonly rimIntensity: number;
  readonly fill: string;
  readonly fillIntensity: number;
  readonly ambient: number;
}

export const INTERIOR_LIGHTING: Record<BuildingKind, InteriorLighting> = {
  workshop: {
    key: "#eef6ff",
    keyIntensity: 230,
    rimIntensity: 150,
    fill: "#e2ecf5",
    fillIntensity: 14,
    ambient: 0.4,
  },
  office: {
    key: "#f0ecff",
    keyIntensity: 220,
    rimIntensity: 170,
    fill: "#dcd6f5",
    fillIntensity: 12,
    ambient: 0.45,
  },
  home: {
    key: "#ffe9d0",
    keyIntensity: 190,
    rimIntensity: 130,
    fill: "#ffc98a",
    fillIntensity: 18,
    ambient: 0.4,
  },
};
