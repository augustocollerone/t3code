import type { AgentStatus } from "../../model";
import type { SeatPose } from "../../layout";
import { STATUS_COLOR } from "../status";

export const AGENT_MODEL = "/life-world/models/agent.glb";
export const AGENT_LOD_MODEL = "/life-world/models/agent-lod1.glb";
export const PET_MODEL = "/life-world/models/pet-lod1.glb";

export function robotLevel(selected: boolean, focused: boolean) {
  return selected || focused ? 0 : 1;
}

/** The four baked activity clips, plus the camera-facing `talk` overlay for the focused agent. */
export const ACTIVITIES = ["working", "review", "blocked", "idle"] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const CLIP_STATES = [...ACTIVITIES, "talk"] as const;
export type ClipState = (typeof CLIP_STATES)[number];

export const ACTIVITY_OF: Record<AgentStatus, Activity> = {
  working: "working",
  needs_review: "review",
  blocked: "blocked",
  idle: "idle",
};

export const ACTIVITY_COLOR: Record<Activity, string> = {
  working: STATUS_COLOR.working,
  review: STATUS_COLOR.needs_review,
  blocked: STATUS_COLOR.blocked,
  idle: STATUS_COLOR.idle,
};

export function clipName(state: ClipState, pose: SeatPose): string {
  return `${state}_${pose}`;
}

/** Bones the runtime drives. The clips never key them. */
export const RUNTIME_BONES = {
  waist: "Waist",
  headAim: "HeadAim",
  blink: "Blink",
  head: "Head",
} as const;
export const ACCESSORIES = ["radio", "cap", "fins"] as const;

export type Pose = Record<Activity, number> & { attention: number };
export type ClipWeights = Record<ClipState, number>;

/**
 * The focused overlay turns the agent toward chat. Keep enough of each base clip to
 * preserve typing, a raised hand, crossed arms or the idle posture.
 */
export function clipWeights(p: Pose, out: ClipWeights): ClipWeights {
  const talk = p.attention * (0.3 * p.working + 0.12 * p.review + 0.22 * p.blocked + 0.4 * p.idle);
  const rest = 1 - talk;
  out.working = p.working * rest;
  out.review = p.review * rest;
  out.blocked = p.blocked * rest;
  out.idle = p.idle * rest;
  out.talk = talk;
  return out;
}

const TAU = Math.PI * 2;
const pulse = (x: number) => Math.max(0, Math.sin(x)) ** 2;

/**
 * Chest segments (left, centre, right) and every other signal light. Each activity has its own
 * rhythm so the status reads without colour: working chases at 1.5 Hz, review breathes at
 * 0.75 Hz, blocked double-flashes every 2 s, idle lights only the centre, dim and steady.
 */
export function signalLevels(
  p: Pose,
  t: number,
  out: [number, number, number, number],
): typeof out {
  const breathe = 0.82 + 0.18 * Math.sin(t * TAU * 0.75);
  const beat = t % 2;
  const flash = beat < 0.14 || (beat > 0.3 && beat < 0.44) ? 1 : 0.22;
  for (let i = 0; i < 3; i++) {
    const chase = 0.2 + 0.8 * pulse(t * TAU * 0.75 - (i * Math.PI) / 3);
    out[i] =
      p.working * chase + p.review * breathe + p.blocked * flash + p.idle * (i === 1 ? 0.3 : 0.04);
  }
  out[3] = p.working * 0.8 + p.review * breathe + p.blocked * flash + p.idle * 0.18;
  return out;
}

export function eyeLevel(p: Pose): number {
  const base = p.working + p.review + p.blocked + p.idle * 0.6;
  return base + (1 - base) * p.attention * 0.9;
}

/** Deterministic blink: closed fraction 0..1 at `t` for a per-agent `seed` in [0, 1). */
export function blinkAt(t: number, seed: number): number {
  const period = 3.2 + 3.6 * seed;
  const x = (t + seed * 11) % period;
  if (x < 0.045) return x / 0.045;
  if (x < 0.065) return 1;
  if (x < 0.125) return 1 - (x - 0.065) / 0.06;
  return 0;
}
