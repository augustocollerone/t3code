import { describe, expect, it } from "vite-plus/test";
import {
  ACTIVITY_OF,
  robotLevel,
  blinkAt,
  clipWeights,
  eyeLevel,
  signalLevels,
} from "./agentModel";
import type { Activity, ClipWeights } from "./agentModel";
import { createPose, stepPose } from "./motion";

describe("status to activity", () => {
  it.each([
    ["working", "working"],
    ["needs_review", "review"],
    ["blocked", "blocked"],
    ["idle", "idle"],
  ] as const)("plays %s as the %s clip", (status, activity) => {
    expect(ACTIVITY_OF[status]).toBe(activity);
    expect(createPose(ACTIVITY_OF[status])[activity]).toBe(1);
  });
});

describe("clip weights", () => {
  const weights: ClipWeights = { working: 0, review: 0, blocked: 0, idle: 0, talk: 0 };
  const total = () => Object.values(weights).reduce((a, b) => a + b);

  it("sums to 1 while cross-fading and while focused", () => {
    for (const activity of ["working", "review", "blocked", "idle"] as const) {
      const pose = createPose(activity);
      clipWeights(pose, weights);
      expect(weights[activity]).toBe(1);
      stepPose(pose, "idle", true, 0.13);
      clipWeights(pose, weights);
      expect(total()).toBeCloseTo(1);
    }
  });

  it("keeps part of the status posture while focused", () => {
    for (const activity of ["working", "review", "blocked", "idle"] as const) {
      clipWeights({ ...createPose(activity), attention: 1 }, weights);
      expect(weights[activity]).toBeGreaterThan(0.5);
      expect(weights.talk).toBeGreaterThan(0);
    }
  });

  it("cross-fades independently of frame rate", () => {
    const a = createPose("review");
    const b = createPose("review");
    stepPose(a, "blocked", false, 0.1);
    stepPose(b, "blocked", false, 0.05);
    stepPose(b, "blocked", false, 0.05);
    expect(a.blocked).toBeCloseTo(b.blocked);
  });
});

describe("status light rhythms", () => {
  const sample = (activity: Activity, t: number) => [
    ...signalLevels(createPose(activity), t, [0, 0, 0, 0]),
  ];

  it("chases when working, breathes for a review, double-flashes when blocked, dims when idle", () => {
    expect(new Set(sample("working", 0.3).slice(0, 3)).size).toBe(3);
    const [l, c, r] = sample("review", 0.4);
    expect(l).toBe(c);
    expect(c).toBe(r);
    expect(sample("blocked", 0.05)[0]).toBe(1);
    expect(sample("blocked", 0.2)[0]).toBeLessThan(0.3);
    expect(sample("idle", 0.3)[1]).toBeGreaterThan(sample("idle", 0.3)[0]! * 4);
    expect(eyeLevel(createPose("idle"))).toBeLessThan(0.7);
  });

  it("blinks briefly", () => {
    let closed = 0;
    for (let t = 0; t < 60; t += 1 / 60) closed += blinkAt(t, 0.3) > 0.5 ? 1 : 0;
    expect(closed).toBeGreaterThan(0);
    expect(closed / 3600).toBeLessThan(0.03);
  });
});

describe("floor detail budget", () => {
  it("reserves full rigs for the cursor and open chat as selection moves", () => {
    const levels = Array.from({ length: 23 }, (_, i) => robotLevel(i === 8, i === 14));
    expect(levels.filter((level) => level === 0)).toHaveLength(2);
    expect(levels[8]).toBe(0);
    expect(levels[14]).toBe(0);
    expect(robotLevel(true, true)).toBe(0);
  });
});
