import type { SceneMode, SceneState } from "../state/store";
import { DPAD_DOWN, DPAD_LEFT, DPAD_RIGHT, DPAD_UP } from "./controls";

export type Command =
  | "confirm"
  | "back"
  | "prevBuilding"
  | "nextBuilding"
  | "floorUp"
  | "floorDown"
  | "room"
  | "pets"
  | "chat"
  | "legend"
  | "up"
  | "down"
  | "left"
  | "right";

/** DualSense, standard mapping. */
export const PAD = {
  cross: 0,
  circle: 1,
  square: 2,
  triangle: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  create: 8,
  options: 9,
  touchpad: 17,
} as const;

const bit = (index: number) => 1 << index;

/**
 * Button edges to commands. Interior: L2 / R2 change floor instead of zooming, the D-pad and left
 * stick flicks move between seats. Overview: D-pad left / right cycle buildings.
 */
export function padCommands(events: number, stickEvents: number, mode: SceneMode): Command[] {
  const out: Command[] = [];
  if (events & bit(PAD.cross)) out.push("confirm");
  if (events & bit(PAD.circle)) out.push("back");
  if (events & bit(PAD.l1)) out.push("prevBuilding");
  if (events & bit(PAD.r1)) out.push("nextBuilding");
  if (events & (bit(PAD.options) | bit(PAD.touchpad))) out.push("chat");
  if (events & bit(PAD.create)) out.push("legend");
  if (mode === "interior") {
    if (events & bit(PAD.square)) out.push("pets");
    if (events & bit(PAD.triangle)) out.push("room");
    if (events & bit(PAD.r2)) out.push("floorUp");
    if (events & bit(PAD.l2)) out.push("floorDown");
    const dirs = events | stickEvents;
    if (dirs & DPAD_UP) out.push("up");
    if (dirs & DPAD_DOWN) out.push("down");
    if (dirs & DPAD_LEFT) out.push("left");
    if (dirs & DPAD_RIGHT) out.push("right");
  } else {
    if (events & DPAD_LEFT) out.push("prevBuilding");
    if (events & DPAD_RIGHT) out.push("nextBuilding");
  }
  return out;
}

export type KeyAction = Command | "pan" | "zoomIn" | "zoomOut";

const ARROWS: Record<string, Command> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/** Overview arrows pan (held); interior arrows hop one seat per press or key repeat. */
export function keyAction(code: string, key: string, mode: SceneMode): KeyAction | null {
  if (code in ARROWS) return mode === "interior" ? ARROWS[code]! : "pan";
  switch (code) {
    case "KeyW":
    case "KeyA":
    case "KeyS":
    case "KeyD":
      return mode === "overview" ? "pan" : null;
    case "Enter":
    case "NumpadEnter":
    case "Space":
      return "confirm";
    case "Escape":
    case "Backspace":
      return "back";
    case "KeyQ":
      return "prevBuilding";
    case "KeyE":
      return "nextBuilding";
    case "PageUp":
    case "KeyR":
      return mode === "interior" ? "floorUp" : null;
    case "PageDown":
    case "KeyF":
      return mode === "interior" ? "floorDown" : null;
    case "KeyG":
      return mode === "interior" ? "room" : null;
    case "KeyP":
      return mode === "interior" ? "pets" : null;
    case "KeyL":
      return "legend";
    case "Tab":
      return "chat";
  }
  if (code === "NumpadAdd" || key === "+" || key === "=") return "zoomIn";
  if (code === "NumpadSubtract" || key === "-" || key === "_") return "zoomOut";
  return null;
}

/** Keys that act once per press, never on key repeat. */
export const NO_REPEAT: ReadonlySet<Command> = new Set([
  "confirm",
  "back",
  "prevBuilding",
  "nextBuilding",
  "room",
  "pets",
  "chat",
  "legend",
]);

export interface InputActions {
  readonly legendOpen: boolean;
  readonly toggleLegend: () => void;
  readonly returnToWorld: () => void;
}

export function runCommand(state: SceneState, command: Command, actions: InputActions): void {
  switch (command) {
    case "confirm":
      return state.confirm();
    case "back":
      return actions.legendOpen ? actions.toggleLegend() : state.back();
    case "prevBuilding":
      return state.cycleBuilding(-1);
    case "nextBuilding":
      return state.cycleBuilding(1);
    case "floorUp":
      return state.changeFloor(1);
    case "floorDown":
      return state.changeFloor(-1);
    case "room":
      return state.selectRoom();
    case "pets":
      return state.cyclePet();
    case "chat":
      if (state.host.focus) state.requestChat();
      return;
    case "legend":
      return actions.toggleLegend();
    default:
      return state.navigate(command);
  }
}
