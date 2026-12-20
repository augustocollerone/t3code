import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import type { AgentStatus } from "../../model";
import { STATUS_COLOR, STATUSES } from "../status";
import type { StatusCounts as Counts } from "../status";
import { pad2 } from "./stats";

const GLYPHS = { working: "»", needs_review: "!", blocked: "✕", idle: "Ⅱ" } as const;

export function useStatusLabels(): Record<AgentStatus, string> {
  const gt = useGT();
  return {
    working: gt`Working`,
    needs_review: gt`Needs review`,
    blocked: gt`Blocked`,
    idle: gt`Idle`,
  };
}

export function StatusSignal({ status, named = false }: { status: AgentStatus; named?: boolean }) {
  const labels = useStatusLabels();
  return (
    <span
      data-lw="signal"
      aria-label={named ? undefined : labels[status]}
      role={named ? undefined : "img"}
      style={{ "--lw-sig": STATUS_COLOR[status] } as CSSProperties}
    >
      <span data-lw="signal-mark" aria-hidden>
        {GLYPHS[status]}
      </span>
      {named && labels[status]}
    </span>
  );
}

export function StatusCounts({ counts, compact = false }: { counts: Counts; compact?: boolean }) {
  const labels = useStatusLabels();
  return (
    <span data-lw="counts" data-compact={compact || undefined}>
      {STATUSES.map((status) => (
        <span
          key={status}
          data-lw="count"
          data-status={status}
          data-zero={counts[status] === 0 || undefined}
        >
          <StatusSignal status={status} />
          {!compact && (
            <span data-lw="count-k" aria-hidden>
              {labels[status]}
            </span>
          )}
          <span data-lw="count-v">{pad2(counts[status])}</span>
        </span>
      ))}
    </span>
  );
}
