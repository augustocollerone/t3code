import { Grid } from "@react-three/drei";
import { useReducedMotion } from "../state/context";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import { BufferGeometry, Float32BufferAttribute, Object3D } from "three";
import type { InstancedMesh, Mesh } from "three";
import type { WorldModel } from "../../model";
import { KINDS } from "../buildingKinds";
import type { CityLayout } from "./cityLayout";
import { CITY_COLOR } from "./colors";

const ROAD_W = 2.6;
const PACKETS = 3;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function placeSkyline(mesh: InstancedMesh, count: number, radius: number, cz: number): void {
  const rnd = mulberry32(7);
  const o = new Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd() * 0.05;
    const r = radius + 26 + rnd() * 40;
    const h = 5 + rnd() ** 2 * 26;
    const w = 4 + rnd() * 7;
    o.position.set(Math.sin(a) * r, h / 2, Math.cos(a) * r + cz);
    o.rotation.set(0, a + rnd() * 0.4, 0);
    o.scale.set(w, h, 4 + rnd() * 6);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function Skyline({ radius, cz }: { radius: number; cz: number }) {
  const ref = useRef<InstancedMesh>(null);
  const count = 90;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes instance matrices of the three.js skyline mesh
  useLayoutEffect(() => {
    if (ref.current) placeSkyline(ref.current, count, radius, cz);
  }, [radius, cz]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry />
      <meshStandardMaterial color={CITY_COLOR.skyline} roughness={0.9} />
    </instancedMesh>
  );
}

interface Spur {
  readonly id: string;
  readonly x: number;
  readonly front: number;
  readonly roadZ: number;
  readonly accent: string;
}

function spursOf(model: WorldModel, layout: CityLayout): Spur[] {
  return model.buildings.flatMap((b) => {
    const slot = layout.slots[b.id];
    const road = slot ? layout.roads[slot.row] : undefined;
    if (!slot || !road) return [];
    const kind = KINDS[b.kind];
    return [
      { id: b.id, x: slot.x, front: slot.z + kind.pad[1] / 2, roadZ: road.z, accent: kind.accent },
    ];
  });
}

function lineGeometry(layout: CityLayout, spurs: ReadonlyArray<Spur>) {
  const b: number[] = [];
  const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } = layout.bounds;
  const seg = (out: number[], y: number, ax: number, az: number, bx: number, bz: number) =>
    out.push(ax, y, az, bx, y, bz);
  seg(b, 0.03, x0, z0, x1, z0);
  seg(b, 0.03, x1, z0, x1, z1);
  seg(b, 0.03, x1, z1, x0, z1);
  seg(b, 0.03, x0, z1, x0, z0);
  for (let x = x0; x <= x1; x += 6) {
    seg(b, 0.03, x, z0, x, z0 + 0.8);
    seg(b, 0.03, x, z1, x, z1 - 0.8);
  }
  for (let z = z0; z <= z1; z += 6) {
    seg(b, 0.03, x0, z, x0 + 0.8, z);
    seg(b, 0.03, x1, z, x1 - 0.8, z);
  }
  const r: number[] = [];
  for (const road of layout.roads) {
    seg(r, 0.05, road.x0, road.z - ROAD_W / 2, road.x1, road.z - ROAD_W / 2);
    seg(r, 0.05, road.x0, road.z + ROAD_W / 2, road.x1, road.z + ROAD_W / 2);
  }
  for (const s of spurs) {
    if (s.front >= s.roadZ - ROAD_W / 2) continue;
    seg(r, 0.05, s.x - ROAD_W / 2 + 0.4, s.front, s.x - ROAD_W / 2 + 0.4, s.roadZ - ROAD_W / 2);
    seg(r, 0.05, s.x + ROAD_W / 2 - 0.4, s.front, s.x + ROAD_W / 2 - 0.4, s.roadZ - ROAD_W / 2);
  }
  const mk = (arr: number[]) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(arr, 3));
    return g;
  };
  return { boundary: mk(b), roadEdges: mk(r) };
}

