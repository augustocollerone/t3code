import { useGT } from "gt-react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  FolderIcon,
  UsersIcon,
} from "lucide-react";
import { useRef, useState, type ComponentType } from "react";
import { Button } from "~/components/ui/button";
import { Kbd } from "~/components/ui/kbd";
import { cn } from "~/lib/utils";
import type { AgentBrief, Initiative, WorldBrief } from "../brief/types";
import type { AgentDetail, DetailProps } from "./AgentPane";
import { summaryLines, type PageWindow } from "./calmLogic";
import {
  CompanyBadge,
  OnePagerChip,
  RelativeAge,
  StatusLine,
  StatusShape,
  StatusWord,
  SubAgentCount,
  useNeedHeadline,
} from "./calmParts";
import { RoomBand } from "./RoomBand";

export const OVERVIEW_LIMIT = 5;
export const FOCUS_PAGE_SIZE = 3;
const DOT_LIMIT = 8;

const cardFocus =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--lw-accent)";

function SourceMark({ source }: { source: Initiative["source"] }) {
  const gt = useGT();
  const Icon = source === "group" ? UsersIcon : FolderIcon;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-sm tracking-wide text-(--lw-subtle) uppercase 2xl:text-base">
      <Icon className="size-4" aria-hidden />
      {source === "group" ? gt`Thread group` : gt({ context: "T3 project" })`Project`}
    </span>
  );
}

function AgentDots({ agents }: { agents: ReadonlyArray<AgentBrief> }) {
  const shown = agents.slice(0, DOT_LIMIT);
  const extra = agents.length - shown.length;
  return (
    <span aria-hidden className="flex items-center gap-1.5">
      {shown.map((agent) => (
        <StatusShape
          key={agent.key}
          status={
            agent.need ? (agent.status === "blocked" ? "blocked" : "needs_review") : agent.status
          }
          className="size-2.5"
        />
      ))}
      {extra > 0 && <span className="font-mono text-sm text-(--lw-subtle)">+{extra}</span>}
    </span>
  );
}

export interface OverviewProps {
  readonly brief: WorldBrief;
  readonly agentsByKey: ReadonlyMap<string, AgentBrief>;
  readonly selected: number;
  readonly expanded: boolean;
  readonly onExpand: () => void;
  readonly onSelect: (index: number) => void;
  readonly onOpen: (id: string) => void;
}

