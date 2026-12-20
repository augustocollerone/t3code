import type { BuildingKind } from "../model";

export interface KindDef {
  readonly code: string;
  /** Neon accent. Edges, badges, selection. */
  readonly accent: string;
  readonly model: string;
  /** Plot pad [x, z] in metres. */
  readonly pad: readonly [number, number];
  /** Interior camera relative to the building origin, before the active floor's elevation. */
  readonly focus: { readonly yaw: number; readonly pitch: number; readonly dist: number };
  /** Moves the plan's interior inside the facade so desks clear the model's walls and core. */
  readonly interiorOffset: readonly [number, number];
}

export const KINDS: Record<BuildingKind, KindDef> = {
  workshop: {
    code: "WRK",
    accent: "#22d3ee",
    model: "/life-world/models/workshop.glb",
    pad: [15, 13],
    focus: { yaw: 0.26, pitch: 0.62, dist: 11.4 },
    interiorOffset: [0, 0],
  },
  office: {
    code: "OFC",
    accent: "#a78bfa",
    model: "/life-world/models/office.glb",
    pad: [14, 12],
    focus: { yaw: -0.24, pitch: 0.62, dist: 11 },
    interiorOffset: [0.3, 0.75],
  },
  home: {
    code: "HME",
    accent: "#f59e0b",
    model: "/life-world/models/home.glb",
    pad: [14, 13],
    focus: { yaw: 0.26, pitch: 0.62, dist: 10.8 },
    interiorOffset: [0, 0],
  },
};
