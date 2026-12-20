import type { BuildingKind } from "../../model";
import type { Rect } from "../interior/cutaway";
import { STOREY_HEIGHT } from "../interior/storey";

/** Outer walls of each GLB facade (facade coordinates) and the height of their top edge. */
export const FACADE: Record<BuildingKind, { readonly rect: Rect; readonly top: number }> = {
  workshop: { rect: [-5.9, -5.0, 5.9, 4.95], top: 5.0 },
  office: { rect: [-5.0, -4.5, 5.0, 4.62], top: 9.2 },
  home: { rect: [-4.5, -3.5, 4.5, 3.55], top: 3.2 },
};

/** Badge anchor above each facade's roof, before stacked floors. */
const BADGE_HEIGHT: Record<BuildingKind, number> = { workshop: 8.2, office: 12, home: 8.6 };

export function stackHeight(kind: BuildingKind, upperFloors: number): number {
  return Math.max(0, upperFloors) * STOREY_HEIGHT[kind];
}

/** Where a building's overview badge sits, for a plan of `floors` floors. */
export function badgeAnchorHeight(kind: BuildingKind, floors: number): number {
  return BADGE_HEIGHT[kind] + stackHeight(kind, floors - 1);
}

/** 1 in the overview, 0 once the facade has opened: the storeys sink while the cutaway opens. */
export function stackLevel(cut: number): number {
  const t = Math.min(Math.max(cut / 0.45, 0), 1);
  return 1 - t * t * (3 - 2 * t);
}
