/**
 * Status cues around a robot, legible without colour: a camera-facing geometric beacon beside
 * the helmet (chevrons, target, diamond, dash), a soft wash of light on the desk and a blob
 * contact shadow on the floor. Geometry and textures are shared by every robot.
 */
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Path,
  PlaneGeometry,
  RGBAFormat,
  RingGeometry,
  Shape,
  ShapeGeometry,
} from "three";
import type { BufferGeometry, Camera } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DESK_HEIGHT, DESK_REACH } from "../../layout";
import { ACTIVITIES, ACTIVITY_COLOR } from "./agentModel";
import type { Activity, Pose } from "./agentModel";
const TAU = Math.PI * 2;

function chevrons() {
  const one = (x: number) => {
    const s = new Shape();
    s.moveTo(x - 0.05, 0.08);
    s.lineTo(x + 0.03, 0);
    s.lineTo(x - 0.05, -0.08);
    s.lineTo(x - 0.012, -0.08);
    s.lineTo(x + 0.068, 0);
    s.lineTo(x - 0.012, 0.08);
    return s;
  };
  return new ShapeGeometry([one(-0.05), one(0.05)]);
}

function diamond() {
  const s = new Shape();
  s.moveTo(0, 0.18);
  s.lineTo(0.18, 0);
  s.lineTo(0, -0.18);
  s.lineTo(-0.18, 0);
  const bar = new Path();
  bar.moveTo(-0.02, 0.095);
  bar.lineTo(-0.02, -0.025);
  bar.lineTo(0.02, -0.025);
  bar.lineTo(0.02, 0.095);
  const dot = new Path();
  dot.moveTo(-0.02, -0.055);
  dot.lineTo(-0.02, -0.095);
  dot.lineTo(0.02, -0.095);
  dot.lineTo(0.02, -0.055);
  s.holes.push(bar, dot);
  return new ShapeGeometry(s);
}

/** Idle: a pause glyph, the same size class as the other beacons. */
function pause() {
  const bar = (x: number) => new PlaneGeometry(0.06, 0.2).translate(x, 0, 0);
  return mergeGeometries([bar(-0.058), bar(0.058)]);
}

function target() {
  const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
  return mergeGeometries([
    flat(new RingGeometry(0.125, 0.16, 40)),
    flat(new CircleGeometry(0.052, 24)),
  ]);
}

/** Soft radial falloff. `alphaMap` reads the green channel, so every channel carries it. */
function radial(size: number, power: number) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      data.fill(
        Math.round(255 * Math.max(0, 1 - d) ** power),
        (y * size + x) * 4,
        (y * size + x) * 4 + 4,
      );
    }
  }
  const map = new DataTexture(data, size, size, RGBAFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

function makeShared() {
  const glow = radial(64, 1.6);
  return {
    shapes: { working: chevrons(), review: target(), blocked: diamond(), idle: pause() },
    beacons: Object.fromEntries(
      ACTIVITIES.map((a) => [
        a,
        new MeshBasicMaterial({
          color: ACTIVITY_COLOR[a],
          toneMapped: false,
          transparent: true,
          opacity: a === "idle" ? 0.85 : 1,
          depthTest: false,
          depthWrite: false,
        }),
      ]),
    ) as Record<Activity, MeshBasicMaterial>,
    plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    glow,
    shadow: new MeshBasicMaterial({
      color: "#000000",
      alphaMap: glow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  };
}

let shared: ReturnType<typeof makeShared> | undefined;

/** Size (m) and peak opacity of the desk wash per activity. */
const WASH: Record<Activity, readonly [number, number, number]> = {
  working: [0.62, 0.3, 0.16],
  review: [0.75, 0.38, 0.18],
  blocked: [0.82, 0.42, 0.18],
  idle: [0.42, 0.2, 0.08],
};
const colors = Object.fromEntries(
  ACTIVITIES.map((a) => [a, new Color(ACTIVITY_COLOR[a])]),
) as Record<Activity, Color>;
const blend = new Color();

/** Blended signal colour of a pose. */
export function signalColor(p: Pose, out: Color): Color {
  out.setScalar(0);
  for (const a of ACTIVITIES) out.add(blend.copy(colors[a]).multiplyScalar(p[a]));
  return out;
}

export function createStatusFx(sit: boolean, headHeight: number) {
  const s = (shared ??= makeShared());
  /** Children of the robot rig (already turned by the slot yaw). */
  const local = new Group();
  /** Camera-facing beacons, in slot space. */
  const beacon = new Group();
  const marks = ACTIVITIES.map((a) => {
    const m = new Mesh(s.shapes[a], s.beacons[a]);
    m.renderOrder = 90;
    m.frustumCulled = false;
    beacon.add(m);
    return m;
  });
  const washMaterial = new MeshBasicMaterial({
    alphaMap: s.glow,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const wash = new Mesh(s.plane, washMaterial);
  wash.position.set(0, DESK_HEIGHT + 0.034, DESK_REACH + 0.2);
  const shadow = new Mesh(s.plane, s.shadow);
  // Seated: the chair and the legs. Standing: the two feet.
  shadow.scale.set(sit ? 0.86 : 0.62, 1, sit ? 0.9 : 0.56);
  shadow.position.set(0, 0.012, sit ? 0.1 : -0.02);
  shadow.renderOrder = 1;
  local.add(wash, shadow);

  function update(camera: Camera, p: Pose, t: number, visible: number) {
    const pulseReview = 0.5 + 0.5 * Math.sin(t * TAU * 0.75);
    const beat = t % 2;
    const flash = beat < 0.14 || (beat > 0.3 && beat < 0.44) ? 1 : 0;
    const sweep = (t * 1.5) % 1;
    beacon.visible = visible > 0.3;
    if (beacon.visible) {
      beacon.quaternion.copy(camera.quaternion);
      // The hunched blocked helmet leans into the beacon: move it out and up.
      beacon.position
        .set(-0.49 - 0.11 * p.blocked, 0.19 + 0.12 * p.blocked, 0)
        .applyQuaternion(beacon.quaternion);
      beacon.position.y += headHeight;
      for (let i = 0; i < marks.length; i++) {
        const mark = marks[i]!;
        const w = p[ACTIVITIES[i]!];
        mark.visible = w > 0.02;
        if (!mark.visible) continue;
        let scale = w;
        if (i === 0) {
          mark.position.x = (sweep - 0.5) * 0.07;
          scale *= 1.35;
        } else if (i === 1) scale *= 0.9 + 0.14 * pulseReview;
        else if (i === 2) scale *= 0.92 + 0.14 * flash;
        mark.scale.setScalar(scale);
      }
    }
    let sx = 0;
    let sz = 0;
    let opacity = 0;
    for (const a of ACTIVITIES) {
      const [w, d, o] = WASH[a];
      sx += p[a] * w;
      sz += p[a] * d;
      opacity += p[a] * o;
    }
    const rhythm =
      p.working * 0.9 +
      p.review * (0.7 + 0.3 * pulseReview) +
      p.blocked * (0.65 + 0.35 * flash) +
      p.idle;
    wash.scale.set(sx * 1.5, 1, sz * 1.9);
    signalColor(p, washMaterial.color);
    washMaterial.opacity = opacity * rhythm * visible;
  }

  return { local, beacon, update, dispose: () => washMaterial.dispose() };
}