function Lines({ layout, spurs }: { layout: CityLayout; spurs: ReadonlyArray<Spur> }) {
  const { boundary, roadEdges } = lineGeometry(layout, spurs);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the line geometry buffers on the GPU
  useEffect(
    () => () => {
      boundary.dispose();
      roadEdges.dispose();
    },
    [boundary, roadEdges],
  );
  return (
    <>
      <lineSegments geometry={boundary}>
        <lineBasicMaterial color={CITY_COLOR.boundary} transparent opacity={0.8} />
      </lineSegments>
      <lineSegments geometry={roadEdges}>
        <lineBasicMaterial color={CITY_COLOR.roadEdge} />
      </lineSegments>
    </>
  );
}

function movePackets(
  meshes: ReadonlyArray<Mesh | null>,
  spurs: ReadonlyArray<Spur>,
  active: ReadonlySet<string>,
  t: number,
): void {
  spurs.forEach((p, bi) => {
    const a = Math.abs(p.x);
    const b = Math.max(p.roadZ - p.front, 0);
    const total = Math.max(a + b, 1);
    for (let k = 0; k < PACKETS; k++) {
      const m = meshes[bi * PACKETS + k];
      if (!m) continue;
      m.visible = active.has(p.id);
      if (!m.visible) continue;
      const d = (((t * 6) / total + k / PACKETS) % 1) * total;
      if (d < a) m.position.set(Math.sign(p.x) * d, 0.25, p.roadZ);
      else m.position.set(p.x, 0.25, p.roadZ - (d - a));
    }
  });
}

/** Packets travel plaza → road → building while that building has a working agent. */
function DataFlow({ spurs, active }: { spurs: ReadonlyArray<Spur>; active: ReadonlySet<string> }) {
  const meshes = useRef<Array<Mesh | null>>([]);
  const reduced = useReducedMotion();
  useFrame((state) =>
    movePackets(meshes.current, spurs, active, reduced ? 0 : state.clock.elapsedTime),
  );
  return (
    <group>
      {spurs.flatMap((s, bi) =>
        Array.from({ length: PACKETS }, (_, k) => (
          <mesh
            key={`${s.id}${k}`}
            ref={(m) => {
              meshes.current[bi * PACKETS + k] = m;
            }}
            visible={false}
          >
            <boxGeometry args={[0.32, 0.12, 0.32]} />
            <meshBasicMaterial color={s.accent} toneMapped={false} />
          </mesh>
        )),
      )}
    </group>
  );
}

export function Ground({ model, layout }: { model: WorldModel; layout: CityLayout }) {
  const spurs = spursOf(model, layout);
  const active = new Set(
    model.buildings.filter((b) => b.agents.some((a) => a.status === "working")).map((b) => b.id),
  );
  const { bounds } = layout;
  return (
    <group name="Campus_Ground">
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color={CITY_COLOR.ground} roughness={1} />
      </mesh>
      <Grid
        position={[0, 0.005, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#121b26"
        sectionSize={6}
        sectionThickness={0.9}
        sectionColor="#1b2938"
        fadeDistance={110 * Math.max(1, layout.radius / 36)}
        fadeStrength={1.6}
        infiniteGrid
      />
      {layout.roads.map((road) => (
        <mesh key={road.z} position={[(road.x0 + road.x1) / 2, 0.02, road.z]} receiveShadow>
          <boxGeometry args={[road.x1 - road.x0, 0.04, ROAD_W]} />
          <meshStandardMaterial color={CITY_COLOR.road} roughness={0.9} />
        </mesh>
      ))}
      {spurs.map((s) => {
        const len = s.roadZ - ROAD_W / 2 - s.front;
        if (len <= 0) return null;
        return (
          <mesh key={s.id} position={[s.x, 0.02, s.front + len / 2]} receiveShadow>
            <boxGeometry args={[ROAD_W - 0.8, 0.04, len]} />
            <meshStandardMaterial color={CITY_COLOR.road} roughness={0.9} />
          </mesh>
        );
      })}
      {layout.roads.map((road) => (
        <group key={`plaza${road.z}`} position={[0, 0, road.z]}>
          <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[3.4, 48]} />
            <meshStandardMaterial color={CITY_COLOR.plaza} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.3, 3.42, 64]} />
            <meshBasicMaterial color={CITY_COLOR.plazaRing} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Lines layout={layout} spurs={spurs} />
      <DataFlow spurs={spurs} active={active} />
      <Skyline radius={layout.radius} cz={(bounds.minZ + bounds.maxZ) / 2} />
    </group>
  );
}
