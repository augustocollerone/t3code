import {
  CELL_DEPTH,
  CELL_WIDTH,
  FLOOR_HEIGHT,
  FLOOR_LEVEL,
  GRID_COLS,
  GRID_ROWS,
  INTERIOR,
  ROOM_SIZES,
  cellCenter,
  deskSeat,
  roomSeats,
} from "./geometry";
import type {
  BuildingInput,
  BuildingPlan,
  PlanCell,
  PlanDesk,
  PlanFloor,
  PlanRoom,
  PlanSeat,
  RoomSize,
} from "./types";

type RoomRequest = Pick<
  PlanRoom,
  "id" | "groupId" | "name" | "icon" | "memberKeys" | "linkedRoomId" | "size"
>;

function groupBy<Key, Value>(values: Iterable<Value>, keyOf: (value: Value) => Key) {
  const groups = new Map<Key, Value[]>();
  for (const value of values) {
    const key = keyOf(value);
    const group = groups.get(key);
    if (group) group.push(value);
    else groups.set(key, [value]);
  }
  return groups;
}

function roomRequests(input: BuildingInput, previousRooms: ReadonlyMap<string, PlanRoom>) {
  const agentKeys = new Set(input.agents.map(({ key }) => key));
  const grouped = new Set<string>();
  const requests: RoomRequest[] = [];
  const previousGroups = groupBy(previousRooms.values(), ({ groupId }) => groupId);

  for (const group of input.groups) {
    const members = new Set(
      group.memberKeys.filter((key) => agentKeys.has(key) && !grouped.has(key)),
    );
    if (members.size < 2) continue;
    const count = Math.ceil(members.size / ROOM_SIZES.L.capacity);
    const parts = (previousGroups.get(group.id) ?? [])
      .map(({ id, memberKeys }) => ({ id, members: memberKeys.filter((key) => members.has(key)) }))
      .sort((a, b) => b.members.length - a.members.length)
      .slice(0, count);
    const ids = new Set(parts.map(({ id }) => id));
    for (let index = 0; parts.length < count; index++) {
      const id = JSON.stringify([group.id, index]);
      if (!ids.has(id)) parts.push({ id, members: [] });
    }
    parts.sort((a, b) => (a.id < b.id ? -1 : 1));
    const staying = new Set(parts.flatMap((part) => part.members));
    const incoming = Array.from(members).filter((key) => !staying.has(key));
    let cursor = 0;

    for (const part of parts) {
      while (part.members.length < 2) {
        const key =
          cursor < incoming.length
            ? incoming[cursor++]!
            : parts.find((other) => other.members.length > 2)!.members.pop()!;
        part.members.push(key);
      }
    }
    for (const part of parts) {
      const end = Math.min(incoming.length, cursor + ROOM_SIZES.L.capacity - part.members.length);
      part.members.push(...incoming.slice(cursor, end));
      cursor = end;
    }
    for (const [index, part] of parts.entries()) {
      const size =
        part.members.length <= ROOM_SIZES.S.capacity
          ? "S"
          : part.members.length <= ROOM_SIZES.M.capacity
            ? "M"
            : "L";
      requests.push({
        id: part.id,
        groupId: group.id,
        name: group.name,
        icon: group.icon,
        size,
        memberKeys: part.members,
        linkedRoomId: count > 1 ? parts[(index + 1) % count]!.id : null,
      });
    }
    for (const key of members) grouped.add(key);
  }

  requests.sort((a, b) => ROOM_SIZES[b.size].capacity - ROOM_SIZES[a.size].capacity);
  return { requests, grouped };
}

interface Footprint {
  readonly row: number;
  readonly col: number;
  readonly mask: number;
}

function cellBit(row: number, col: number): number {
  return 1 << (row * GRID_COLS + col);
}

function footprints(size: RoomSize) {
  const { rows, cols } = ROOM_SIZES[size];
  const result: Footprint[] = [];
  for (let row = 0; row <= GRID_ROWS - rows; row++) {
    for (let col = 0; col <= GRID_COLS - cols; col++) {
      let mask = 0;
      for (let r = row; r < row + rows; r++) {
        for (let c = col; c < col + cols; c++) mask |= cellBit(r, c);
      }
      result.push({ row, col, mask });
    }
  }
  return result;
}

