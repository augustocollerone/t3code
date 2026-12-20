import { useEffect } from "react";
import type { WorldAgent, WorldBuilding } from "../../model";
import type { BuildingPlan, PlanRoom } from "../../layout";
import { KINDS } from "../buildingKinds";
import { useScene } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { findRoom } from "../state/store";
import type { BuildingClip } from "./clipping";
import { FloorSetMesh } from "./FloorSetMesh";
import { GhostFloors } from "./GhostFloors";
import { createInteriorMaterials, disposeInteriorMaterials, themePalette } from "./palette";
import { RoomHighlight, RoomSign } from "./RoomSign";
import type { RoomLink } from "./RoomSign";
import { createScreenAtlas } from "./screens";

const SEEDS = { workshop: 11, office: 23, home: 37 } as const;

function roomLink(plan: BuildingPlan, room: PlanRoom): RoomLink | null {
  if (!room.linkedRoomId) return null;
  const parts = plan.floors.flatMap((f) => f.rooms).filter((r) => r.groupId === room.groupId);
  const linked = parts.find(({ id }) => id === room.linkedRoomId);
  const otherFloor = linked && linked.cell.floor !== room.cell.floor ? linked.cell.floor : null;
  return { part: parts.indexOf(room) + 1, parts: parts.length, otherFloor };
}

/**
 * The open building's interior in plan coordinates: the active floor in full, the others ghosted,
 * a sign per meeting room and the room selection. Stays mounted while the building closes.
 */
export function BuildingInterior({
  building,
  fx,
  clip,
}: {
  building: WorldBuilding;
  fx: BuildingFx;
  clip: BuildingClip;
}) {
  const kind = KINDS[building.kind];
  const plan = useScene((s) => s.plans[building.id]);
  const floorIndex = useScene((s) => s.floor);
  const target = useScene((s) => s.target);
  const focus = useScene((s) => s.host.focus);
  const atlas = createScreenAtlas(kind.accent, SEEDS[building.kind]);
  const palette = themePalette(building.kind, kind.accent);
  const mats = createInteriorMaterials(atlas, clip.sides);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the interior materials and screen atlas on the GPU
  useEffect(
    () => () => {
      disposeInteriorMaterials(mats);
      atlas.dispose();
    },
    [mats, atlas],
  );
  const agents = new Map<string, WorldAgent>(building.agents.map((a) => [a.key, a]));
  const floor = plan?.floors[Math.min(floorIndex, plan.floors.length - 1)];
  if (!plan || !floor) return null;
  const focusRoom =
    focus?.kind === "group" && focus.buildingId === building.id
      ? floor.rooms.find(({ groupId }) => groupId === focus.groupId)
      : undefined;
  const selectedRoom =
    (target?.kind === "room" ? findRoom(plan, target.roomId) : null) ?? focusRoom ?? null;
  return (
    <group name={`Interior_${building.id}`}>
      <FloorSetMesh
        key={floor.index}
        kind={building.kind}
        floor={floor}
        seats={plan.seats}
        offset={kind.interiorOffset}
        palette={palette}
        mats={mats}
        fx={fx}
      />
      <GhostFloors
        plan={plan}
        active={floor.index}
        agents={agents}
        kind={building.kind}
        accent={kind.accent}
        offset={kind.interiorOffset}
        fx={fx}
      />
      {floor.rooms.map((room) => (
        <RoomSign
          key={room.id}
          room={room}
          link={roomLink(plan, room)}
          selected={room.id === selectedRoom?.id}
          fx={fx}
        />
      ))}
      {selectedRoom && selectedRoom.cell.floor === floor.index && (
        <RoomHighlight key={selectedRoom.id} room={selectedRoom} />
      )}
    </group>
  );
}
