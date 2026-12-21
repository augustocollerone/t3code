import type { AgentStatus } from "../../model";

export const seatSpacing = 1.42;

export function seatPositions(count: number) {
  const seats = Math.min(count, 3);
  return Array.from({ length: seats }, (_, i) => (i - (seats - 1) / 2) * seatSpacing);
}

export function seatedClip(status: AgentStatus) {
  return status === "working" ? "working_sit" : "idle_sit";
}

const frameMs = 1000 / 30;

export function nextFrame(previous: number, now: number) {
  if (now + 0.5 < previous + frameMs) return previous;
  return Math.max(previous + frameMs, now - frameMs / 2);
}
