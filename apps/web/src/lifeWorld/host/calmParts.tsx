import { part, plural, useGT } from "gt-react";
import { FileTextIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useRelativeTimeState } from "~/hooks/useRelativeTimeState";
import { cn } from "~/lib/utils";
import type { AgentBrief, BriefCounts, NeedKind } from "../brief/types";
import type { AgentStatus, Company } from "../model";
import { COMPANY_STYLE } from "../scene/status";
import { countParts, type QueueSection } from "./calmLogic";

type Tone = "amber" | "red" | "green" | "neutral";

const TONE_TEXT: Record<Tone, string> = {
  amber: "text-(--lw-amber)",
  red: "text-(--lw-red)",
  green: "text-(--lw-green)",
  neutral: "text-(--lw-muted)",
};

function statusTone(status: AgentStatus): Tone {
  switch (status) {
    case "needs_review":
      return "amber";
    case "blocked":
      return "red";
    case "working":
      return "green";
    case "idle":
      return "neutral";
  }
}

/** Shape carries the status as well as colour: ring idle, dot working, diamond review, square blocked. */
export function StatusShape({ status, className }: { status: AgentStatus; className?: string }) {
  const tone = TONE_TEXT[statusTone(status)];
  return (
    <svg viewBox="0 0 12 12" aria-hidden className={cn("size-3 shrink-0", tone, className)}>
      {status === "working" ? (
        <circle cx="6" cy="6" r="5" fill="currentColor" />
      ) : status === "needs_review" ? (
        <path d="M6 0.5 11.5 6 6 11.5 0.5 6Z" fill="currentColor" />
      ) : status === "blocked" ? (
        <rect x="1" y="1" width="10" height="10" fill="currentColor" />
      ) : (
        <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  );
}

export function StatusWord({ status }: { status: AgentStatus }) {
  const gt = useGT();
  const word =
    status === "working"
      ? gt({ context: "agent status" })`Working`
      : status === "needs_review"
        ? gt({ context: "agent status, waits on the user" })`Waiting`
        : status === "blocked"
          ? gt({ context: "agent status" })`Blocked`
          : gt({ context: "agent status" })`Idle`;
  return (
    <span className="inline-flex items-center gap-2 font-mono text-base tracking-wide uppercase 2xl:text-lg">
      <StatusShape status={status} className="2xl:size-3.5" />
      <span className={TONE_TEXT[statusTone(status)]}>{word}</span>
    </span>
  );
}

export function useNeedHeadline() {
  const gt = useGT();
  return (need: NeedKind) =>
    need === "approval"
      ? gt`Needs your approval`
      : need === "question"
        ? gt`Asked you a question`
        : need === "review"
          ? gt`Finished, ready for review`
          : gt`Blocked, needs your help`;
}

export function useSectionLabel() {
  const gt = useGT();
  return (section: QueueSection) =>
    section === "needs"
      ? gt({ context: "queue section" })`Needs you`
      : section === "working"
        ? gt({ context: "queue section" })`Working`
        : gt({ context: "queue section" })`Idle`;
}

const COMPANY_NAMES: Record<Company, string | null> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  xai: "xAI",
  google: "Google",
  unknown: null,
};

export function CompanyBadge({ company }: { company: Company }) {
  const gt = useGT();
  const { mark, color, ink } = COMPANY_STYLE[company];
  const name = COMPANY_NAMES[company] ?? gt`Unknown provider`;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-flex size-5 items-center justify-center bg-(--lw-co) font-mono text-sm font-bold text-(--lw-co-ink) 2xl:size-6"
        style={{ "--lw-co": color, "--lw-co-ink": ink } as CSSProperties}
      >
        {mark}
      </span>
      <span>{name}</span>
    </span>
  );
}

export function SubAgentCount({ count }: { count: number }) {
  const gt = useGT();
  if (count <= 0) return null;
  return (
    <span className="font-mono">
      {gt`${plural({ count }, { one: part`${{ count }} sub-agent`, other: part`${{ count }} sub-agents` })}`}
    </span>
  );
}

export function AgentAge({ agent }: { agent: Pick<AgentBrief, "need" | "since"> }) {
  const gt = useGT();
  const time = useRelativeTimeState(agent.since);
  if (time.status !== "relative") return null;
  return (
    <span className="font-mono">
      {agent.need ? gt`Waiting ${{ time: time.value }}` : gt`Updated ${{ time: time.label }}`}
    </span>
  );
}

export function RelativeAge({ iso }: { iso: string }) {
  const time = useRelativeTimeState(iso);
  return time.status === "relative" ? <span className="font-mono">{time.label}</span> : null;
}

/** "3 waiting · 11 working · 2 idle". Amber only for a waiting count above zero. */
export function QueueCounter({ counts }: { counts: BriefCounts }) {
  const gt = useGT();
  return (
    <p className="flex items-center gap-2 font-mono text-base whitespace-nowrap text-(--lw-muted) 2xl:text-lg">
      <span className={counts.waiting > 0 ? "text-(--lw-amber)" : undefined}>
        {gt`${{ count: counts.waiting }} waiting`}
      </span>
      <span aria-hidden>·</span>
      <span>{gt`${{ count: counts.working }} working`}</span>
      <span aria-hidden>·</span>
      <span>
        {gt`${plural({ count: counts.idle }, { one: part`${{ count: counts.idle }} idle`, other: part`${{ count: counts.idle }} idle` })}`}
      </span>
    </p>
  );
}

/** One plain-words line from counts: "1 needs you · 2 working". Zero parts are left out. */
export function StatusLine({ counts, className }: { counts: BriefCounts; className?: string }) {
  const gt = useGT();
  const parts = countParts(counts);
  if (parts.length === 0) return <p className={className}>{gt`No agents`}</p>;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2", className)}>
      {parts.map((item, index) => (
        <span key={item.kind} className="inline-flex items-center gap-2">
          {item.kind === "waiting" ? (
            <span className="inline-flex items-center gap-1.5 text-(--lw-amber)">
              <StatusShape status="needs_review" className="size-2.5" />
              {gt`${plural({ count: item.count }, { one: part`${{ count: item.count }} needs you`, other: part`${{ count: item.count }} need you` })}`}
            </span>
          ) : item.kind === "working" ? (
            <span>{gt`${{ count: item.count }} working`}</span>
          ) : (
            <span>
              {gt`${plural({ count: item.count }, { one: part`${{ count: item.count }} idle`, other: part`${{ count: item.count }} idle` })}`}
            </span>
          )}
          {index < parts.length - 1 && (
            <span aria-hidden className="text-(--lw-subtle)">
              ·
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

export function OnePagerChip({ onClick }: { onClick?: (() => void) | undefined }) {
  const gt = useGT();
  const content = (
    <>
      <FileTextIcon className="size-4 shrink-0 2xl:size-5" aria-hidden />
      <span>{gt`One-pager`}</span>
    </>
  );
  const chip =
    "inline-flex items-center gap-1.5 border border-(--lw-border-strong) px-2 font-mono text-sm tracking-wide text-(--lw-accent) uppercase 2xl:text-base";
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        chip,
        "min-h-11 cursor-pointer hover:bg-(--lw-raised) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--lw-accent)",
      )}
    >
      {content}
    </button>
  ) : (
    <span className={cn(chip, "h-7")}>{content}</span>
  );
}

export function MetaRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-base text-(--lw-muted) 2xl:text-lg">
      {children}
    </div>
  );
}