export function InitiativeOverview(props: OverviewProps) {
  const gt = useGT();
  const top = props.brief.initiatives.slice(0, OVERVIEW_LIMIT);
  const rest = props.brief.initiatives.slice(OVERVIEW_LIMIT);
  return (
    <section
      aria-labelledby="lw-initiatives-title"
      data-lw-calm=""
      className="dark flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-(--lw-panel) px-8 py-6 max-sm:px-4 2xl:px-12 2xl:py-8"
    >
      <div className="my-auto flex flex-col gap-5 2xl:gap-6">
        <h2
          id="lw-initiatives-title"
          className="text-2xl font-semibold tracking-tight 2xl:text-3xl"
        >
          {gt`Initiatives`}
        </h2>
        {top.length === 0 ? (
          <p className="text-xl text-(--lw-muted)">{gt`No initiative has an active agent.`}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] 2xl:gap-4">
            {top.map((initiative, index) => (
              <li key={initiative.id} className="min-w-0">
                <button
                  type="button"
                  data-lw-card={index}
                  onClick={() => props.onOpen(initiative.id)}
                  onFocus={() => props.onSelect(index)}
                  className={cn(
                    "flex h-full w-full cursor-pointer flex-col items-start gap-3 border bg-(--lw-bg) p-5 text-start transition-colors duration-150 hover:border-(--lw-border-strong) 2xl:gap-4 2xl:p-6",
                    index === props.selected
                      ? "border-(--lw-border-strong)"
                      : "border-(--lw-border)",
                    cardFocus,
                  )}
                >
                  <SourceMark source={initiative.source} />
                  <h3 className="text-xl leading-snug font-semibold text-balance 2xl:text-2xl">
                    {initiative.name}
                  </h3>
                  <StatusLine counts={initiative.counts} className="text-lg 2xl:text-xl" />
                  <AgentDots
                    agents={initiative.agentKeys.flatMap((key) => props.agentsByKey.get(key) ?? [])}
                  />
                  <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 pt-1 text-base text-(--lw-muted)">
                    <RelativeAge iso={initiative.updatedAt} />
                    {initiative.hasOnePager && <OnePagerChip />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {rest.length > 0 &&
          (props.expanded ? (
            <ul
              aria-label={gt`More initiatives`}
              className="divide-y divide-(--lw-border) border-y border-(--lw-border)"
            >
              {rest.map((initiative) => (
                <li key={initiative.id}>
                  <button
                    type="button"
                    onClick={() => props.onOpen(initiative.id)}
                    className={cn(
                      "flex min-h-12 w-full cursor-pointer flex-wrap items-center gap-x-6 gap-y-1 px-3 py-2 text-start hover:bg-(--lw-raised)",
                      cardFocus,
                    )}
                  >
                    <span className="text-lg font-medium">{initiative.name}</span>
                    <StatusLine
                      counts={initiative.counts}
                      className="text-base text-(--lw-muted)"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div>
              <Button variant="ghost-muted" size="tv" onClick={props.onExpand}>
                <ChevronDownIcon aria-hidden />
                {gt`${{ count: rest.length }} more`}
              </Button>
            </div>
          ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 pt-2 text-base text-(--lw-subtle)">
        <span className="inline-flex items-center gap-1.5">
          <Kbd>←</Kbd>
          <Kbd>→</Kbd>
          {gt`move`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Enter</Kbd>
          {gt({ context: "verb, shortcut hint" })`open`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>V</Kbd>
          {gt`switch view`}
        </span>
      </p>
    </section>
  );
}

export interface FocusProps {
  readonly initiative: Initiative;
  readonly agents: ReadonlyArray<AgentBrief>;
  readonly window: PageWindow;
  readonly onBack: () => void;
  readonly onPage: (page: number) => void;
  readonly onOpenAgent: (key: string) => void;
  readonly Detail: ComponentType<DetailProps>;
}

function AgentCard({
  agent,
  detail,
  picked,
  onOpen,
}: {
  agent: AgentBrief;
  detail: AgentDetail;
  picked: boolean;
  onOpen: () => void;
}) {
  const needHeadline = useNeedHeadline();
  return (
    <button
      type="button"
      data-lw-agent-card={agent.key}
      onClick={onOpen}
      className={cn(
        "flex h-full w-full cursor-pointer flex-col items-start gap-3 border bg-(--lw-bg) p-5 text-start transition-colors duration-150 hover:border-(--lw-border-strong) 2xl:p-6",
        picked ? "border-(--lw-border-strong)" : "border-(--lw-border)",
        cardFocus,
      )}
    >
      <StatusWord status={agent.status} />
      {agent.need && (
        <span className="text-2xl leading-tight font-semibold 2xl:text-3xl">
          {needHeadline(agent.need)}
        </span>
      )}
      <span
        className={cn(
          "leading-snug font-medium",
          agent.need
            ? "text-lg text-(--lw-muted) 2xl:text-xl"
            : "text-2xl font-semibold 2xl:text-3xl",
        )}
      >
        {agent.title}
      </span>
      <span className="space-y-1.5 text-lg leading-relaxed 2xl:text-xl">
        {summaryLines(detail.summary, agent.title).map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
      <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-base text-(--lw-muted)">
        <span className="inline-flex items-center gap-2">
          <CompanyBadge company={agent.model.company} />
          <span className="text-(--lw-text)">{agent.model.label}</span>
        </span>
        <SubAgentCount count={agent.subAgentCount} />
        {detail.onePagers.length > 0 && <OnePagerChip />}
      </span>
    </button>
  );
}

export function InitiativeFocus(props: FocusProps) {
  const gt = useGT();
  const back = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { window: win } = props;
  const page = props.agents.slice(win.start, win.end);
  const pick = (key: string) => {
    setPicked(key);
    back.current?.ownerDocument
      .querySelector<HTMLElement>(`[data-lw-agent-card="${CSS.escape(key)}"]`)
      ?.focus();
  };
  return (
    <section
      aria-labelledby="lw-initiative-title"
      data-lw-calm=""
      className="dark flex min-h-0 flex-1 flex-col overflow-y-auto bg-(--lw-panel)"
    >
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-(--lw-border) px-8 py-3 max-sm:px-4 2xl:px-12">
        <Button ref={back} variant="ghost" size="tv" onClick={props.onBack}>
          <ArrowLeftIcon aria-hidden />
          {gt`All initiatives`}
          <Kbd variant="tv">Esc</Kbd>
        </Button>
        <h2 id="lw-initiative-title" className="text-2xl font-semibold tracking-tight 2xl:text-3xl">
          {props.initiative.name}
        </h2>
        <StatusLine
          counts={props.initiative.counts}
          className="text-lg text-(--lw-muted) 2xl:text-xl"
        />
      </header>
      <RoomBand
        occupants={page.map((agent) => ({
          key: agent.key,
          status: agent.status,
          company: agent.model.company,
        }))}
        activeKey={null}
        onPick={pick}
        className="h-[26%] min-h-36 max-[999px]:h-40"
      />
      <ul className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 px-8 py-5 max-sm:px-4 lg:grid-cols-3 2xl:gap-4 2xl:px-12">
        {page.map((agent) => (
          <li key={agent.key} className="min-w-0">
            <props.Detail agent={agent}>
              {(detail) => (
                <AgentCard
                  agent={agent}
                  detail={detail}
                  picked={picked === agent.key}
                  onOpen={() => props.onOpenAgent(agent.key)}
                />
              )}
            </props.Detail>
          </li>
        ))}
      </ul>
      <nav
        aria-label={gt`Agent pages`}
        className="flex shrink-0 flex-wrap items-center gap-3 border-t border-(--lw-border) px-8 py-3 max-sm:px-4 2xl:px-12"
      >
        <Button
          variant="outline"
          size="tv"
          disabled={win.page === 0}
          onClick={() => props.onPage(win.page - 1)}
        >
          <ArrowLeftIcon aria-hidden />
          {gt({ context: "previous page" })`Prev`}
        </Button>
        <span className="font-mono text-base text-(--lw-muted) 2xl:text-lg">
          {gt`${{ from: win.start + 1 }}–${{ to: win.end }} of ${{ total: props.agents.length }}`}
        </span>
        <Button
          variant="outline"
          size="tv"
          disabled={win.page >= win.pageCount - 1}
          onClick={() => props.onPage(win.page + 1)}
        >
          {gt({ context: "next page" })`Next`}
          <ArrowRightIcon aria-hidden />
        </Button>
        <span className="ms-auto inline-flex items-center gap-1.5 text-base text-(--lw-subtle)">
          <Kbd>Enter</Kbd>
          {gt`opens the agent in the queue`}
        </span>
      </nav>
    </section>
  );
}
