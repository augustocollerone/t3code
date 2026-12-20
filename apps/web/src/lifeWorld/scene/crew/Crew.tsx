import { useGLTF } from "@react-three/drei";
import { Component, Suspense } from "react";
import type { ReactNode } from "react";
import type { WorldAgent } from "../../model";
import { DESK_HEIGHT } from "../../layout";
import type { PlanRoom, PlanSeat } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import type { SceneTarget } from "../state/store";
import { AGENT_MODEL, PET_MODEL } from "./agentModel";
import { CrewMember } from "./CrewMember";
import { characterHeadHeight, TAG_OFFSET } from "./identity";
import { Pets, placePets } from "./Pets";
import type { PetOverflow, PetPlacement } from "./Pets";
import { Selection } from "./Selection";

useGLTF.preload(AGENT_MODEL, false);
useGLTF.preload(PET_MODEL, false);

class CrewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Everything the crew of one floor needs, already resolved. A per-floor instanced renderer can
 * replace <Crew> behind the same props.
 */
export interface CrewProps {
  readonly seats: ReadonlyArray<PlanSeat>;
  readonly agents: ReadonlyMap<string, WorldAgent>;
  readonly rooms: ReadonlyMap<string, PlanRoom>;
  /** The scene cursor. */
  readonly target: SceneTarget | null;
  /** Agent or pet key the host has focused, when it is on this floor. */
  readonly focusedKey: string | null;
  readonly accent: string;
  readonly fx: BuildingFx;
}

function CrewSelection({
  seats,
  pets,
  target,
  accent,
  fx,
}: Pick<CrewProps, "seats" | "target" | "accent" | "fx"> & { pets: ReadonlyArray<PetPlacement> }) {
  if (target?.kind === "agent") {
    const seat = seats.find((s) => s.agentKey === target.key);
    if (!seat) return null;
    return (
      <Selection
        position={seat.position}
        yaw={seat.yaw}
        chevronY={characterHeadHeight(seat.pose) + TAG_OFFSET}
        accent={accent}
        fx={fx}
      />
    );
  }
  if (target?.kind === "pet") {
    const pet = pets.find((p) => p.key === target.key);
    if (!pet) return null;
    const [x, y, z] = pet.position;
    return (
      <Selection
        position={[x, y - DESK_HEIGHT * 0.02, z]}
        yaw={pet.yaw}
        chevronY={0.6}
        size={0.3}
        accent={accent}
        fx={fx}
      />
    );
  }
  return null;
}

export function Crew({ seats, agents, rooms, target, focusedKey, accent, fx }: CrewProps) {
  const pets: PetPlacement[] = [];
  const overflow: PetOverflow[] = [];
  for (const seat of seats) {
    const agent = agents.get(seat.agentKey);
    if (!agent || agent.petCount === 0) continue;
    const placed = placePets(agent, seat, seat.roomId ? (rooms.get(seat.roomId) ?? null) : null);
    pets.push(...placed.pets);
    if (placed.overflow) overflow.push(placed.overflow);
  }
  const focusedParent = focusedKey
    ? (pets.find((p) => p.key === focusedKey)?.parentKey ?? focusedKey)
    : null;
  return (
    <CrewBoundary>
      <Suspense fallback={null}>
        {seats.map((seat) => {
          const agent = agents.get(seat.agentKey);
          if (!agent) return null;
          return (
            <CrewMember
              key={agent.key}
              agent={agent}
              seat={seat}
              selected={target?.kind === "agent" && target.key === agent.key}
              focused={focusedParent === agent.key}
              dim={focusedParent !== null && focusedParent !== agent.key}
              accent={accent}
              fx={fx}
            />
          );
        })}
        <Pets pets={pets} overflow={overflow} focusedKey={focusedKey} fx={fx} />
      </Suspense>
      <CrewSelection seats={seats} pets={pets} target={target} accent={accent} fx={fx} />
    </CrewBoundary>
  );
}
