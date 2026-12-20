import { describe, expect, it } from "@effect/vitest";
import { buildDemoModel } from "../demo/demoModel";
import {
  CELLS_PER_FLOOR,
  DESK_DEPTH,
  DESK_HEIGHT,
  DESK_WIDTH,
  FLOOR_HEIGHT,
  FLOOR_LEVEL,
  GRID_COLS,
  GRID_ROWS,
  INTERIOR,
  MAX_DESK_PETS,
  MAX_TABLE_PETS,
  compactPlan,
  deskPetAnchors,
  floorOfAgent,
  neighbourSeat,
  planBuilding,
  planStats,
  roomOfSeat,
  seatsOnFloor,
  tablePetAnchors,
  toBuildingInput,
  type BuildingInput,
  type BuildingPlan,
  type PlanRoom,
  type PlanSeat,
  type RoomSize,
  type Vec3,
} from "./index";

function input(count: number, ...groups: readonly number[][]): BuildingInput {
  const groupList = groups.map((members, index) => ({
    id: `group-${index}`,
    name: `Group ${index + 1}`,
    icon: null,
    memberKeys: members.map((member) => `agent-${member}`),
  }));
  return {
    buildingId: "world-test",
    agents: Array.from({ length: count }, (_, index) => {
      const key = `agent-${index}`;
      return {
        key,
        groupId: groupList.find(({ memberKeys }) => memberKeys.includes(key))?.id ?? null,
      };
    }),
    groups: groupList,
  };
}

function indices(count: number, start = 0): number[] {
  return Array.from({ length: count }, (_, index) => start + index);
}

function rooms(plan: BuildingPlan): PlanRoom[] {
  return plan.floors.flatMap((floor) => floor.rooms);
}

function expectSpacing(points: readonly Vec3[], minimum: number) {
  for (const [index, [x, , z]] of points.entries()) {
    for (const [otherX, , otherZ] of points.slice(index + 1)) {
      expect(Math.hypot(otherX - x, otherZ - z)).toBeGreaterThanOrEqual(minimum);
    }
  }
}

function expectValid(plan: BuildingPlan, expected: BuildingInput) {
  expect(Object.keys(plan.seats).sort()).toEqual(expected.agents.map(({ key }) => key).sort());
  const assigned: string[] = [];
  for (const floor of plan.floors) {
    const cells: string[] = [];
    const occupants = seatsOnFloor(plan, floor.index);
    expect(floor.elevation).toBeCloseTo(FLOOR_LEVEL + floor.index * FLOOR_HEIGHT);
    expect(floor.agentCount).toBe(occupants.length);
    for (const seat of occupants) {
      const [x, y, z] = seat.position;
      expect(x).toBeGreaterThanOrEqual(INTERIOR.minX);
      expect(x).toBeLessThanOrEqual(INTERIOR.maxX);
      expect(z).toBeGreaterThanOrEqual(INTERIOR.minZ);
      expect(z).toBeLessThanOrEqual(INTERIOR.maxZ);
      expect(y).toBe(floor.elevation);
      expect(floorOfAgent(plan, seat.agentKey)).toBe(floor.index);
    }
    expectSpacing(
      occupants.map(({ position }) => position),
      0.7,
    );
    for (const desk of floor.desks) {
      expect(desk.cell.floor).toBe(floor.index);
      cells.push(`${desk.cell.row},${desk.cell.col}`);
      if (desk.agentKey !== null) {
        assigned.push(desk.agentKey);
        expect(plan.seats[desk.agentKey]?.deskId).toBe(desk.id);
      }
    }
    for (const room of floor.rooms) {
      expect(room.cell.floor).toBe(floor.index);
      for (let row = room.cell.row; row < room.cell.row + room.rows; row++) {
        for (let col = room.cell.col; col < room.cell.col + room.cols; col++) {
          cells.push(`${row},${col}`);
        }
      }
      assigned.push(...room.memberKeys);
      for (const key of room.memberKeys) {
        const seat = plan.seats[key]!;
        expect(roomOfSeat(plan, seat)).toBe(room);
        expect(seat.pose).toBe("sit");
        const [x, , z] = seat.position;
        expect(seat.yaw).toBeCloseTo(Math.atan2(room.center[0] - x, room.center[2] - z));
      }
    }
    expect(cells.sort()).toEqual(
      indices(CELLS_PER_FLOOR)
        .map((i) => `${Math.floor(i / GRID_COLS)},${i % GRID_COLS}`)
        .sort(),
    );
  }
  expect(assigned.sort()).toEqual(expected.agents.map(({ key }) => key).sort());
}

function placement(seat: PlanSeat | undefined) {
  expect(seat).toBeDefined();
  return { position: seat!.position, yaw: seat!.yaw, deskId: seat!.deskId, roomId: seat!.roomId };
}

