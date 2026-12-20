import { damp } from "../camera/cameraMath";
import type { Activity, Pose } from "./agentModel";

export function createPose(activity: Activity): Pose {
  return {
    working: Number(activity === "working"),
    review: Number(activity === "review"),
    blocked: Number(activity === "blocked"),
    idle: Number(activity === "idle"),
    attention: 0,
  };
}

/** Cross-fades the four activity poses and, independently, the camera-facing attention. */
export function stepPose(p: Pose, activity: Activity, focused: boolean, dt: number): void {
  p.working = damp(p.working, Number(activity === "working"), 8, dt);
  p.review = damp(p.review, Number(activity === "review"), 8, dt);
  p.blocked = damp(p.blocked, Number(activity === "blocked"), 8, dt);
  p.idle = damp(p.idle, Number(activity === "idle"), 8, dt);
  p.attention = damp(p.attention, Number(focused), 6, dt);
}

export function snapPose(p: Pose, activity: Activity): void {
  Object.assign(p, createPose(activity));
}
