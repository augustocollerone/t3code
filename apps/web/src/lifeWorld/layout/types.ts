/**
 * Output of the layout engine. Coordinates are building-local metres: origin at the centre of the
 * footprint on the ground, +Y up, the front of the building faces +Z. `yaw` rotates about +Y and
 * 0 faces +Z.
 */

export type RoomSize = "S" | "M" | "L";

export type SeatPose = "sit" | "stand";

export type Vec3 = readonly [x: number, y: number, z: number];

/** A grid cell on one floor. `row` 0 is the back wall; `col` 0 is the left side seen from the front. */
export interface PlanCell {
  readonly floor: number;
  readonly col: number;
  readonly row: number;
}

/** Where one agent sits. Sticky by `agentKey`. */
export interface PlanSeat {
  readonly agentKey: string;
  readonly floor: number;
  /** Feet position (or seat centre), including the floor's elevation. */
  readonly position: Vec3;
  readonly yaw: number;
  readonly pose: SeatPose;
  /** Set when the seat is at a meeting room table. */
  readonly roomId: string | null;
  /** The desk the seat belongs to, when it is not in a room. */
  readonly deskId: string | null;
  /** Stable slot on the room’s seating oval, when this is a room seat. */
  readonly roomSlot?: number;
  /** D-pad rows are depth bands from back to front. Columns order seats left to right in each band. */
  readonly navRow: number;
  readonly navCol: number;
}

export interface PlanDesk {
  /** Stable id, e.g. "f0:c2:r1". */
  readonly id: string;
  readonly cell: PlanCell;
  /** Centre of the cell at floor level. */
  readonly center: Vec3;
  /** Null when the desk is free. Free desks are still drawn. */
  readonly agentKey: string | null;
}

export interface PlanRoom {
  /** Stable id. Sticky by group id; a split group gets one id per part. */
  readonly id: string;
  readonly groupId: string;
  readonly name: string;
  readonly icon: string | null;
  readonly size: RoomSize;
  /** Top-left cell and the span in cells. */
  readonly cell: PlanCell;
  readonly cols: number;
  readonly rows: number;
  /** Centre of the room at floor level, and its footprint in metres. */
  readonly center: Vec3;
  readonly width: number;
  readonly depth: number;
  /** Table footprint in metres, centred on `center`. Pets sit on its edge. */
  readonly tableWidth: number;
  readonly tableDepth: number;
  readonly memberKeys: ReadonlyArray<string>;
  /** The next room in the cycle for a split group, or null for a single room. */
  readonly linkedRoomId: string | null;
}

export interface PlanFloor {
  readonly index: number;
  /** Height of the finished floor above the ground. */
  readonly elevation: number;
  readonly desks: ReadonlyArray<PlanDesk>;
  readonly rooms: ReadonlyArray<PlanRoom>;
  readonly agentCount: number;
}

export interface BuildingPlan {
  readonly buildingId: string;
  readonly floors: ReadonlyArray<PlanFloor>;
  /** Every seated agent, keyed by agent key. */
  readonly seats: Readonly<Record<string, PlanSeat>>;
}

export interface BuildingInput {
  readonly buildingId: string;
  /** In display order. */
  readonly agents: ReadonlyArray<{ readonly key: string; readonly groupId: string | null }>;
  readonly groups: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly icon: string | null;
    readonly memberKeys: ReadonlyArray<string>;
  }>;
}