describe("planBuilding", () => {
  it.each([
    [1, 1],
    [6, 1],
    [7, 1],
    [15, 1],
    [20, 2],
    [40, 3],
    [60, 4],
  ])("seats %i solo agents on %i floors", (count, floors) => {
    const building = input(count);
    const plan = compactPlan(building);
    expect(planStats(plan)).toEqual({
      floors,
      seats: count,
      freeDesks: floors * CELLS_PER_FLOOR - count,
      rooms: { S: 0, M: 0, L: 0 },
    });
    expect(plan.floors[0]?.desks[0]?.cell.row).toBe(GRID_ROWS - 1);
    expectValid(plan, building);
  });

  it.each<[number, RoomSize[]]>([
    [2, ["S"]],
    [4, ["S"]],
    [5, ["M"]],
    [8, ["M"]],
    [9, ["L"]],
    [14, ["L"]],
    [15, ["L", "S"]],
    [30, ["L", "L", "S"]],
  ])("packs and links rooms for a group of %i", (count, sizes) => {
    const building = input(count, indices(count));
    const plan = compactPlan(building);
    const placed = rooms(plan);
    expect(placed.map(({ size }) => size)).toEqual(sizes);
    expectValid(plan, building);

    if (placed.length > 1) {
      const first = placed[0]!;
      const second = placed[1]!;
      expect(second.cell.floor).toBe(first.cell.floor);
      expect(second.cell.col).toBe(first.cell.col + first.cols);
      let room = first;
      const linked = new Set<PlanRoom>();
      for (const _ of placed) {
        linked.add(room);
        room = placed.find(({ id }) => id === room.linkedRoomId)!;
      }
      expect(linked.size).toBe(placed.length);
      expect(room).toBe(first);
    }
  });

  it("ignores out-of-building members and seats local singletons at desks", () => {
    const building = input(3, [0, 10], [1, 2, 11]);
    const plan = compactPlan(building);
    expect(rooms(plan).map(({ memberKeys }) => memberKeys)).toEqual([["agent-1", "agent-2"]]);
    expect(plan.seats["agent-0"]?.deskId).toBeDefined();
    expect(plan.seats["agent-0"]?.roomId).toBeNull();
    expectValid(plan, building);
  });

  it("fills vacated desks without moving surviving agents", () => {
    const initial = input(20);
    const before = compactPlan(initial);
    const building = {
      ...input(22),
      agents: input(22).agents.filter(({ key }) => key !== "agent-3"),
    };
    const after = planBuilding(before, building);
    for (const { key } of initial.agents.filter(({ key }) => key !== "agent-3")) {
      expect(placement(after.seats[key])).toEqual(placement(before.seats[key]));
    }
    expect(after.seats["agent-20"]?.deskId).toBe(before.seats["agent-3"]?.deskId);
    expectValid(after, building);
  });

  it("keeps an empty floor below an occupied one and trims empty trailing floors", () => {
    const full = compactPlan(input(20));
    const upstairs = { ...input(20), agents: input(20).agents.slice(18) };
    const plan = planBuilding(full, upstairs);
    expect(plan.floors.map(({ agentCount }) => agentCount)).toEqual([0, 2]);
    expect(compactPlan(upstairs).floors).toHaveLength(1);
    const downstairs = planBuilding(full, input(18));
    expect(downstairs.floors.map(({ agentCount }) => agentCount)).toEqual([18]);
  });

  it("grows and shrinks a room within its original floor without moving another group", () => {
    const packed = compactPlan(input(11, [0, 1, 2, 3], [5, 6], [8, 9, 10]));
    const before = planBuilding(packed, input(11, [0, 1, 2, 3], [], [8, 9, 10]));
    const expanded = input(11, [0, 1, 2, 3, 4], [], [8, 9, 10]);
    const after = planBuilding(before, expanded);
    const room = roomOfSeat(after, after.seats["agent-0"]!)!;
    const original = roomOfSeat(before, before.seats["agent-0"]!)!;
    expect(room.id).toBe(original.id);
    expect(room.cell).toEqual(original.cell);
    expect(room.size).toBe("M");
    for (const key of ["agent-5", "agent-6", "agent-7", "agent-8", "agent-9", "agent-10"]) {
      expect(placement(after.seats[key])).toEqual(placement(before.seats[key]));
    }
    const withinClass = planBuilding(after, input(11, [0, 1, 2, 3, 4, 5], [], [8, 9, 10]));
    expect(roomOfSeat(withinClass, withinClass.seats["agent-0"]!)?.size).toBe("M");
    const shrunk = planBuilding(withinClass, input(11, [0, 1, 2, 3], [], [8, 9, 10]));
    expect(roomOfSeat(shrunk, shrunk.seats["agent-0"]!)).toMatchObject({
      id: original.id,
      cell: original.cell,
      size: "S",
    });
    expectValid(after, expanded);
  });

  it("relocates a blocked room once and preserves both neighbours", () => {
    const before = compactPlan(input(10, [0, 1, 2], [3, 4, 5], [6, 7]));
    const expanded = input(10, [0, 1, 2, 8, 9], [3, 4, 5], [6, 7]);
    const after = planBuilding(before, expanded);
    const grown = roomOfSeat(after, after.seats["agent-0"]!)!;
    expect(grown.cell.floor).toBe(1);
    for (const key of ["agent-3", "agent-4", "agent-5", "agent-6", "agent-7"]) {
      expect(placement(after.seats[key])).toEqual(placement(before.seats[key]));
    }
    expect(planBuilding(after, expanded)).toEqual(after);
    expectValid(after, expanded);
  });

  it("keeps other seats fixed when an agent joins or leaves a room of the same size", () => {
    const initial = input(6, [0, 1, 2]);
    const grouped = input(6, [0, 1, 2, 3]);
    const before = compactPlan(initial);
    const after = planBuilding(before, grouped);
    const back = planBuilding(after, initial);
    for (const key of ["agent-0", "agent-1", "agent-2", "agent-4", "agent-5"]) {
      expect(placement(back.seats[key])).toEqual(placement(before.seats[key]));
      expect(placement(after.seats[key])).toEqual(placement(before.seats[key]));
    }
    expect(after.seats["agent-3"]?.roomId).toBe(after.seats["agent-0"]?.roomId);
    expect(placement(back.seats["agent-3"])).toEqual(placement(before.seats["agent-3"]));
    expectValid(after, grouped);
    expectValid(back, initial);
  });

  it("plans the demo world deterministically and connects every D-pad seat", () => {
    const directions = ["left", "right", "up", "down"] as const;
    for (const world of buildDemoModel(60).buildings) {
      const building = toBuildingInput(world);
      const plan = compactPlan(building);
      expectValid(plan, building);
      expect(compactPlan(building)).toEqual(plan);
      expect(planBuilding(plan, building)).toEqual(plan);
      for (const floor of plan.floors) {
        const keys = seatsOnFloor(plan, floor.index).map(({ agentKey }) => agentKey);
        for (const key of keys) {
          const seen = new Set([key]);
          for (const from of seen) {
            for (const direction of directions) {
              const to = neighbourSeat(plan, from, direction);
              if (to !== null) seen.add(to);
            }
          }
          expect(seen).toEqual(new Set(keys));
        }
      }
    }
  });
});

