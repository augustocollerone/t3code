import type { AgentStatus, Company, WorldAgent } from "../model";

export const STATUSES: ReadonlyArray<AgentStatus> = ["working", "needs_review", "blocked", "idle"];

/** Signal colours, AA on the dark HUD. Shared by the 3D beacons, tags and the DOM HUD. */
export const STATUS_COLOR: Record<AgentStatus, string> = {
  working: "#34d399",
  needs_review: "#fbbf24",
  blocked: "#f87171",
  idle: "#94a3b8",
};

/** Canvas text inside the WebGL scene (plain English, see the HUD for translated copy). */
export const STATUS_TAG: Record<AgentStatus, string> = {
  working: "WORKING",
  needs_review: "NEEDS REVIEW",
  blocked: "BLOCKED",
  idle: "IDLE",
};

export const ALERT_STATUSES: ReadonlySet<AgentStatus> = new Set(["needs_review", "blocked"]);

export type StatusCounts = Record<AgentStatus, number>;

export function emptyCounts(): StatusCounts {
  return { working: 0, needs_review: 0, blocked: 0, idle: 0 };
}

export function statusCounts(agents: Iterable<Pick<WorldAgent, "status">>): StatusCounts {
  const counts = emptyCounts();
  for (const agent of agents) counts[agent.status]++;
  return counts;
}

export interface CompanyStyle {
  readonly mark: string;
  /** Badge colour, AA against the dark plate. */
  readonly color: string;
  /** Text colour on a solid badge of `color`. */
  readonly ink: string;
}

export const COMPANY_STYLE: Record<Company, CompanyStyle> = {
  anthropic: { mark: "A", color: "#e8825a", ink: "#1a0d06" },
  openai: { mark: "O", color: "#34d3a0", ink: "#04140e" },
  xai: { mark: "X", color: "#e8ecf4", ink: "#0b0f15" },
  google: { mark: "G", color: "#6ea8ff", ink: "#06101f" },
  unknown: { mark: "?", color: "#94a3b8", ink: "#0b0f15" },
};
