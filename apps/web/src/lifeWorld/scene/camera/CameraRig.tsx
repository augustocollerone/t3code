import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { PerspectiveCamera } from "three";
import type { Camera } from "three";
import { KINDS } from "../buildingKinds";
import type { CityLayout } from "../city/cityLayout";
import { overviewFrame, overviewLimits } from "../city/cityLayout";
import { badgeAnchorHeight } from "../city/stack";
import { recordFrame } from "../perf/perf";
import { useReducedMotion, useRuntime, useSceneApi } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { measureHud, type SceneRuntime } from "../state/runtime";
import type { SceneMode, SceneState, SceneStore } from "../state/store";
import {
  applyZoom,
  clamp,
  clampTarget,
  copyPose,
  dampPose,
  orbitPosition,
  panOffset,
} from "./cameraMath";
import type { OrbitPose, Vec3Like } from "./cameraMath";
import { FOCUS_SPAN, INTERIOR_LIMITS, interiorPose } from "./poses";
import type { FrameTarget } from "./poses";

/** exp(-4.6) ≈ 1 %: a fly settles in about 1 s. */
export const FLY_LAMBDA = 4.6;
const ORBIT_SPEED = 1.7;
const PITCH_SPEED = 1.1;
const PAN_SPEED = 0.42;

interface Rig {
  init: boolean;
  mode: SceneMode;
  key: string;
  cur: OrbitPose;
  goal: OrbitPose;
  saved: OrbitPose;
  base: OrbitPose;
  close: OrbitPose;
  /** The user moved the overview camera: stop reframing it when the pane or floors change. */
  moved: boolean;
  sig: number;
  anchors: Record<string, number>;
  off: { yaw: number; pitch: number; dist: number };
  pos: Vec3Like;
  pan: Vec3Like;
}

/** What the camera frames: the host's focus on the active floor, else the whole floor. */
function frameTarget(s: SceneState): FrameTarget | null {
  const plan = s.buildingId ? s.plans[s.buildingId] : undefined;
  const focus = s.host.focus;
  if (!plan || !focus) return null;
  if (focus.kind === "group") {
    const room = plan.floors[s.floor]?.rooms.find(({ groupId }) => groupId === focus.groupId);
    if (!room) return null;
    return {
      x: room.center[0],
      z: room.center[2],
      halfW: room.width / 2 + 0.7,
      halfD: room.depth / 2 + 0.6,
    };
  }
  const seat = plan.seats[focus.kind === "pet" ? focus.parentKey : focus.key];
  if (!seat || seat.floor !== s.floor) return null;
  return { x: seat.position[0], z: seat.position[2], ...FOCUS_SPAN };
}

