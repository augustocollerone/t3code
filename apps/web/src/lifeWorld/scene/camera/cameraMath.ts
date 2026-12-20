/**
 * Pure orbit camera math. Callers pass `out` objects so the per-frame path allocates nothing.
 * yaw 0 puts the camera on +Z looking at -Z; pitch is the elevation above the ground plane.
 * orbitX > 0 yaws the view right (yaw decreases), orbitY > 0 pitches it up, zoom > 0 zooms in.
 */

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface OrbitPose {
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  dist: number;
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const clamp = (n: number, min: number, max: number): number =>
  Math.min(Math.max(n, min), max);

/** Frame-rate independent exponential damping. `lambda` is the decay rate per second. */
export function damp(current: number, goal: number, lambda: number, dt: number): number {
  return goal + (current - goal) * Math.exp(-lambda * dt);
}

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const TAU = Math.PI * 2;
  let r = a % TAU;
  if (r <= -Math.PI) r += TAU;
  else if (r > Math.PI) r -= TAU;
  return r;
}

/** Damps along the shortest arc. The result is not wrapped, so it stays continuous. */
export function dampAngle(current: number, goal: number, lambda: number, dt: number): number {
  return current + wrapAngle(goal - current) * (1 - Math.exp(-lambda * dt));
}

export function orbitPosition(pose: OrbitPose, out: Vec3Like): Vec3Like {
  const cp = Math.cos(pose.pitch);
  out.x = pose.tx + pose.dist * cp * Math.sin(pose.yaw);
  out.y = pose.ty + pose.dist * Math.sin(pose.pitch);
  out.z = pose.tz + pose.dist * cp * Math.cos(pose.yaw);
  return out;
}

/** Camera-relative ground pan: +panX to the camera's right, +panY away from the camera. */
export function panOffset(
  yaw: number,
  panX: number,
  panY: number,
  amount: number,
  out: Vec3Like,
): Vec3Like {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  out.x = (c * panX - s * panY) * amount;
  out.y = 0;
  out.z = (-s * panX - c * panY) * amount;
  return out;
}

/** Multiplicative zoom: held rate per second plus one-shot wheel notches, clamped. */
export function applyZoom(
  dist: number,
  rate: number,
  impulse: number,
  dt: number,
  min: number,
  max: number,
  rateSpeed = 1.4,
  notchStep = 0.12,
): number {
  return clamp(dist * Math.exp(-(rate * rateSpeed * dt + impulse * notchStep)), min, max);
}

export function clampTarget(pose: OrbitPose, b: Bounds2D): void {
  pose.tx = clamp(pose.tx, b.minX, b.maxX);
  pose.tz = clamp(pose.tz, b.minZ, b.maxZ);
}

export function copyPose(from: OrbitPose, to: OrbitPose): OrbitPose {
  to.tx = from.tx;
  to.ty = from.ty;
  to.tz = from.tz;
  to.yaw = from.yaw;
  to.pitch = from.pitch;
  to.dist = from.dist;
  return to;
}

/** Damps every component towards `goal`. Returns the largest remaining delta in metres. */
export function dampPose(cur: OrbitPose, goal: OrbitPose, lambda: number, dt: number): number {
  cur.tx = damp(cur.tx, goal.tx, lambda, dt);
  cur.ty = damp(cur.ty, goal.ty, lambda, dt);
  cur.tz = damp(cur.tz, goal.tz, lambda, dt);
  cur.yaw = dampAngle(cur.yaw, goal.yaw, lambda, dt);
  cur.pitch = damp(cur.pitch, goal.pitch, lambda, dt);
  cur.dist = damp(cur.dist, goal.dist, lambda, dt);
  return Math.max(
    Math.abs(cur.tx - goal.tx),
    Math.abs(cur.ty - goal.ty),
    Math.abs(cur.tz - goal.tz),
    Math.abs(wrapAngle(cur.yaw - goal.yaw)) * cur.dist,
    Math.abs(cur.pitch - goal.pitch) * cur.dist,
    Math.abs(cur.dist - goal.dist),
  );
}
