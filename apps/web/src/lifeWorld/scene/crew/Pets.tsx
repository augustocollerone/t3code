import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { CanvasTexture, MathUtils, SRGBColorSpace, Vector3 } from "three";
import type { Camera, Group, Sprite } from "three";
import type { AgentStatus, WorldAgent } from "../../model";
import { deskPetAnchors, tablePetAnchors } from "../../layout";
import type { PlanRoom, PlanSeat, Vec3 } from "../../layout";
import { useSceneApi } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { COMPANY_STYLE } from "../status";
import { PET_MODEL } from "./agentModel";
import { identityHash } from "./identity";
import { createPet } from "./pet";
import type { AgentAsset } from "./robot";

/** Anchors sit on the desk surface; the GLB hovers above its own origin. */
const MOORING_LIFT = 0.012;

export interface PetPlacement {
  readonly parentKey: string;
  readonly key: string;
  readonly status: AgentStatus;
  readonly trim: string;
  readonly position: Vec3;
  readonly yaw: number;
}

export interface PetOverflow {
  readonly parentKey: string;
  readonly more: number;
  readonly position: Vec3;
}

/** Pets on a desk (up to five) or at the table edge in front of a room seat (up to three). */
export function placePets(
  agent: WorldAgent,
  seat: PlanSeat,
  room: PlanRoom | null,
): { pets: PetPlacement[]; overflow: PetOverflow | null } {
  const anchors = room ? tablePetAnchors(seat, room) : deskPetAnchors(seat);
  const shown = agent.pets.slice(0, anchors.length);
  const pets = shown.map((pet, i) => ({
    parentKey: agent.key,
    key: pet.key,
    status: pet.status,
    trim: COMPANY_STYLE[pet.company].color,
    position: anchors[i]!,
    yaw: seat.yaw,
  }));
  const more = agent.petCount - shown.length;
  const last = anchors[Math.max(0, Math.min(shown.length, anchors.length) - 1)];
  return {
    pets,
    overflow: more > 0 && last ? { parentKey: agent.key, more, position: last } : null,
  };
}

interface PetMotion {
  pet: ReturnType<typeof createPet> | null;
  brightness: number;
}

function stepPet(
  m: PetMotion,
  p: PetPlacement,
  fx: BuildingFx,
  dim: boolean,
  phase: number,
  time: number,
  dt: number,
): void {
  const pet = m.pet;
  if (!pet) return;
  pet.model.visible = fx.cut > 0.6;
  if (!pet.model.visible) return;
  m.brightness = MathUtils.damp(m.brightness, dim ? 0.45 : 1, 6, dt);
  const t = time + phase;
  pet.update(dt, t, m.brightness);
  const hop = p.status === "working" ? Math.max(0, Math.sin(t * 5)) ** 2 : 0;
  const shake = p.status === "blocked" ? Math.sin(t * 35) * 0.012 : 0;
  const glance =
    p.status === "needs_review" ? Math.min(1, 2 * Math.max(0, Math.cos(t * 1.4)) ** 3) : 0;
  const front = p.yaw + Math.sin(t * 0.9) * 0.16;
  pet.model.position.set(
    p.position[0] + shake,
    p.position[1] + MOORING_LIFT + 0.05 * hop,
    p.position[2],
  );
  pet.model.rotation.set(-0.1 - glance * 0.2, front - glance * 0.8 + 0.3 * hop, shake * 4, "YXZ");
}

function Pet({ placement, dim, fx }: { placement: PetPlacement; dim: boolean; fx: BuildingFx }) {
  const asset = useGLTF(PET_MODEL, false) as unknown as AgentAsset;
  const store = useSceneApi();
  const group = useRef<Group>(null);
  const motion = useRef<PetMotion>({ pet: null, brightness: 1 });
  const seed = identityHash(placement.key);
  const { status, trim } = placement;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the pet's skinned clone and mixer in the three.js scene
  useEffect(() => {
    const pet = createPet(asset, status, trim, (seed % 97) / 97);
    group.current?.add(pet.model);
    motion.current.pet = pet;
    return () => {
      pet.model.removeFromParent();
      pet.dispose();
      motion.current.pet = null;
    };
  }, [asset, status, trim, seed]);
  const phase = ((seed % 256) * Math.PI) / 128;
  useFrame(({ clock }, delta) =>
    stepPet(motion.current, placement, fx, dim, phase, clock.elapsedTime, Math.min(delta, 0.1)),
  );
  const target = { kind: "pet", key: placement.key, parentKey: placement.parentKey } as const;
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    store.getState().hoverTarget(target);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 6) store.getState().activate(target);
  };
  const [x, y, z] = placement.position;
  return (
    <>
      <group ref={group} />
      <mesh position={[x, y + 0.12, z]} visible={false} onPointerOver={over} onClick={click}>
        <sphereGeometry args={[0.13, 8, 6]} />
      </mesh>
    </>
  );
}

const scratch = new Vector3();

function overflowTexture(more: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 144;
  canvas.height = 92;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0b1426";
  ctx.fillRect(0, 0, 144, 92);
  ctx.strokeStyle = ctx.fillStyle = "#e4f4ff";
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 138, 86);
  ctx.font = "bold 64px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(`+${more}`, 72, 68, 128);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function sizeOverflow(s: Sprite | null, fx: BuildingFx, camera: Camera, viewHeight: number): void {
  if (!s) return;
  s.visible = fx.cut > 0.8;
  const unit = 2 / (viewHeight * camera.projectionMatrix.elements[5]!);
  const width = Math.max(35 * unit * camera.position.distanceTo(s.getWorldPosition(scratch)), 0.13);
  s.scale.set(width, (width * 92) / 144, 1);
}

function Overflow({ overflow, fx }: { overflow: PetOverflow; fx: BuildingFx }) {
  const ref = useRef<Sprite>(null);
  const map = overflowTexture(overflow.more);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the "+N" canvas texture on the GPU
  useEffect(() => () => map.dispose(), [map]);
  useFrame(({ camera, size }) => sizeOverflow(ref.current, fx, camera, size.height));
  const [x, y, z] = overflow.position;
  return (
    <sprite ref={ref} position={[x + 0.2, y + 0.22, z]} renderOrder={95}>
      <spriteMaterial map={map} toneMapped={false} depthWrite={false} transparent />
    </sprite>
  );
}

/** Desk pets of the active floor: one hovering mini-bot per identified running sub-agent. */
export function Pets({
  pets,
  overflow,
  focusedKey,
  fx,
}: {
  pets: ReadonlyArray<PetPlacement>;
  overflow: ReadonlyArray<PetOverflow>;
  focusedKey: string | null;
  fx: BuildingFx;
}) {
  return (
    <group name="Desk_Pets">
      {pets.map((p) => (
        <Pet
          key={p.key}
          placement={p}
          dim={focusedKey !== null && focusedKey !== p.parentKey && focusedKey !== p.key}
          fx={fx}
        />
      ))}
      {overflow.map((o) => (
        <Overflow key={o.parentKey} overflow={o} fx={fx} />
      ))}
    </group>
  );
}