function stepRig(
  rig: Rig,
  store: SceneStore,
  runtime: SceneRuntime,
  layout: CityLayout,
  camera: Camera,
  width: number,
  height: number,
  delta: number,
  reduced: boolean,
) {
  recordFrame(delta);
  measureHud(runtime, `${width}x${height}`);
  const dt = Math.min(delta, 0.1);
  const s = store.getState();
  const a = runtime.analog;
  const impZoom = a.zoomImpulse;
  const impYaw = a.orbitImpulseX;
  const impPitch = a.orbitImpulseY;
  a.zoomImpulse = a.orbitImpulseX = a.orbitImpulseY = 0;

  const building = s.buildingId ? indexModel(s.model).buildings.get(s.buildingId) : undefined;
  const slot = building ? layout.slots[building.id] : undefined;
  const mode: SceneMode = s.mode === "interior" && building && slot ? "interior" : "overview";
  const key = mode === "interior" ? `${s.buildingId}:${s.floor}` : "";

  const fov = camera instanceof PerspectiveCamera ? camera.fov : 40;
  const view = { width, height, fov };
  const frame = (out: OrbitPose, target: FrameTarget | null = null) => {
    if (!building || !slot) return;
    const o = rig.off;
    const offset = KINDS[building.kind].interiorOffset;
    const floor = s.plans[building.id]?.floors[s.floor];
    const rooms = floor?.rooms ?? [];
    const backRow = !rooms.length && floor?.desks.some((d) => d.agentKey && d.cell.row === 0);
    const signs = rooms.map((r) => ({ x: r.center[0], z: r.center[2] - r.depth / 2 + 0.25 }));
    interiorPose(
      slot,
      building.kind,
      offset,
      s.floor,
      target,
      o.yaw,
      o.pitch,
      view,
      out,
      signs,
      runtime.safeArea && backRow && !target
        ? { ...runtime.safeArea, top: runtime.safeArea.top + Math.min(height * 0.095, 106) }
        : runtime.safeArea,
    );
  };

  let floors = 0;
  for (const b of s.model.buildings) floors += s.plans[b.id]?.floors.length ?? 1;
  const sig = width + height * 1e4 + floors * 1e8;
  const reframe = () => {
    rig.sig = sig;
    for (const b of s.model.buildings)
      rig.anchors[b.id] = badgeAnchorHeight(b.kind, s.plans[b.id]?.floors.length ?? 1);
    overviewFrame(layout, rig.anchors, view, rig.saved);
  };

  if (!rig.init) {
    rig.init = true;
    reframe();
    copyPose(rig.saved, rig.goal);
    if (mode === "interior") frame(rig.goal);
    copyPose(rig.goal, rig.cur);
    rig.mode = mode;
    rig.key = key;
  } else if (mode !== rig.mode || key !== rig.key) {
    if (mode === "interior" && rig.mode === "overview") copyPose(rig.goal, rig.saved);
    if (mode === "overview") copyPose(rig.saved, rig.goal);
    rig.off.yaw = 0;
    rig.off.pitch = 0;
    rig.off.dist = 1;
    rig.mode = mode;
    rig.key = key;
  }

  if (!rig.moved && sig !== rig.sig) {
    reframe();
    if (mode === "overview") copyPose(rig.saved, rig.goal);
  }

  const g = rig.goal;
  if (mode === "overview") {
    if (a.orbitX || a.orbitY || a.zoom || a.panX || a.panY || impZoom || impYaw || impPitch)
      rig.moved = true;
    const limits = overviewLimits(layout);
    g.yaw -= a.orbitX * ORBIT_SPEED * dt + impYaw;
    g.pitch = clamp(
      g.pitch - (a.orbitY * PITCH_SPEED * dt + impPitch),
      limits.minPitch,
      limits.maxPitch,
    );
    g.dist = applyZoom(g.dist, a.zoom, impZoom, dt, limits.minDist, limits.maxDist);
    if (a.panX !== 0 || a.panY !== 0) {
      panOffset(rig.cur.yaw, a.panX, a.panY, PAN_SPEED * g.dist * dt, rig.pan);
      g.tx += rig.pan.x;
      g.tz += rig.pan.z;
      clampTarget(g, limits.bounds);
    }
  } else if (building && slot) {
    const o = rig.off;
    const lim = INTERIOR_LIMITS;
    o.yaw = clamp(o.yaw - (a.orbitX * ORBIT_SPEED * 0.6 * dt + impYaw), -lim.yaw, lim.yaw);
    o.pitch = clamp(
      o.pitch - (a.orbitY * PITCH_SPEED * 0.6 * dt + impPitch),
      lim.pitchMin,
      lim.pitchMax,
    );
    o.dist = applyZoom(o.dist, a.zoom, impZoom, dt, lim.distMin, lim.distMax);
    frame(rig.base);
    copyPose(rig.base, g);
    // Opening chat changes the viewport already. Centre on its subject only when
    // the user zooms in, so the other seats stay reachable at the default zoom.
    const target = o.dist < 1 ? frameTarget(s) : null;
    if (target) {
      frame(rig.close, target);
      const mix = (1 - o.dist) / (1 - lim.distMin);
      g.tx += (rig.close.tx - g.tx) * mix;
      g.ty += (rig.close.ty - g.ty) * mix;
      g.tz += (rig.close.tz - g.tz) * mix;
      g.pitch += (rig.close.pitch - g.pitch) * mix;
    }
    g.dist = rig.base.dist * o.dist;
  }

  if (reduced) copyPose(g, rig.cur);
  else dampPose(rig.cur, g, FLY_LAMBDA, dt);
  orbitPosition(rig.cur, rig.pos);
  camera.position.set(rig.pos.x, rig.pos.y, rig.pos.z);
  camera.lookAt(rig.cur.tx, rig.cur.ty, rig.cur.tz);
}

const pose = (): OrbitPose => ({ tx: 0, ty: 0, tz: 0, yaw: 0, pitch: 0.7, dist: 60 });

/**
 * Orbit rig. Reads `runtime.analog` and the store in its frame callback, never through React.
 * Overview: pan, orbit and zoom with clamps. Interior: the whole active floor framed for the pane,
 * or the host's focus and its neighbours; orbit and zoom within limits, no pan.
 */
export function CameraRig({ layout }: { layout: CityLayout }) {
  const reduced = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const store = useSceneApi();
  const runtime = useRuntime();
  const rig = useRef<Rig>({
    init: false,
    mode: "overview",
    key: "",
    cur: pose(),
    goal: pose(),
    saved: pose(),
    base: pose(),
    close: pose(),
    moved: false,
    sig: -1,
    anchors: {},
    off: { yaw: 0, pitch: 0, dist: 1 },
    pos: { x: 0, y: 0, z: 0 },
    pan: { x: 0, y: 0, z: 0 },
  });
  useFrame(({ size }, delta) =>
    stepRig(rig.current, store, runtime, layout, camera, size.width, size.height, delta, reduced),
  );
  return null;
}
