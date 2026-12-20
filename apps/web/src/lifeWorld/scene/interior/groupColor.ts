/**
 * Group colours: a small cyberpunk palette kept clear of the four status colours and the
 * building accents, so a room inlay, tag stripe and HUD card of one group always match.
 */
export const GROUP_PALETTE: ReadonlyArray<string> = [
  "#ff4fd8",
  "#4f7dff",
  "#22e4f0",
  "#a77bff",
  "#ff6fa3",
  "#c7e3ff",
];

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Stable sRGB hex colour for a group id. */
export function groupColor(groupId: string): string {
  return GROUP_PALETTE[hash(groupId) % GROUP_PALETTE.length]!;
}
