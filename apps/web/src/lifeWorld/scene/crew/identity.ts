import type { SeatPose } from "../../layout";

export const CHARACTER_HEIGHT = 1.75;
/** Height above the visor shared by the tag baseline and the selection chevron. */
export const TAG_OFFSET = 0.63;

export function identityHash(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  // Mix the high bits too: neighbouring ids often differ only in their last digit.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}

// Accent and display phosphor (eyes). Eyes stay cool or neutral: warm eyes mean "needs review"
// and red eyes mean "blocked", with no exceptions.
const PALETTES = [
  ["#ff8c51", "#d9f1ff"],
  ["#48d7ef", "#91fbff"],
  ["#af91ff", "#cfdcff"],
  ["#5ae6ac", "#a5ffea"],
  ["#ff7999", "#e4f3ff"],
  ["#ffd35a", "#bdeeff"],
  ["#70a3ff", "#a4ddff"],
  ["#e78fff", "#c8fff4"],
] as const;

export interface CharacterLook {
  readonly accent: string;
  readonly display: string;
  readonly accessory: "radio" | "cap" | "fins";
  readonly width: number;
  readonly phase: number;
}

/** Stable look per agent key. `family` (the model slug) varies the accessory between models. */
export function characterLook(key: string, family: string): CharacterLook {
  const seed = identityHash(key);
  const [accent, display] = PALETTES[seed % PALETTES.length]!;
  const accessory = (["radio", "cap", "fins"] as const)[((seed >>> 8) + identityHash(family)) % 3]!;
  return {
    accent,
    display,
    accessory,
    width: 0.95 + ((seed >>> 11) & 31) / 310,
    phase: (((seed >>> 4) & 255) * Math.PI) / 128,
  };
}

/** Nominal visor centre. The seat is at 0.48 m and the standing pelvis is 0.14 m higher. */
export function characterHeadHeight(pose: SeatPose): number {
  return CHARACTER_HEIGHT - 0.31 - (pose === "sit" ? 0.14 : 0);
}

/** Screen-space size of tags and markers: 1 on a full 1080p pane, smaller in a narrow pane. */
export function uiScale(width: number, height: number): number {
  return Math.min(Math.max(Math.min(height / 1080, (width / 1920) * 1.15), 0.6), 2);
}
