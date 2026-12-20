import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Object3D } from "three";
import type { Group } from "three";
import { useSceneApi } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import { PET_MODEL } from "./agentModel";
import { identityHash } from "./identity";
import { createBatch } from "./batch";
import { crewRaycast } from "./CrewMember";
import type { PetPlacement } from "./pet";

function createPets(model: Object3D, capacity: number) {
  const batch = createBatch(model, capacity * 2, true);
  const transform = new Object3D();
  const live = new Map<string, { pet: PetPlacement; phase: number; leaving: number }>();
  function sync(pets: PetPlacement[]) {
    for (const item of live.values()) if (item.leaving === 0) item.leaving = 1;
    for (const pet of pets) {
      live.set(pet.key, {
        pet,
        phase: ((identityHash(pet.key) % 256) * Math.PI) / 128,
        leaving: 0,
      });
    }
  }
  function draw(time: number, delta: number, reduced: boolean, cut: number) {
    batch.mesh.visible = cut > 0.6;
    let index = 0;
    for (const [key, item] of live) {
      const { pet, phase } = item;
      if (item.leaving > 0) {
        item.leaving -= delta / 0.5;
        if (reduced || item.leaving <= 0 || live.size > capacity * 2) {
          live.delete(key);
          continue;
        }
      }
      const t = reduced ? 0 : time * (pet.status === "idle" ? 1.4 : 3.7) + phase;
      const [x, y, z] = pet.position;
      const wave = Math.sin(item.leaving * Math.PI * 4);
      transform.position.set(
        x,
        y + 0.024 + Math.sin(t) * 0.022 + item.leaving * (1 - item.leaving) * 0.55,
        z,
      );
      transform.rotation.set(-0.32, pet.yaw + Math.sin(t * 0.5) * 0.2, wave * 0.6, "YXZ");
      transform.scale.setScalar(item.leaving || 1);
      transform.updateMatrix();
      batch.mesh.setMatrixAt(index, transform.matrix);
      batch.setStyle(index++, pet.status, pet.company, pet.dim ? 0.32 : 1);
    }
    batch.commit(index);
  }
  return { ...batch, sync, draw };
}

export function Pets({
  pets,
  capacity,
  fx,
  reduced,
}: {
  pets: PetPlacement[];
  capacity: number;
  fx: BuildingFx;
  reduced: boolean;
}) {
  const { scene } = useGLTF(PET_MODEL, false);
  const store = useSceneApi();
  const group = useRef<Group>(null);
  const renderer = useRef<ReturnType<typeof createPets> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the floor's instanced pet mesh
  useLayoutEffect(() => {
    const batch = createPets(scene, capacity);
    group.current!.add(batch.mesh);
    renderer.current = batch;
    return () => {
      batch.mesh.removeFromParent();
      batch.dispose();
      renderer.current = null;
    };
  }, [scene, capacity]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- retain departed instances until their exit motion finishes
  useLayoutEffect(() => renderer.current?.sync(pets), [pets]);
  useFrame(({ clock }, delta) => renderer.current?.draw(clock.elapsedTime, delta, reduced, fx.cut));
  return (
    <group ref={group} name="Desk_Pets">
      {pets.map(({ key, parentKey, position: [x, y, z] }) => {
        const target = { kind: "pet", key, parentKey } as const;
        return (
          <mesh
            key={key}
            name="Pet"
            position={[x, y + 0.13, z]}
            visible={false}
            raycast={crewRaycast}
            onPointerOver={(e) => {
              e.stopPropagation();
              store.getState().hoverTarget(target);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta <= 6) store.getState().activate(target);
            }}
          >
            <sphereGeometry args={[0.116, 8, 6]} />
          </mesh>
        );
      })}
    </group>
  );
}