describe("pet anchors", () => {
  it("fits five non-overlapping pets on each rotated desk", () => {
    const plan = compactPlan(input(CELLS_PER_FLOOR));
    for (const desk of plan.floors[0]!.desks) {
      const seat = plan.seats[desk.agentKey!]!;
      const anchors = deskPetAnchors(seat);
      expect(anchors).toHaveLength(MAX_DESK_PETS);
      expectSpacing(anchors, 0.22);
      for (const [x, y, z] of anchors) {
        const dx = x - desk.center[0];
        const dz = z - desk.center[2];
        expect(Math.abs(dx * Math.cos(seat.yaw) - dz * Math.sin(seat.yaw)) + 0.11).toBeLessThan(
          DESK_WIDTH / 2,
        );
        expect(Math.abs(dx * Math.sin(seat.yaw) + dz * Math.cos(seat.yaw)) + 0.11).toBeLessThan(
          DESK_DEPTH / 2,
        );
        expect(y).toBe(seat.position[1] + DESK_HEIGHT);
      }
    }
  });

  it.each([4, 8, 14])("fits three non-overlapping pets per seat on a %i-seat table", (count) => {
    const plan = compactPlan(input(count, indices(count)));
    const [room] = rooms(plan);
    const anchors = room!.memberKeys.flatMap((key) => {
      const seat = plan.seats[key]!;
      const points = tablePetAnchors(seat, room!);
      expect(points).toHaveLength(MAX_TABLE_PETS);
      for (const [x, y, z] of points) {
        for (const index of indices(32)) {
          const angle = (index * Math.PI * 2) / 32;
          const dx = x - room!.center[0] + Math.cos(angle) * 0.11;
          const dz = z - room!.center[2] + Math.sin(angle) * 0.11;
          expect(
            (dx / (room!.tableWidth / 2)) ** 2 + (dz / (room!.tableDepth / 2)) ** 2,
          ).toBeLessThan(1);
        }
        expect(y).toBe(room!.center[1] + DESK_HEIGHT);
      }
      return points;
    });
    expectSpacing(anchors, 0.22);
  });
});
