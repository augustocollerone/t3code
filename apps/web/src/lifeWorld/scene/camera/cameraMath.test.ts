import { describe, expect, it } from "vite-plus/test";
import { KINDS } from "../buildingKinds";
import { cityLayout, overviewLimits, overviewPose } from "../city/cityLayout";
import {
  applyZoom,
  clampTarget,
  damp,
  dampAngle,
  dampPose,
  orbitPosition,
  panOffset,
  wrapAngle,
} from "./cameraMath";
import type { OrbitPose } from "./cameraMath";
import { FOCUS_SPAN, interiorPose } from "./poses";

const v = () => ({ x: 0, y: 0, z: 0 });

describe("damp", () => {
  it("is frame-rate independent and settles a fly in about 1 s", () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 10, 4.6, 1 / 60);
    let b = 0;
    for (let i = 0; i < 30; i++) b = damp(b, 10, 4.6, 1 / 30);
    expect(a).toBeCloseTo(b, 6);
    expect(damp(0, 1, 4.6, 1)).toBeGreaterThan(0.98);
  });
});

describe("angles", () => {
  it("wraps into (-PI, PI] and damps along the shortest arc", () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 4.6, 0.1)).toBeGreaterThan(Math.PI - 0.1);
  });
});

describe("orbit, pan and zoom", () => {
  it("puts yaw 0 on +Z and pitch PI/2 straight above", () => {
    const p = orbitPosition({ tx: 1, ty: 0, tz: 2, yaw: 0, pitch: 0, dist: 10 }, v());
    expect([p.x, p.y, p.z]).toEqual([1, 0, 12]);
    const top = orbitPosition({ tx: 0, ty: 0, tz: 0, yaw: 1, pitch: Math.PI / 2, dist: 5 }, v());
    expect(top.y).toBeCloseTo(5);
    expect(Math.hypot(top.x, top.z)).toBeCloseTo(0);
  });

  it("pans camera-relative", () => {
    const r = panOffset(0, 1, 0, 2, v());
    expect(r.x).toBeCloseTo(2);
    expect(panOffset(0, 0, 1, 2, v()).z).toBeCloseTo(-2);
    expect(panOffset(Math.PI / 2, 0, 1, 1, v()).x).toBeCloseTo(-1);
  });

  it("clamps the target to the campus of any size", () => {
    const limits = overviewLimits(cityLayout(["a", "b", "c", "d", "e", "f", "g"]));
    const p: OrbitPose = { tx: 999, ty: 0, tz: -999, yaw: 0, pitch: 1, dist: 30 };
    clampTarget(p, limits.bounds);
    expect(p.tx).toBe(limits.bounds.maxX);
    expect(p.tz).toBe(limits.bounds.minZ);
  });

  it("zooms in for positive input and clamps", () => {
    expect(applyZoom(50, 1, 0, 0.1, 20, 80)).toBeLessThan(50);
    expect(applyZoom(21, 0, 100, 0, 20, 80)).toBe(20);
    expect(applyZoom(79, 0, -100, 0, 20, 80)).toBe(80);
  });
});

describe("poses", () => {
  const slot = { x: 16, z: -7, row: 0 };
  const view = { width: 1920, height: 1080, fov: 40 };

  it("flies from the overview to an interior floor", () => {
    const cur = overviewPose(cityLayout(["a", "b", "c"]));
    const goal = interiorPose(slot, "office", KINDS.office.interiorOffset, 2, null, 0, 0, view, {
      ...cur,
    });
    let rest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 90; i++) rest = dampPose(cur, goal, 4.6, 1 / 60);
    expect(rest).toBeLessThan(0.5);
    expect(goal.ty).toBeGreaterThan(6.8);
  });

  it("comes closer for a focused seat and moves towards it", () => {
    const whole = interiorPose(slot, "home", [0, 0], 0, null, 0, 0, view, {
      tx: 0,
      ty: 0,
      tz: 0,
      yaw: 0,
      pitch: 0,
      dist: 0,
    });
    const framed = interiorPose(
      slot,
      "home",
      [0, 0],
      0,
      { x: 3, z: -1.5, ...FOCUS_SPAN },
      0,
      0,
      view,
      { ...whole },
    );
    expect(framed.tx).toBeGreaterThan(whole.tx);
    expect(framed.dist).toBeLessThan(whole.dist * 0.8);
  });
});
