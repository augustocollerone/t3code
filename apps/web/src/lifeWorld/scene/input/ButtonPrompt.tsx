import type { ReactNode } from "react";
import { useInputStatus } from "../state/context";

export type PromptAction =
  | "pan"
  | "orbit"
  | "zoom"
  | "enter"
  | "back"
  | "cycle"
  | "move"
  | "confirm"
  | "floor"
  | "room"
  | "pets"
  | "chat";

const PAD_GLYPHS: Record<PromptAction, readonly string[]> = {
  pan: ["L"],
  orbit: ["R"],
  zoom: ["L2", "R2"],
  enter: ["Cross"],
  back: ["Circle"],
  cycle: ["L1", "R1"],
  move: ["D-pad"],
  confirm: ["Cross"],
  floor: ["L2", "R2"],
  room: ["Triangle"],
  pets: ["Square"],
  chat: ["Options"],
};

const KEYS: Record<PromptAction, readonly string[]> = {
  pan: ["WASD"],
  orbit: ["Drag"],
  zoom: ["Wheel"],
  enter: ["Enter"],
  back: ["Esc"],
  cycle: ["Q", "E"],
  move: ["Arrows"],
  confirm: ["Enter"],
  floor: ["PgUp", "PgDn"],
  room: ["G"],
  pets: ["P"],
  chat: ["Tab"],
};

const FACES: Record<string, ReactNode> = {
  Cross: <path d="M8 8l8 8m0-8-8 8" />,
  Circle: <circle cx="12" cy="12" r="5.5" />,
  Square: <rect x="7" y="7" width="10" height="10" />,
  Triangle: <path d="M12 6l6 11H6Z" />,
};

function Glyph({ name }: { name: string }) {
  const wide = /^[LR][12]$/.test(name) || name === "Options";
  const stick = name === "L" || name === "R";
  const mouse = name === "Drag" || name === "Wheel";
  const face = FACES[name];
  if (mouse) {
    return (
      <svg data-lw="glyph" viewBox="0 0 24 24" aria-hidden>
        <rect x="5" y="1" width="14" height="22" rx="7" />
        <path d="M5 11h14M12 1v10" />
        <path data-lw="glyph-accent" d={name === "Wheel" ? "M12 4v5" : "M9 5v4"} />
      </svg>
    );
  }
  if (name === "D-pad") {
    return (
      <svg data-lw="glyph" viewBox="0 0 24 24" aria-hidden>
        <path d="M8 1h8v7h7v8h-7v7H8v-7H1V8h7Z" />
        <path data-lw="glyph-fill" d="M9 8l3-4 3 4Zm0 8 3 4 3-4ZM8 9l-4 3 4 3Zm8 0 4 3-4 3Z" />
      </svg>
    );
  }
  return (
    <svg
      data-lw="glyph"
      data-wide={wide || undefined}
      viewBox={wide ? "0 0 34 24" : "0 0 24 24"}
      aria-hidden
    >
      {wide ? (
        <rect x="1" y="2" width="32" height="20" rx="5" />
      ) : (
        <circle cx="12" cy="12" r="11" />
      )}
      {stick && <circle data-lw="glyph-stick" cx="12" cy="12" r="8.3" />}
      {face ?? (
        <text
          data-lw="glyph-text"
          x={wide ? 17 : 12}
          y="17"
          textAnchor="middle"
          data-small={stick || name === "Options" || undefined}
        >
          {name === "Options" ? "OPT" : name}
        </text>
      )}
    </svg>
  );
}

export function ButtonPrompt({ action, label }: { action: PromptAction; label: string }) {
  const device = useInputStatus((s) => s.activeDevice);
  const gamepad = device === "gamepad";
  const names = (gamepad ? PAD_GLYPHS : KEYS)[action];
  return (
    <span data-lw="prompt" data-prompt={action} data-device={device}>
      {names.map((name) =>
        gamepad || name === "Drag" || name === "Wheel" ? (
          <Glyph key={name} name={name} />
        ) : (
          <kbd key={name} data-lw="kbd">
            {name}
          </kbd>
        ),
      )}
      <span data-lw="prompt-label">{label}</span>
    </span>
  );
}
