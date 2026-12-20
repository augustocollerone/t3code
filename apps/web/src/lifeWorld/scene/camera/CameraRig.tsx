import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { PerspectiveCamera } from "three";
import type { Camera } from "three";
import type { FocusTarget } from "../../model";
import { KINDS } from "../buildingKinds";
import type { CityLayout } from "../city/cityLayout";
import { overviewLimits, overviewPose } from "../city/cityLayout";
import { recordFrame } from "../perf/perf";
import { useRuntime, useSceneApi } from "../state/context";
import { indexModel } from "../state/modelIndex";
import type { SceneRuntime } from "../state/runtime";
import { findRoom, focusTargetFor, targetFloor } from "../state/store";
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
import { CURSOR_FRAME, FOCUS_FRAME, INTERIOR_LIMITS, interiorPose } from "./poses";
import type { FramePoint } from "./poses";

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
  view: OrbitPose;
  off: { yaw: number; pitch: number; dist: number };
  pos: Vec3Like;
  pan: Vec3Like;
}

function sameFocus(a: FocusTarget | null, b: FocusTarget | null): boolean {
  if (!a || !b) return false;
  if (a.kind === "group" || b.kind === "group") {
    return (
      a.kind === "group" &&
      b.kind === "group" &&
      a.groupId === b.groupId &&
      a.buildingId === b.buildingId
    );
  }
  return a.kind === b.kind && a.key === b.key;
}

/** The point to lean towards: the confirmed focus closer, the cursor a little. */
function framePoint(s: SceneState): FramePoint | null {
  const plan = s.buildingId ? s.plans[s.buildingId] : undefined;
  if (!plan || !s.target || targetFloor(plan, s.target) !== s.floor) return null;
  let x: number;
  let z: number;
  if (s.target.kind === "room") {
    const room = findRoom(plan, s.target.roomId);
    if (!room) return null;
    [x, , z] = room.center;
  } else {
    const seat = plan.seats[s.target.kind === "agent" ? s.target.key : s.target.parentKey];
    if (!seat) return null;
    [x, , z] = seat.position;
  }
  const focused = sameFocus(s.host.focus, focusTargetFor(s, s.target));
  return { x, z, ...(focused ? FOCUS_FRAME : CURSOR_FRAME) };
}

function stepRig(
  rig: Rig,
  store: SceneStore,
  runtime: SceneRuntime,
  layout: CityLayout,
  camera: Camera,
  delta: number,
) {
  recordFrame(delta);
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

  if (!rig.init) {
    rig.init = true;
    copyPose(overviewPose(layout), rig.saved);
    copyPose(rig.saved, rig.goal);
    if (mode === "interior" && building && slot)
      interiorPose(slot, KINDS[building.kind], s.floor, framePoint(s), rig.goal);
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

  const g = rig.goal;
  if (mode === "overview") {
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
    interiorPose(slot, KINDS[building.kind], s.floor, framePoint(s), rig.base);
    g.tx = rig.base.tx;
    g.ty = rig.base.ty;
    g.tz = rig.base.tz;
    g.yaw = rig.base.yaw + o.yaw;
    g.pitch = clamp(rig.base.pitch + o.pitch, 0.05, 1.4);
    g.dist = rig.base.dist * o.dist;
  }

  dampPose(rig.cur, g, FLY_LAMBDA, dt);
  // A narrow pane loses horizontal field of view: back off so the floor still fits.
  const aspect = camera instanceof PerspectiveCamera ? camera.aspect : 16 / 9;
  copyPose(rig.cur, rig.view);
  rig.view.dist *= clamp(1.7 / aspect, 1, 2.2) ** 0.85;
  orbitPosition(rig.view, rig.pos);
  camera.position.set(rig.pos.x, rig.pos.y, rig.pos.z);
  camera.lookAt(rig.cur.tx, rig.cur.ty, rig.cur.tz);
}

const pose = (): OrbitPose => ({ tx: 0, ty: 0, tz: 0, yaw: 0, pitch: 0.7, dist: 60 });

/**
 * Orbit rig. Reads `runtime.analog` and the store in its frame callback, never through React.
 * Overview: pan, orbit and zoom with clamps. Interior: a damped fly to the active floor, leaning
 * towards the cursor, closer for the host's focus; small orbit and zoom range, no pan.
 */
export function CameraRig({ layout }: { layout: CityLayout }) {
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
    view: pose(),
    off: { yaw: 0, pitch: 0, dist: 1 },
    pos: { x: 0, y: 0, z: 0 },
    pan: { x: 0, y: 0, z: 0 },
  });
  useFrame((_, delta) => stepRig(rig.current, store, runtime, layout, camera, delta));
  return null;
}
