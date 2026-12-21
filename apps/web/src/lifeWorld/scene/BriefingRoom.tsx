import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useLayoutEffect, useRef, useState } from "react";
import type { Group, PerspectiveCamera, OrthographicCamera } from "three";
import type { BriefingRoomProps, RoomOccupant } from "../brief/types";
import { seatedActor } from "./room/actor";
import { furniture } from "./room/furniture";
import { nextFrame, seatPositions, seatSpacing } from "./room/staging";
import { Wall } from "./room/Wall";
import { useGltf } from "./useGltf";

import "./room/room.css";

function frameCamera(camera: PerspectiveCamera | OrthographicCamera, span: number) {
  camera.zoom = 1.78 / span;
  camera.position.set(0, 2.04, 5.25);
  camera.lookAt(0, 1.045, 0.47);
  camera.updateProjectionMatrix();
}

function Seat({
  person,
  x,
  yaw,
  active,
  onPick,
  reduced,
}: {
  person: RoomOccupant;
  x: number;
  yaw: number;
  active: boolean;
  onPick: BriefingRoomProps["onPick"];
  reduced: boolean;
}) {
  const asset = useGltf("/life-world/models/agent.glb");
  const root = useRef<Group>(null);
  const actor = useRef<ReturnType<typeof seatedActor> | null>(null);
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const { company, status, key } = person;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- each seat owns a skinned clone of the cached GLB
  useLayoutEffect(() => {
    const robot = seatedActor(asset, { company, status, key }, yaw, x, active);
    actor.current = robot;
    root.current!.add(robot.model);
    invalidate();
    return () => {
      actor.current = null;
      robot.model.removeFromParent();
      robot.dispose();
      canvas.classList.remove("cursor-pointer");
    };
  }, [asset, company, status, key, yaw, x, active, canvas, invalidate]);
  useFrame((_, delta) => {
    if (!reduced) actor.current?.update(Math.min(delta, 0.08));
  });

  function hover(enabled: boolean) {
    if (!onPick) return;
    canvas.classList.toggle("cursor-pointer", enabled);
    if (!reduced) {
      actor.current?.hover(enabled);
      invalidate();
    }
  }

  return (
    <group ref={root} position={[x, 0, 0]}>
      <mesh
        visible={false}
        position={[0, 1.11, status === "working" ? 0.21 : 0.075]}
        onPointerOver={() => hover(true)}
        onPointerOut={() => hover(false)}
        onClick={() => onPick?.(key)}
      >
        <boxGeometry args={[0.72, 0.99, 0.51]} />
      </mesh>
    </group>
  );
}

const SetPieces = memo(
  function SetPieces({ occupants }: Pick<BriefingRoomProps, "occupants">) {
    const root = useRef<Group>(null);
    const invalidate = useThree((s) => s.invalidate);
    // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- dispose the merged Three geometries and materials together
    useLayoutEffect(() => {
      const set = furniture(occupants);
      root.current!.add(set.room);
      invalidate();
      return () => {
        set.room.removeFromParent();
        set.dispose();
      };
    }, [occupants, invalidate]);
    return <group ref={root} />;
  },
  (before, after) =>
    before.occupants.length === after.occupants.length &&
    before.occupants.every(({ status }, i) => status === after.occupants[i]?.status),
);

function Stage({
  occupants,
  activeKey,
  onPick,
  reduced,
  visible,
}: BriefingRoomProps & { reduced: boolean; visible: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const seats = seatPositions(occupants.length);
  const solo = seats.length === 1;
  const yaw = solo ? 0.72 : 0;
  const animate = visible && !reduced && occupants.some((person) => person.status === "working");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reframe the fixed camera on a resize or a change in seat count
  useLayoutEffect(() => {
    const aspect = size.width / size.height;
    const span = Math.max(1.48, (solo ? 2.37 : seats.length * seatSpacing + 1.02) / aspect);
    frameCamera(camera, span);
    invalidate();
  }, [camera, size, seats.length, solo, invalidate]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- request WebGL frames only while a visible robot is typing
  useLayoutEffect(() => {
    if (!animate) return;
    let last = performance.now();
    let handle = requestAnimationFrame(tick);
    function tick(time: number) {
      const next = nextFrame(last, time);
      if (next !== last) {
        last = next;
        invalidate();
      }
      handle = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(handle);
  }, [animate, invalidate]);
  return (
    <>
      <hemisphereLight args={["#dae6ff", "#4a5872", 0.88]} />
      <directionalLight position={[-2, 3, 2.4]} args={["#fff1df", 1.34]} />
      <directionalLight position={[1.1, 1.5, -2.4]} args={["#9ecfff", 2.1]} />
      <Wall solo={solo} />
      <group position={[solo ? -0.34 : 0, 0, 0]} rotation={[0, yaw, 0]}>
        <SetPieces occupants={occupants} />
        {seats.map((x, index) => {
          const person = occupants[index]!;
          return (
            <Seat
              key={person.key}
              person={person}
              x={x}
              yaw={yaw}
              active={activeKey === person.key}
              onPick={onPick}
              reduced={reduced}
            />
          );
        })}
      </group>
    </>
  );
}

export default function BriefingRoom({ occupants, activeKey, onPick }: BriefingRoomProps) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- R3F keeps the last nonzero size when a panel collapses
  useLayoutEffect(() => {
    const element = box.current!;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let intersecting = false;
    function update() {
      setVisible(
        intersecting && !document.hidden && element.clientWidth > 0 && element.clientHeight > 0,
      );
      setReduced(media.matches);
    }
    const observer = new IntersectionObserver((entries) => {
      intersecting = entries.at(-1)?.isIntersecting ?? false;
      update();
    });
    // oxlint-disable-next-line t3code/no-raw-resize-observer -- only pauses WebGL, no T3 dependencies or layout state
    const resize = new ResizeObserver(update);
    observer.observe(element);
    resize.observe(element);
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", update);
    return () => {
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", update);
    };
  }, []);
  const people = occupants.slice(0, 3);
  const signature = JSON.stringify([
    activeKey,
    ...people.map(({ key, status, company }) => [key, status, company]),
  ]);
  const surface = useRef<HTMLDivElement>(null);
  const last = useRef(signature);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a one-shot dim masks a seat change without moving the camera
  useLayoutEffect(() => {
    const changed = last.current !== signature;
    last.current = signature;
    if (!changed || !visible || reduced) return;
    const dim = surface.current!.animate([{ opacity: 0.2 }, { opacity: 1 }], {
      duration: 230,
      easing: "ease-out",
    });
    return () => dim.cancel();
  }, [signature, visible, reduced]);

  return (
    <div
      ref={box}
      aria-hidden="true"
      data-lw="briefing-room"
      className="relative size-full overflow-hidden"
    >
      <div ref={surface} className="absolute inset-0">
        {people.length > 0 && (
          <Canvas
            frameloop={visible ? "demand" : "never"}
            dpr={[1, 1.5]}
            gl={{ antialias: true }}
            camera={{ fov: 21, near: 0.1, far: 26 }}
          >
            <Stage
              occupants={people}
              activeKey={activeKey}
              {...(onPick && { onPick })}
              reduced={reduced}
              visible={visible}
            />
          </Canvas>
        )}
      </div>
    </div>
  );
}
