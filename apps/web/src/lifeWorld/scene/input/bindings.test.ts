import { describe, expect, it } from "vite-plus/test";
import { keyAction, PAD, padCommands } from "./bindings";
import { DPAD_LEFT, DPAD_RIGHT, DPAD_UP } from "./controls";

const bit = (i: number) => 1 << i;

describe("gamepad mapping", () => {
  it("confirms, backs out, cycles buildings and hands input to chat in both views", () => {
    for (const mode of ["overview", "interior"] as const) {
      expect(padCommands(bit(PAD.cross), 0, mode)).toEqual(["confirm"]);
      expect(padCommands(bit(PAD.circle), 0, mode)).toEqual(["back"]);
      expect(padCommands(bit(PAD.l1) | bit(PAD.r1), 0, mode)).toEqual([
        "prevBuilding",
        "nextBuilding",
      ]);
      expect(padCommands(bit(PAD.options), 0, mode)).toEqual(["chat"]);
      expect(padCommands(bit(PAD.touchpad), 0, mode)).toEqual(["chat"]);
      expect(padCommands(bit(PAD.create), 0, mode)).toEqual(["legend"]);
    }
  });

  it("moves seats with the D-pad and stick flicks and changes floors with the triggers inside", () => {
    expect(padCommands(DPAD_UP, DPAD_RIGHT, "interior")).toEqual(["up", "right"]);
    expect(padCommands(bit(PAD.r2), 0, "interior")).toEqual(["floorUp"]);
    expect(padCommands(bit(PAD.l2), 0, "interior")).toEqual(["floorDown"]);
    expect(padCommands(bit(PAD.triangle) | bit(PAD.square), 0, "interior")).toEqual([
      "pets",
      "room",
    ]);
  });

  it("cycles buildings with the D-pad in the overview and leaves the triggers to zoom", () => {
    expect(padCommands(DPAD_LEFT, 0, "overview")).toEqual(["prevBuilding"]);
    expect(padCommands(bit(PAD.r2) | bit(PAD.triangle), DPAD_RIGHT, "overview")).toEqual([]);
  });
});

describe("keyboard mapping", () => {
  it("pans with the arrows in the overview and hops seats inside", () => {
    expect(keyAction("ArrowLeft", "ArrowLeft", "overview")).toBe("pan");
    expect(keyAction("ArrowLeft", "ArrowLeft", "interior")).toBe("left");
    expect(keyAction("KeyW", "w", "interior")).toBeNull();
    expect(keyAction("KeyW", "w", "overview")).toBe("pan");
  });

  it("maps floors, rooms and pets only inside a building", () => {
    expect(keyAction("PageUp", "PageUp", "interior")).toBe("floorUp");
    expect(keyAction("PageDown", "PageDown", "overview")).toBeNull();
    expect(keyAction("KeyG", "g", "interior")).toBe("room");
    expect(keyAction("KeyP", "p", "overview")).toBeNull();
    expect(keyAction("Tab", "Tab", "overview")).toBe("chat");
    expect(keyAction("KeyL", "l", "interior")).toBe("legend");
    expect(keyAction("Equal", "=", "overview")).toBe("zoomIn");
  });
});
