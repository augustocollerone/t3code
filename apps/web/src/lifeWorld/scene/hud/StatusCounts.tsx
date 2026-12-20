import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { AgentStatus, Company } from "../../model";
import { STATUS_COLOR, STATUSES } from "../status";
import type { StatusCounts as Counts } from "../status";
import { pad2 } from "./stats";

export function useCompanyLabels(): Record<Company, string> {
  const gt = useGT();
  return {
    anthropic: gt`Anthropic`,
    openai: gt`OpenAI`,
    xai: gt`xAI`,
    google: gt`Google`,
    unknown: gt`Unknown company`,
  };
}

export function useStatusLabels(): Record<AgentStatus, string> {
  const gt = useGT();
  return {
    working: gt`Working`,
    needs_review: gt`Needs review`,
    blocked: gt`Blocked`,
    idle: gt`Idle`,
  };
}

/** One count per status with its signal dot. Zero counts stay, dimmed, so columns never jump. */
export function StatusCounts({ counts, compact = false }: { counts: Counts; compact?: boolean }) {
  const labels = useStatusLabels();
  return (
    <span data-lw="counts" data-compact={compact || undefined}>
      {STATUSES.map((status) => (
        <span
          key={status}
          data-lw="count"
          data-zero={counts[status] === 0 || undefined}
          style={{ "--lw-sig": STATUS_COLOR[status] } as CSSProperties}
        >
          <span data-lw="dot" aria-hidden />
          {!compact && <span data-lw="count-k">{labels[status]}</span>}
          <span data-lw="count-v">{pad2(counts[status])}</span>
        </span>
      ))}
    </span>
  );
}
