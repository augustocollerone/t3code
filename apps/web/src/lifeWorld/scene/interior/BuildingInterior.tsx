import { useEffect } from "react";
import type { WorldAgent, WorldBuilding } from "../../model";
import { KINDS } from "../buildingKinds";
import { useScene } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { findRoom } from "../state/store";
import type { BuildingClip } from "./clipping";
import { FloorSetMesh } from "./FloorSetMesh";
import { GhostFloors } from "./GhostFloors";
import { createInteriorMaterials, disposeInteriorMaterials } from "./palette";
import { RoomHighlight, RoomSign } from "./RoomSign";
import { createScreenAtlas } from "./screens";

const SEEDS = { workshop: 11, office: 23, home: 37 } as const;

/**
 * The open building's interior in plan coordinates: the active floor in full, the others ghosted,
 * a sign per meeting room and the room selection. Mounted only while the building is open.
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
  const atlas = createScreenAtlas(kind.accent, SEEDS[building.kind]);
  const mats = createInteriorMaterials(building.kind, kind.accent, atlas, clip.sides);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the interior materials and screen atlas on the GPU
  useEffect(
    () => () => {
      disposeInteriorMaterials(mats);
      atlas.dispose();
    },
    [mats, atlas],
  );
  const agents = new Map<string, WorldAgent>(building.agents.map((a) => [a.key, a]));
  const floor = plan?.floors[floorIndex];
  if (!plan || !floor) return null;
  const selectedRoom = target?.kind === "room" ? findRoom(plan, target.roomId) : null;
  return (
    <group name={`Interior_${building.id}`}>
      <FloorSetMesh
        key={floor.index}
        kind={building.kind}
        floor={floor}
        seats={plan.seats}
        offset={kind.interiorOffset}
        mats={mats}
        fx={fx}
      />
      <GhostFloors plan={plan} active={floor.index} agents={agents} accent={kind.accent} fx={fx} />
      {floor.rooms.map((room) => (
        <RoomSign
          key={room.id}
          room={room}
          accent={kind.accent}
          selected={room.id === selectedRoom?.id}
          fx={fx}
        />
      ))}
      {selectedRoom && selectedRoom.cell.floor === floor.index && (
        <RoomHighlight room={selectedRoom} accent={kind.accent} />
      )}
    </group>
  );
}
