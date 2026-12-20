import { useGLTF } from "@react-three/drei";
import { Component, Suspense, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { WorldAgent } from "../../model";
import { MAX_DESK_PETS, CELLS_PER_FLOOR } from "../../layout";
import type { PlanRoom, PlanSeat } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import type { SceneTarget } from "../state/store";
import { AGENT_MODEL, AGENT_LOD_MODEL, PET_MODEL } from "./agentModel";
import { Robots, type Member } from "./CrewMember";
import { Nameplates } from "./Nameplate";
import { Pets } from "./Pets";
import { placePets } from "./pet";
import { Selection } from "./Selection";

useGLTF.preload(AGENT_MODEL, false);
useGLTF.preload(AGENT_LOD_MODEL, false);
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

function mediaQuery() {
  return window.matchMedia("(prefers-reduced-motion: reduce)");
}
function subscribeMotion(update: () => void) {
  const query = mediaQuery();
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
function prefersReducedMotion() {
  return mediaQuery().matches;
}

export function Crew({ seats, agents, rooms, target, focusedKey, accent, fx }: CrewProps) {
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion);
  const members: Member[] = [];
  for (const seat of seats) {
    const agent = agents.get(seat.agentKey);
    if (!agent) continue;
    const selected = target?.kind === "agent" && target.key === agent.key;
    const focused = focusedKey === agent.key;
    const active =
      target?.kind === "room"
        ? seat.roomId === target.roomId
        : target?.kind === "pet" && target.parentKey === agent.key;
    const dim =
      !!(target || focusedKey) &&
      !selected &&
      !focused &&
      !active &&
      !agent.pets.some((p) => p.key === focusedKey);
    members.push({ seat, agent, selected, focused, dim });
  }
  const { pets, overflow } = placePets(
    members,
    rooms,
    target?.kind === "pet" ? target.key : null,
    focusedKey,
  );
  const agent = members.find((m) => m.selected);
  const pet = pets.find((p) => p.selected);
  const position = agent?.seat.position ?? pet?.position;
  return (
    <CrewBoundary>
      <Suspense fallback={null}>
        <Robots members={members} fx={fx} reduced={reduced} />
        <Pets
          key={seats[0]?.floor}
          pets={pets}
          capacity={CELLS_PER_FLOOR * MAX_DESK_PETS}
          fx={fx}
          reduced={reduced}
        />
        <Nameplates
          members={members}
          pets={pets}
          overflow={overflow}
          rooms={rooms}
          accent={accent}
          fx={fx}
          reduced={reduced}
        />
        {position && (
          <Selection
            position={position}
            size={pet ? 0.21 : 1}
            accent={accent}
            fx={fx}
            reduced={reduced}
          />
        )}
      </Suspense>
    </CrewBoundary>
  );
}
