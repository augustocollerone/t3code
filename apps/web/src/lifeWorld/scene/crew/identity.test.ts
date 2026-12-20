import { describe, expect, it } from "vite-plus/test";
import {
  CHARACTER_HEIGHT,
  characterHeadHeight,
  characterLook,
  identityHash,
  uiScale,
} from "./identity";

describe("character identity", () => {
  it("is stable per key and independent of the model family's colour", () => {
    expect(identityHash("demo:office-0")).toBe(identityHash("demo:office-0"));
    expect(characterLook("demo:office-0", "claude-opus-5-5")).toEqual(
      characterLook("demo:office-0", "claude-opus-5-5"),
    );
    expect(characterLook("demo:office-0", "a").accent).toBe(
      characterLook("demo:office-0", "b").accent,
    );
    expect(characterLook("demo:office-1", "a").accent).not.toBe(
      characterLook("demo:office-0", "a").accent,
    );
  });

  it("varies accessories and keeps both poses in camera range", () => {
    const looks = Array.from({ length: 64 }, (_, i) => characterLook(String(i), "gpt-6.3-astra"));
    expect(new Set(looks.map((l) => l.accessory)).size).toBe(3);
    expect(characterHeadHeight("stand")).toBeCloseTo(1.44);
    expect(characterHeadHeight("sit")).toBeCloseTo(1.3);
    expect(characterHeadHeight("stand")).toBeLessThan(CHARACTER_HEIGHT);
  });

  it("sizes tags by the smaller side of the pane", () => {
    expect(uiScale(1920, 1080)).toBeCloseTo(1);
    expect(uiScale(900, 1080)).toBeLessThan(0.6 + 1e-9);
    expect(uiScale(3840, 2160)).toBeCloseTo(2);
  });
});
