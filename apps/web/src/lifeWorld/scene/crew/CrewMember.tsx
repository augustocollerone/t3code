import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, Mesh } from "three";
import type { Camera, Group, Intersection, Raycaster } from "three";
import type { WorldAgent } from "../../model";
import type { PlanSeat } from "../../layout";
import { useSceneApi } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { COMPANY_STYLE } from "../status";
import { ACTIVITY_OF, AGENT_MODEL } from "./agentModel";
import type { Activity } from "./agentModel";
import { characterHeadHeight, characterLook, TAG_OFFSET } from "./identity";
import { modelLine, Nameplate } from "./Nameplate";
import { createRobot } from "./robot";
import type { AgentAsset, Robot } from "./robot";

interface MemberMotion {
  robot: Robot | null;
}

function stepMember(
  root: Group | null,
  m: MemberMotion,
  fx: BuildingFx,
  camera: Camera,
  time: number,
  dt: number,
  activity: Activity,
  focused: boolean,
  dim: boolean,
): void {
  if (!root) return;
  root.visible = fx.cut > 0.05;
  if (!root.visible) return;
  root.scale.setScalar(MathUtils.smoothstep(fx.cut, 0.05, 0.8));
  m.robot?.animate({ camera, time, dt, activity, focused, dim });
}

/** Crew hits sort ahead of the building's own click surface (invisible cutaway roofs included). */
function crewRaycast(this: Mesh, raycaster: Raycaster, hits: Intersection[]): void {
  const start = hits.length;
  Mesh.prototype.raycast.call(this, raycaster, hits);
  for (let i = start; i < hits.length; i++) hits[i]!.distance *= 0.001;
}

/** One seated agent: robot, tag and a pick capsule. Hover moves the cursor, a click focuses. */
export function CrewMember({
  agent,
  seat,
  selected,
  focused,
  dim,
  accent,
  fx,
}: {
  agent: WorldAgent;
  seat: PlanSeat;
  selected: boolean;
  focused: boolean;
  dim: boolean;
  accent: string;
  fx: BuildingFx;
}) {
  const asset = useGLTF(AGENT_MODEL, false) as unknown as AgentAsset;
  const store = useSceneApi();
  const root = useRef<Group>(null);
  const holder = useRef<Group>(null);
  const motion = useRef<MemberMotion>({ robot: null });
  const { key } = agent;
  const family = agent.model.slug ?? agent.model.company;
  const trim = COMPANY_STYLE[agent.model.company].color;
  const { pose, yaw } = seat;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the robot's skinned clone, mixer and status lights in the three.js scene
  useEffect(() => {
    const robot = createRobot(asset, pose, yaw, characterLook(key, family), trim);
    holder.current?.add(robot.rig);
    motion.current.robot = robot;
    return () => {
      robot.rig.removeFromParent();
      robot.dispose();
      motion.current.robot = null;
    };
  }, [asset, pose, yaw, key, family, trim]);
  const activity = ACTIVITY_OF[agent.status];
  useFrame(({ camera, clock }, delta) =>
    stepMember(
      root.current,
      motion.current,
      fx,
      camera,
      clock.elapsedTime,
      Math.min(delta, 0.1),
      activity,
      focused,
      dim,
    ),
  );
  const height = characterHeadHeight(pose);
  const target = { kind: "agent", key } as const;
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    store.getState().hoverTarget(target);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 6) store.getState().activate(target);
  };
  return (
    <group
      ref={root}
      position={[seat.position[0], seat.position[1], seat.position[2]]}
      visible={false}
      name={`Crew_${key}`}
    >
      <group ref={holder} />
      <Nameplate
        title={agent.title}
        status={agent.status}
        company={agent.model.company}
        model={modelLine(agent)}
        pets={agent.petCount}
        selected={selected}
        accent={accent}
        y={height + TAG_OFFSET}
        fx={fx}
      />
      <mesh
        position={[0, height * 0.62, 0]}
        visible={false}
        raycast={crewRaycast}
        onPointerOver={over}
        onClick={click}
      >
        <capsuleGeometry args={[0.42, height - 0.5, 4, 10]} />
      </mesh>
    </group>
  );
}
