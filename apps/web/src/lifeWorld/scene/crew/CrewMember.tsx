import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Frustum, Group, MathUtils, Matrix4, Mesh, Sphere, Vector3 } from "three";
import type { Camera, Intersection, Raycaster } from "three";
import type { WorldAgent } from "../../model";
import type { PlanSeat } from "../../layout";
import { ROOM_SIZES } from "../../layout/geometry";
import { useSceneApi } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { COMPANY_STYLE } from "../status";
import { ACTIVITY_OF, AGENT_LOD_MODEL, AGENT_MODEL, robotLevel } from "./agentModel";
import { characterHeadHeight, characterLook } from "./identity";
import { createRobot } from "./robot";
import type { AgentAsset } from "./robot";
import { createFloorLights } from "./statusFx";
import { createBatch } from "./batch";

export interface Member {
  agent: WorldAgent;
  seat: PlanSeat;
  selected: boolean;
  focused: boolean;
  dim: boolean;
}

function makeActor({ agent, seat }: Member, full: AgentAsset, low: AgentAsset, hero: boolean) {
  const family = agent.model.slug ?? agent.model.company;
  const look = characterLook(agent.key, family);
  const robot = createRobot(
    hero ? full : low,
    seat.pose,
    seat.yaw,
    seat.roomId !== null,
    look,
    hero ? COMPANY_STYLE[agent.model.company].color : null,
  );
  const position = new Vector3(...seat.position);
  if (hero) robot.rig.position.copy(position);
  return {
    robot,
    hero,
    seat,
    position,
    family,
    company: agent.model.company,
    phase: look.phase,
    tick: -1,
    last: 0,
    index: -1,
  };
}

function createRobots(root: Group, full: AgentAsset, low: AgentAsset, capacity: number) {
  const batch = createBatch(low.scene, capacity);
  const lights = createFloorLights(capacity);
  root.add(batch.mesh, lights.mesh);
  const actors = new Map<string, ReturnType<typeof makeActor>>();
  const clip = new Matrix4();
  const frustum = new Frustum();
  const bounds = new Sphere(new Vector3(), 1.02);
  const matrix = new Matrix4();
  const scale = new Vector3();
  const cameraPosition = new Vector3();
  const toCamera = new Vector3();

  function remove(key: string) {
    const actor = actors.get(key);
    if (!actor) return;
    actor.robot.rig.removeFromParent();
    actor.robot.dispose();
    actors.delete(key);
  }

  function sync(members: Member[]) {
    lights.sync(members);
    const keep = new Set(members.map((m) => m.agent.key));
    for (const key of actors.keys()) if (!keep.has(key)) remove(key);
    // A hero adds ~33k triangles. At 24+ seats, two large tables need the entire
    // 150k budget for the instanced rigs, pets and interior.
    const hasSelection = members.some((m) => m.selected);
    for (const member of members) {
      const { agent, seat, selected, focused } = member;
      const hero = members.length < 24 && robotLevel(selected, focused && !hasSelection) === 0;
      const old = actors.get(agent.key);
      if (
        old &&
        old.seat === seat &&
        old.hero === hero &&
        old.family === (agent.model.slug ?? agent.model.company) &&
        old.company === agent.model.company
      )
        continue;
      remove(agent.key);
      const actor = makeActor(member, full, low, hero);
      if (actor.hero) root.add(actor.robot.rig);
      actors.set(agent.key, actor);
    }
  }

  function draw(members: Member[], camera: Camera, time: number, cut: number, reduced: boolean) {
    root.visible = cut > 0.05;
    if (!root.visible) return;
    root.updateWorldMatrix(true, false);
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(root.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    root.worldToLocal(cameraPosition.copy(camera.position));
    const size = MathUtils.smoothstep(cut, 0.05, 0.8);
    scale.setScalar(size);
    let count = 0;
    for (const { agent, focused, dim } of members) {
      const actor = actors.get(agent.key);
      if (!actor) continue;
      const { position, robot, hero, seat } = actor;
      bounds.center.copy(position);
      bounds.center.y += 0.86;
      const visible = frustum.intersectsSphere(bounds);
      if (hero) {
        robot.rig.visible = visible;
        robot.rig.scale.setScalar(size);
      }
      if (!visible) continue;
      const tick = Math.floor(time * 30 + actor.phase);
      const update = hero || tick !== actor.tick;
      if (update) {
        robot.animate({
          toCamera: toCamera.subVectors(cameraPosition, position),
          time,
          dt: Math.min(0.1, time - actor.last),
          activity: ACTIVITY_OF[agent.status],
          focused,
          reduced,
        });
        actor.tick = tick;
        actor.last = time;
      }
      if (hero) continue;
      if (update || actor.index !== count) batch.setBones(count, robot.skeleton.boneMatrices!);
      actor.index = count;
      matrix.makeRotationY(seat.yaw).scale(scale).setPosition(position);
      batch.mesh.setMatrixAt(count, matrix);
      batch.setStyle(count++, agent.status, agent.model.company, dim ? 0.23 : 1, robot.accessory);
    }
    batch.commit(count);
  }

  return {
    sync,
    draw,
    dispose() {
      for (const key of actors.keys()) remove(key);
      lights.mesh.removeFromParent();
      lights.dispose();
      batch.mesh.removeFromParent();
      batch.dispose();
    },
  };
}

export function Robots({
  members,
  fx,
  reduced,
}: {
  members: Member[];
  fx: BuildingFx;
  reduced: boolean;
}) {
  const full = useGLTF(AGENT_MODEL, false);
  const low = useGLTF(AGENT_LOD_MODEL, false);
  const root = useRef<Group>(null);
  const robots = useRef<ReturnType<typeof createRobots> | null>(null);
  const capacity = Math.max(2 * ROOM_SIZES.L.capacity, members.length);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the instanced mesh, bone texture and hero rigs on this floor
  useLayoutEffect(() => {
    const renderer = createRobots(root.current!, full, low, capacity);
    robots.current = renderer;
    return () => {
      renderer.dispose();
      robots.current = null;
    };
  }, [full, low, capacity]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- sync the Three scene when seats or detail levels change
  useLayoutEffect(() => robots.current?.sync(members), [members]);
  useFrame(({ camera, clock }) =>
    robots.current?.draw(members, camera, clock.elapsedTime, fx.cut, reduced),
  );
  return (
    <group ref={root} name="Robots">
      {members.map(({ agent, seat }) => (
        <CrewMember key={agent.key} seat={seat} />
      ))}
    </group>
  );
}

/** Crew hits sort ahead of the building's own click surface (invisible cutaway roofs included). */
export function crewRaycast(this: Mesh, raycaster: Raycaster, hits: Intersection[]): void {
  const start = hits.length;
  Mesh.prototype.raycast.call(this, raycaster, hits);
  for (let i = start; i < hits.length; i++)
    hits[i]!.distance *= this.name === "Pet" ? 0.0001 : 0.001;
}

function CrewMember({ seat }: { seat: PlanSeat }) {
  const store = useSceneApi();
  const height = characterHeadHeight(seat.pose);
  const target = { kind: "agent", key: seat.agentKey } as const;
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    store.getState().hoverTarget(target);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 6) store.getState().activate(target);
  };
  const [x, y, z] = seat.position;
  return (
    <mesh
      position={[x, y + height * 0.62, z]}
      visible={false}
      raycast={crewRaycast}
      onPointerOver={over}
      onClick={click}
    >
      <capsuleGeometry args={[0.42, height - 0.5, 4, 10]} />
    </mesh>
  );
}
