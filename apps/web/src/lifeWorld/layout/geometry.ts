import type { PlanCell, PlanDesk, PlanRoom, PlanSeat, RoomSize, Vec3 } from "./types";

export const GRID_COLS = 6;
export const GRID_ROWS = 3;
export const CELLS_PER_FLOOR = GRID_COLS * GRID_ROWS;
export const FLOOR_HEIGHT = 3.4;
export const FLOOR_LEVEL = 0.22;
export const INTERIOR = { minX: -4.2, maxX: 4.2, minZ: -2.7, maxZ: 3.3 } as const;
export const CELL_WIDTH = (INTERIOR.maxX - INTERIOR.minX) / GRID_COLS;
export const CELL_DEPTH = (INTERIOR.maxZ - INTERIOR.minZ) / GRID_ROWS;
export const DESK_WIDTH = 1.1;
export const DESK_DEPTH = 0.55;
export const DESK_HEIGHT = 0.78;
export const DESK_REACH = 0.55;
export const MAX_DESK_PETS = 5;
export const MAX_TABLE_PETS = 3;

export const ROOM_SIZES = {
  S: { cols: 2, rows: 2, capacity: 4, tableWidth: 1.22, tableDepth: 1.14 },
  M: { cols: 3, rows: 2, capacity: 8, tableWidth: 2.22, tableDepth: 1.86 },
  L: { cols: 3, rows: 3, capacity: 14, tableWidth: 2.84, tableDepth: 3.7 },
} as const;

export function cellCenter({ floor, col, row }: PlanCell): Vec3 {
  return [
    INTERIOR.minX + (col + 0.5) * CELL_WIDTH,
    FLOOR_LEVEL + floor * FLOOR_HEIGHT,
    INTERIOR.minZ + (row + 0.5) * CELL_DEPTH,
  ];
}

export function deskYaw(cell: PlanCell): number {
  const inward = (GRID_COLS - 1 - 2 * cell.col) / (GRID_COLS - 1);
  return inward * (cell.row === 0 ? 0.16 : 0.38);
}

export function deskSeat(desk: PlanDesk, agentKey: string): PlanSeat {
  const [x, y, z] = desk.center;
  const yaw = deskYaw(desk.cell);
  const distance = DESK_REACH + DESK_DEPTH / 2;
  return {
    agentKey,
    floor: desk.cell.floor,
    position: [x - Math.sin(yaw) * distance, y, z - Math.cos(yaw) * distance],
    yaw,
    pose: "sit",
    roomId: null,
    deskId: desk.id,
    navRow: 0,
    navCol: 0,
  };
}

function evenlySpacedOval(rx: number, rz: number, count: number, phase = 0) {
  const steps = 256;
  const angles = Array.from({ length: steps + 1 }, (_, index) => (index * 2 * Math.PI) / steps);
  const lengths = [0];
  for (let index = 1; index <= steps; index++) {
    const a = angles[index - 1]!;
    const b = angles[index]!;
    lengths.push(
      lengths[index - 1]! +
        Math.hypot(rx * (Math.cos(b) - Math.cos(a)), rz * (Math.sin(b) - Math.sin(a))),
    );
  }

  return Array.from({ length: count }, (_, index) => {
    const distance = (((index + phase + count) % count) * lengths[steps]!) / count;
    const upper = lengths.findIndex((length) => length > distance);
    const lower = upper - 1;
    const fraction = (distance - lengths[lower]!) / (lengths[upper]! - lengths[lower]!);
    const angle = angles[lower]! + fraction * (angles[upper]! - angles[lower]!);
    return [rx * Math.cos(angle), rz * Math.sin(angle)] as const;
  });
}

const ROOM_SEAT_OFFSETS = {
  S: evenlySpacedOval(0.92, 0.88, ROOM_SIZES.S.capacity),
  M: evenlySpacedOval(1.45, 1.27, ROOM_SIZES.M.capacity),
  L: evenlySpacedOval(1.74, 2.2, ROOM_SIZES.L.capacity),
};

export function roomSeats(
  room: PlanRoom,
  previous: ReadonlyMap<string, PlanSeat>,
  previousSize: RoomSize | undefined,
): PlanSeat[] {
  const offsets = ROOM_SEAT_OFFSETS[room.size];
  const slots = new Map<string, number>();
  const occupied = new Set<number>();
  if (room.size === previousSize) {
    for (const key of room.memberKeys) {
      const seat = previous.get(key);
      if (seat?.roomId === room.id && seat.roomSlot !== undefined) {
        slots.set(key, seat.roomSlot);
        occupied.add(seat.roomSlot);
      }
    }
  }

  const initialPlacement = occupied.size === 0;
  const openSlots = Array.from(offsets.keys()).filter((slot) => !occupied.has(slot));
  const [x, y, z] = room.center;
  return room.memberKeys.map((agentKey, index) => {
    let roomSlot = slots.get(agentKey);
    if (roomSlot === undefined) {
      if (initialPlacement) {
        roomSlot = Math.round((index * offsets.length) / room.memberKeys.length);
      } else {
        // Fill the largest gap on the ring while keeping every occupied slot.
        const gap = (slot: number) =>
          Math.min(
            ...Array.from(occupied, (other) =>
              Math.min(Math.abs(slot - other), offsets.length - Math.abs(slot - other)),
            ),
          );
        roomSlot = openSlots.reduce((best, slot) => (gap(slot) > gap(best) ? slot : best));
        openSlots.splice(openSlots.indexOf(roomSlot), 1);
        occupied.add(roomSlot);
      }
    }
    const [dx, dz] = offsets[roomSlot]!;
    return {
      agentKey,
      floor: room.cell.floor,
      position: [x + dx, y, z + dz],
      yaw: Math.atan2(-dx, -dz),
      pose: "sit",
      roomId: room.id,
      deskId: null,
      roomSlot,
      navRow: 0,
      navCol: 0,
    };
  });
}

const DESK_PET_OFFSETS = [
  [-0.38, 0.15],
  [0.38, 0.15],
  [-0.31, 0.4],
  [0.31, 0.4],
  [0, 0.4],
] as const;

export function deskPetAnchors(seat: PlanSeat): Vec3[] {
  if (seat.deskId === null) return [];
  const [x, y, z] = seat.position;
  const sin = Math.sin(seat.yaw);
  const cos = Math.cos(seat.yaw);
  return DESK_PET_OFFSETS.map(([dx, extra]) => {
    const dz = DESK_REACH + extra;
    return [x + dx * cos + dz * sin, y + DESK_HEIGHT, z - dx * sin + dz * cos];
  });
}

function tablePetOffsets(size: RoomSize) {
  const { tableWidth, tableDepth, capacity } = ROOM_SIZES[size];
  const inset = 0.12;
  return evenlySpacedOval(
    tableWidth / 2 - inset,
    tableDepth / 2 - inset,
    capacity * MAX_TABLE_PETS,
    -1,
  );
}

const TABLE_PET_OFFSETS = {
  S: tablePetOffsets("S"),
  M: tablePetOffsets("M"),
  L: tablePetOffsets("L"),
};

export function tablePetAnchors(seat: PlanSeat, room: PlanRoom): Vec3[] {
  if (seat.roomId !== room.id || seat.roomSlot === undefined) return [];
  const [x, y, z] = room.center;
  const offsets = TABLE_PET_OFFSETS[room.size];
  const start = seat.roomSlot * MAX_TABLE_PETS;
  return [1, 0, 2].map((index) => {
    const [dx, dz] = offsets[start + index]!;
    return [x + dx, y + DESK_HEIGHT, z + dz];
  });
}