const FOOTPRINTS = { S: footprints("S"), M: footprints("M"), L: footprints("L") };

function touches(footprint: Footprint, size: RoomSize, room: PlanRoom): boolean {
  const { row, col } = footprint;
  const { rows, cols } = ROOM_SIZES[size];
  const across = col < room.cell.col + room.cols && col + cols > room.cell.col;
  const along = row < room.cell.row + room.rows && row + rows > room.cell.row;
  return (
    (across && (row === room.cell.row + room.rows || row + rows === room.cell.row)) ||
    (along && (col === room.cell.col + room.cols || col + cols === room.cell.col))
  );
}

function placeRooms(
  requests: ReadonlyArray<RoomRequest>,
  previous: ReadonlyMap<string, PlanRoom>,
  occupancy: number[],
): PlanRoom[] {
  const placed = new Map<string, PlanRoom>();
  const placedByGroup = new Map<string, PlanRoom[]>();
  const protectedRooms = new Map<string, Footprint>();

  function fits(floor: number, footprint: Footprint): boolean {
    return ((occupancy[floor] ?? 0) & footprint.mask) === 0;
  }

  function reserve(floor: number, footprint: Footprint): void {
    occupancy[floor] = (occupancy[floor] ?? 0) | footprint.mask;
  }

  function place(request: RoomRequest, floor: number, footprint: Footprint): void {
    const { row, col } = footprint;
    const { cols, rows, tableWidth, tableDepth } = ROOM_SIZES[request.size];
    reserve(floor, footprint);
    const room = {
      ...request,
      cell: { floor, row, col },
      cols,
      rows,
      center: cellCenter({ floor, col: col + (cols - 1) / 2, row: row + (rows - 1) / 2 }),
      width: cols * CELL_WIDTH,
      depth: rows * CELL_DEPTH,
      tableWidth,
      tableDepth,
    };
    placed.set(request.id, room);
    const siblings = placedByGroup.get(request.groupId);
    if (siblings) siblings.push(room);
    else placedByGroup.set(request.groupId, [room]);
  }

  for (const request of requests) {
    const old = previous.get(request.id);
    if (!old) continue;
    const { floor, row, col } = old.cell;
    const candidates = FOOTPRINTS[request.size];
    const smallerOrSame = candidates.find(
      (candidate) =>
        candidate.row === row &&
        candidate.col === col &&
        ROOM_SIZES[request.size].capacity <= ROOM_SIZES[old.size].capacity,
    );
    if (smallerOrSame) {
      place(request, floor, smallerOrSame);
    } else {
      const footprint = FOOTPRINTS[old.size].find(
        (candidate) => candidate.row === row && candidate.col === col,
      )!;
      reserve(floor, footprint);
      protectedRooms.set(request.id, footprint);
    }
  }

  for (const request of requests) {
    const footprint = protectedRooms.get(request.id);
    if (!footprint) continue;
    const { floor } = previous.get(request.id)!.cell;
    occupancy[floor] = occupancy[floor]! & ~footprint.mask;
    const candidates = FOOTPRINTS[request.size];
    const containsOldRoom = (candidate: Footprint) =>
      (candidate.mask & footprint.mask) === footprint.mask && fits(floor, candidate);
    const inPlace =
      candidates.find(
        (candidate) =>
          candidate.row === footprint.row &&
          candidate.col === footprint.col &&
          containsOldRoom(candidate),
      ) ?? candidates.find(containsOldRoom);
    if (inPlace) place(request, floor, inPlace);
  }

  for (const request of requests) {
    if (placed.has(request.id)) continue;
    const candidates = FOOTPRINTS[request.size];
    const linked = placedByGroup.get(request.groupId) ?? [];
    for (const room of linked) {
      const adjacent = candidates.find(
        (candidate) => fits(room.cell.floor, candidate) && touches(candidate, request.size, room),
      );
      if (adjacent) {
        place(request, room.cell.floor, adjacent);
        break;
      }
    }
    if (placed.has(request.id)) continue;
    for (let floor = 0; floor <= occupancy.length; floor++) {
      const candidate = candidates.find((footprint) => fits(floor, footprint));
      if (candidate) {
        place(request, floor, candidate);
        break;
      }
    }
  }
  return requests.map(({ id }) => placed.get(id)!);
}

