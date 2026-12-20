import { expect, it } from "vite-plus/test";
import { STATUSES } from "../status";
import { nextFrame, seatedClip, seatPositions } from "./staging";

it("centres one to three seats with space for each robot and monitor", () => {
  for (const count of [1, 2, 3, 4]) {
    const seats = seatPositions(count);
    expect(seats).toHaveLength(Math.min(count, 3));
    expect(seats.reduce((sum, x) => sum + x, 0)).toBeCloseTo(0);
    expect(seats.slice(1).every((x, index) => x - seats[index]! > 1.25)).toBe(true);
  }
});

it("never uses a gesture or alert clip, even for review and blocked agents", () => {
  expect(STATUSES.map((status) => [status, seatedClip(status)])).toEqual([
    ["working", "working_sit"],
    ["needs_review", "idle_sit"],
    ["blocked", "idle_sit"],
    ["idle", "idle_sit"],
  ]);
});

it("paces high refresh displays at 30 fps and skips missed frames", () => {
  for (const hz of [60, 90, 120, 144]) {
    let last = 0;
    let frames = 0;
    for (let i = 1; i <= hz * 10; i++) {
      const next = nextFrame(last, (i * 1000) / hz);
      if (next !== last) frames++;
      last = next;
    }
    expect(frames).toBe(300);
    const resumed = nextFrame(last, 60_000);
    expect(nextFrame(resumed, 60_006)).toBe(resumed);
  }
});
