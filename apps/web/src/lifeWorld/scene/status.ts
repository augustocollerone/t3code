import type { AgentStatus, Company } from "../model";

export const STATUSES: ReadonlyArray<AgentStatus> = ["working", "needs_review", "blocked", "idle"];

/** Signal colours of the briefing room robots and screens. */
export const STATUS_COLOR: Record<AgentStatus, string> = {
  working: "#34d399",
  needs_review: "#fbbf24",
  blocked: "#f87171",
  idle: "#94a3b8",
};

interface CompanyStyle {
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