function assignNavigation(seats: PlanSeat[]): PlanSeat[] {
  const rows = groupBy(seats, ({ position }) =>
    Math.floor((position[2] - INTERIOR.minZ) / (CELL_DEPTH / 4)),
  );
  return Array.from(rows)
    .sort(([a], [b]) => a - b)
    .flatMap(([navRow, row]) =>
      row
        .sort((a, b) => a.position[0] - b.position[0] || a.position[2] - b.position[2])
        .map((seat, navCol) => ({ ...seat, navRow, navCol })),
    );
}

export function planBuilding(previous: BuildingPlan | null, input: BuildingInput): BuildingPlan {
  const oldPlan = previous?.buildingId === input.buildingId ? previous : null;
  const oldSeats = new Map(Object.entries(oldPlan?.seats ?? {}));
  const oldRooms = new Map(
    oldPlan?.floors.flatMap(({ rooms }) => rooms.map((room) => [room.id, room] as const)),
  );
  const { requests, grouped } = roomRequests(input, oldRooms);
  const occupancy = Array.from({ length: oldPlan?.floors.length ?? 1 }, () => 0);
  const oldDesks = new Map(
    oldPlan?.floors.flatMap(({ desks }) => desks.map((desk) => [desk.id, desk.cell] as const)),
  );
  const owners = new Map<string, string>();
  const solo = new Set(input.agents.map(({ key }) => key).filter((key) => !grouped.has(key)));
  for (const key of solo) {
    const id = oldSeats.get(key)?.deskId;
    if (id == null) continue;
    const cell = oldDesks.get(id);
    if (!cell) continue;
    occupancy[cell.floor] = occupancy[cell.floor]! | cellBit(cell.row, cell.col);
    owners.set(id, key);
    solo.delete(key);
  }

  const roomsByFloor = groupBy(placeRooms(requests, oldRooms, occupancy), ({ cell }) => cell.floor);
  const pending = solo.values();
  let next = pending.next();
  const floors: PlanFloor[] = [];
  const allSeats: PlanSeat[] = [];
  for (let index = 0; index < occupancy.length || !next.done; index++) {
    const rooms = roomsByFloor.get(index) ?? [];
    const seats = rooms.flatMap((room) => roomSeats(room, oldSeats, oldRooms.get(room.id)?.size));
    const desks: PlanDesk[] = [];
    const reserved = occupancy[index] ?? 0;
    for (let row = GRID_ROWS - 1; row >= 0; row--) {
      for (let col = 0; col < GRID_COLS; col++) {
        const id = `f${index}:c${col}:r${row}`;
        const existing = owners.get(id);
        if (existing === undefined && reserved & cellBit(row, col)) continue;
        const agentKey = existing ?? next.value ?? null;
        if (existing === undefined && !next.done) next = pending.next();
        const cell: PlanCell = { floor: index, row, col };
        const desk = { id, cell, center: cellCenter(cell), agentKey };
        desks.push(desk);
        if (agentKey !== null) seats.push(deskSeat(desk, agentKey));
      }
    }
    allSeats.push(...assignNavigation(seats));
    floors.push({
      index,
      elevation: FLOOR_LEVEL + index * FLOOR_HEIGHT,
      desks,
      rooms,
      agentCount: seats.length,
    });
  }
  while (floors.length > 1 && floors.at(-1)?.agentCount === 0) floors.pop();
  return {
    buildingId: input.buildingId,
    floors,
    seats: Object.fromEntries(allSeats.map((seat) => [seat.agentKey, seat])),
  };
}
