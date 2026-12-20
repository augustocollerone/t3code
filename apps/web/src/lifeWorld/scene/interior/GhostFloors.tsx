import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  EdgesGeometry,
  LineBasicMaterial,
  MeshBasicMaterial,
  Object3D,
} from "three";
import type { Group, InstancedMesh } from "three";
import type { WorldAgent } from "../../model";
import { INTERIOR } from "../../layout";
import type { BuildingPlan, PlanSeat } from "../../layout";
import type { BuildingFx } from "../state/runtime";
import { STATUS_COLOR } from "../status";

const MARGIN = 0.35;
const W = INTERIOR.maxX - INTERIOR.minX + 2 * MARGIN;
const D = INTERIOR.maxZ - INTERIOR.minZ + 2 * MARGIN;

function ghostResources(accent: string) {
  const slab = new BoxGeometry(W, 0.2, D);
  return {
    slab,
    edges: new EdgesGeometry(slab),
    capsule: new CapsuleGeometry(0.16, 0.5, 2, 8),
    fill: new MeshBasicMaterial({
      color: "#16202c",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    line: new LineBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.5,
      toneMapped: false,
    }),
    faint: new LineBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.18,
      toneMapped: false,
    }),
    dot: new MeshBasicMaterial({ toneMapped: false }),
  };
}

type GhostResources = ReturnType<typeof ghostResources>;

function placeAgents(
  mesh: InstancedMesh,
  seats: ReadonlyArray<PlanSeat>,
  agents: ReadonlyMap<string, WorldAgent>,
): void {
  const o = new Object3D();
  const color = new Color();
  seats.forEach((seat, i) => {
    o.position.set(seat.position[0], seat.position[1] + 0.45, seat.position[2]);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, color.set(STATUS_COLOR[agents.get(seat.agentKey)?.status ?? "idle"]));
  });
  mesh.count = seats.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function GhostAgents({
  seats,
  agents,
  res,
}: {
  seats: ReadonlyArray<PlanSeat>;
  agents: ReadonlyMap<string, WorldAgent>;
  res: GhostResources;
}) {
  const ref = useRef<InstancedMesh>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes instance matrices and colours of the three.js mesh
  useLayoutEffect(() => {
    if (ref.current) placeAgents(ref.current, seats, agents);
  }, [seats, agents]);
  if (seats.length === 0) return null;
  return (
    <instancedMesh
      key={seats.length}
      ref={ref}
      args={[res.capsule, res.dot, seats.length]}
      frustumCulled={false}
    />
  );
}

function setGhostVisible(group: Group | null, fx: BuildingFx): void {
  if (group) group.visible = fx.cut > 0.6;
}

/**
 * Floors other than the active one: below it a dim slab with one status-lit capsule per agent;
 * above it only an outline, so it never hides the active floor.
 */
export function GhostFloors({
  plan,
  active,
  agents,
  accent,
  fx,
}: {
  plan: BuildingPlan;
  active: number;
  agents: ReadonlyMap<string, WorldAgent>;
  accent: string;
  fx: BuildingFx;
}) {
  const res = ghostResources(accent);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the shared ghost geometry and materials
  useEffect(
    () => () => {
      for (const r of Object.values(res)) r.dispose();
    },
    [res],
  );
  const group = useRef<Group>(null);
  useFrame(() => setGhostVisible(group.current, fx));
  const seatsByFloor = new Map<number, PlanSeat[]>();
  for (const seat of Object.values(plan.seats)) {
    const list = seatsByFloor.get(seat.floor) ?? [];
    list.push(seat);
    seatsByFloor.set(seat.floor, list);
  }
  return (
    <group ref={group} visible={false} name="Ghost_Floors">
      {plan.floors.map((floor) => {
        if (floor.index === active) return null;
        const below = floor.index < active;
        const y = floor.elevation - 0.1;
        return (
          <group key={floor.index}>
            {below && floor.index > 0 && (
              <mesh geometry={res.slab} material={res.fill} position={[0, y, 0]} />
            )}
            <lineSegments
              geometry={res.edges}
              material={below ? res.line : res.faint}
              position={[0, y, 0]}
            />
            {below && (
              <GhostAgents seats={seatsByFloor.get(floor.index) ?? []} agents={agents} res={res} />
            )}
          </group>
        );
      })}
    </group>
  );
}
