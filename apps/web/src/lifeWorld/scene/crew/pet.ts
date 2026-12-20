import { deskPetAnchors, tablePetAnchors } from "../../layout";
import type { PlanRoom, Vec3 } from "../../layout";
import type { WorldPet } from "../../model";
import type { Member } from "./CrewMember";

export interface PetPlacement extends WorldPet {
  parentKey: string;
  position: Vec3;
  yaw: number;
  dim: boolean;
  selected: boolean;
  focused: boolean;
}

export interface PetOverflow {
  parentKey: string;
  more: number;
  position: Vec3;
  dim: boolean;
}

export function placePets(
  members: Member[],
  rooms: ReadonlyMap<string, PlanRoom>,
  selectedKey: string | null,
  focusedKey: string | null,
) {
  const pets: PetPlacement[] = [];
  const overflow: PetOverflow[] = [];
  for (const { agent, seat, dim } of members) {
    if (!agent.petCount && !agent.pets.length) continue;
    const room = seat.roomId ? rooms.get(seat.roomId) : null;
    const anchors = room ? tablePetAnchors(seat, room) : deskPetAnchors(seat);
    if (!anchors.length) continue;
    const shown = agent.pets.slice(0, anchors.length);
    // Keyboard navigation also reaches identified children behind the overflow chip.
    for (const key of [focusedKey, selectedKey]) {
      const child = key && agent.pets.find((p) => p.key === key);
      if (child && !shown.includes(child)) {
        const slot = shown.at(-1)?.key === focusedKey ? shown.length - 2 : shown.length - 1;
        shown[slot] = child;
      }
    }
    shown.forEach((child, i) =>
      pets.push({
        ...child,
        parentKey: agent.key,
        position: anchors[i]!,
        yaw: seat.yaw,
        dim,
        selected: child.key === selectedKey,
        focused: child.key === focusedKey,
      }),
    );
    const more = agent.petCount - shown.length;
    if (more > 0) {
      const [x, y, z] = room ? anchors[0]! : anchors.at(-1)!;
      const dz = room ? 0.23 : 0.2;
      overflow.push({
        parentKey: agent.key,
        more,
        dim,
        position: [x + Math.sin(seat.yaw) * dz, y + 0.06, z + Math.cos(seat.yaw) * dz],
      });
    }
  }
  return { pets, overflow };
}
