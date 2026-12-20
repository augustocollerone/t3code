import { describe, expect, it } from "vite-plus/test";
import {
  clamp,
  DPAD_DOWN,
  DPAD_LEFT,
  DPAD_RIGHT,
  DPAD_UP,
  flickDir,
  padName,
  PadState,
  selectPad,
  stick,
  trigger,
  wheel,
} from "./controls";

function fake(
  id = "DualSense",
  pressed: number[] = [],
  mapping: GamepadMappingType = "standard",
  axes = [1, -1, -1, 0],
) {
  return {
    id,
    connected: true,
    mapping,
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      touched: pressed.includes(i),
      value: i === 7 ? 0.525 : 0,
    })),
  } as unknown as Gamepad;
}

describe("analog shaping", () => {
  it("removes drift and starts smoothly at the radial threshold", () => {
    const out = { x: 1, y: 1 };
    stick(0.09, 0.09, out);
    expect(Math.hypot(out.x, out.y)).toBe(0);
    stick(0.141, 0, out);
    expect(out.x).toBeGreaterThan(0);
    expect(out.x).toBeLessThan(0.001);
    stick(0.57, 0, out);
    expect(out.x).toBeCloseTo(0.5 ** 1.35);
  });
  it("preserves diagonal direction and inverts browser Y", () => {
    const p = new PadState();
    p.read(fake(), 0);
    expect(p.left.x).toBeCloseTo(Math.SQRT1_2);
    expect(p.left.y).toBeCloseTo(Math.SQRT1_2);
    expect(p.right.x).toBe(-1);
    expect(p.r2).toBeCloseTo(0.5);
    expect(trigger(0.05)).toBe(0);
    expect(trigger(1)).toBe(1);
    expect(clamp(-1.5)).toBe(-1);
    expect(clamp(2)).toBe(1);
  });
  it("converts fractional pixels, lines and pages to signed steps", () => {
    expect(wheel(5, 0)).toBe(-0.05);
    expect(wheel(-3, 1)).toBe(1);
    expect(wheel(1, 2)).toBe(-1);
  });
});

describe("gamepad polling", () => {
  it.each([0, 1, 4, 5])("fires button %i once until release", (i) => {
    const p = new PadState();
    const pad = fake("pad", [i]);
    expect(p.read(pad, 0)).toBe(1 << i);
    expect(p.read(pad, 2000)).toBe(0);
    p.read(fake(), 2010);
    expect(p.read(pad, 2020)).toBe(1 << i);
  });
  it.each([12, 13, 14, 15])("keeps button %i on schedule across late frames", (i) => {
    const p = new PadState();
    const pad = fake("pad", [i, 0]);
    expect([10, 359, 375, 469, 470, 1000, 1001, 1020].map((t) => p.read(pad, t))).toEqual([
      1 + (1 << i),
      0,
      1 << i,
      0,
      1 << i,
      1 << i,
      0,
      1 << i,
    ]);
  });
  it("clears stale axes, triggers and edges on loss or unsupported mapping", () => {
    const p = new PadState();
    for (const lost of [null, fake("raw", [0], ""), { ...fake(), connected: false }]) {
      expect(p.read(fake("pad", [0]), 0)).toBe(1);
      expect(p.read(lost, 1)).toBe(0);
      expect(p.left.x || p.right.x || p.r2).toBe(0);
    }
  });
  it("prefers Sony PS5 models and skips empty or disconnected slots", () => {
    const first = fake("other"),
      edge = fake("054C-0DF2");
    expect(selectPad([null, first, edge])).toBe(edge);
    expect(selectPad([{ ...edge, connected: false }, first, fake("second")])).toBe(first);
    expect(selectPad([])).toBeNull();
    expect(padName(edge.id)).toBe("dualsense-edge");
    expect(padName("Vendor: 054c Product: 0ce6")).toBe("dualsense");
    expect(padName("054c-09cc")).toBe("dualshock4");
    expect(padName(first.id)).toBe("gamepad");
  });
});

it("ranks standard Sony, standard generic, raw Sony, then raw generic", () => {
  const raw = fake("receiver", [], "");
  const sony = fake("DualSense", [], "");
  const standard = fake("generic");
  const preferred = fake();
  expect(selectPad([raw, fake("wheel", [], "")])).toBe(raw);
  expect(selectPad([raw, sony])).toBe(sony);
  expect(selectPad([raw, sony, standard])).toBe(standard);
  expect(selectPad([standard, preferred])).toBe(preferred);
});

describe("left stick flick", () => {
  it("picks the dominant axis and keeps it with hysteresis", () => {
    expect(flickDir(0.3, 0.3, 0)).toBe(0);
    expect(flickDir(0.8, 0.1, 0)).toBe(DPAD_RIGHT);
    expect(flickDir(-0.8, 0.1, 0)).toBe(DPAD_LEFT);
    expect(flickDir(0.1, -0.8, 0)).toBe(DPAD_UP);
    expect(flickDir(0.1, 0.8, 0)).toBe(DPAD_DOWN);
    // Held right stays right down to the release radius and through a near-diagonal.
    expect(flickDir(0.4, 0, DPAD_RIGHT)).toBe(DPAD_RIGHT);
    expect(flickDir(0.5, 0.55, DPAD_RIGHT)).toBe(DPAD_RIGHT);
    expect(flickDir(0.3, 0, DPAD_RIGHT)).toBe(0);
  });

  it("fires once per flick, repeats while held, and is separate from the buttons", () => {
    const p = new PadState();
    const right = fake("pad", [], "standard", [0.9, 0, 0, 0]);
    const centre = fake("pad", [], "standard", [0, 0, 0, 0]);
    expect(p.read(right, 0)).toBe(0);
    expect(p.stickEvents).toBe(DPAD_RIGHT);
    expect([100, 349, 350, 459, 460].map((t) => (p.read(right, t), p.stickEvents))).toEqual([
      0,
      0,
      DPAD_RIGHT,
      0,
      DPAD_RIGHT,
    ]);
    p.read(right, 707);
    expect(p.stickEvents).toBe(DPAD_RIGHT);
    p.read(right, 789);
    expect(p.stickEvents).toBe(0);
    p.read(right, 790);
    expect(p.stickEvents).toBe(DPAD_RIGHT);
    p.read(centre, 800);
    expect(p.stickEvents).toBe(0);
    p.read(right, 810);
    expect(p.stickEvents).toBe(DPAD_RIGHT);
    p.read(null, 820);
    expect(p.stickEvents).toBe(0);
  });
});
