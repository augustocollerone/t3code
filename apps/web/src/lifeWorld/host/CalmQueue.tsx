import { useGT } from "gt-react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BellOffIcon,
  CheckIcon,
  ExternalLinkIcon,
  GripVerticalIcon,
  RedoIcon,
} from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { Kbd } from "~/components/ui/kbd";
import { useResizeDrag } from "~/hooks/useResizeDrag";
import type { AgentBrief, Initiative, WorldBrief } from "../brief/types";
import type { AgentDetail, AgentPaneProps, DetailProps } from "./AgentPane";
import { queueSection, summaryLines, type PaneTab, type QueueCursor } from "./calmLogic";
import {
  AgentAge,
  CompanyBadge,
  MetaRow,
  OnePagerChip,
  QueueCounter,
  StatusWord,
  SubAgentCount,
  useNeedHeadline,
  useSectionLabel,
} from "./calmParts";
import { RoomBand } from "./RoomBand";

export interface QueueViewProps {
  readonly brief: WorldBrief;
  readonly visible: ReadonlyArray<AgentBrief>;
  readonly cursor: QueueCursor<AgentBrief>;
  readonly canPrev: boolean;
  readonly canNext: boolean;
  readonly snoozedCount: number;
  readonly tab: PaneTab | null;
  readonly Pane: ComponentType<AgentPaneProps>;
  readonly Detail: ComponentType<DetailProps>;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
  readonly onSnooze: () => void;
  readonly onDone: () => void;
  readonly onShowSnoozed: () => void;
  readonly onTab: (tab: PaneTab) => void;
  readonly onOpenThread: (agent: AgentBrief) => void;
  readonly onOpenInitiative: (id: string) => void;
  readonly onShowInitiatives: () => void;
}

const WIDTH_KEY = "lifeWorld.calm.paneWidth";
const MIN_PANE = 420;
const DEFAULT_PANE = "56%";

function readWidth(): number | string {
  try {
    const width = Number(localStorage.getItem(WIDTH_KEY));
    if (Number.isFinite(width) && width >= MIN_PANE) return width;
  } catch {}
  return DEFAULT_PANE;
}

export function QueueView(props: QueueViewProps) {
  const { cursor } = props;
  if (cursor.kind === "empty") return <NothingNeedsYou {...props} />;
  const agent = cursor.kind === "agent" ? cursor.agent : null;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 max-[999px]:flex-col max-[999px]:overflow-y-auto">
      {agent ? (
        <props.Detail key={agent.key} agent={agent}>
          {(detail) => (
            <>
              <Briefing {...props} agent={agent} detail={detail} />
              <SplitPane>
                <props.Pane
                  agent={agent}
                  onePagers={detail.onePagers}
                  tab={props.tab}
                  onTab={props.onTab}
                  onLeave={(from) =>
                    from.ownerDocument
                      .querySelector<HTMLElement>("[data-lw-briefing]")
                      ?.focus({ preventScroll: true })
                  }
                  onOpenThread={() => props.onOpenThread(agent)}
                />
              </SplitPane>
            </>
          )}
        </props.Detail>
      ) : (
        <Briefing {...props} agent={null} detail={null} />
      )}
    </div>
  );
}

function SplitPane({ children }: { children: ReactNode }) {
  const gt = useGT();
  const [width, setWidth] = useState(readWidth);
  const commit = (value: number) => {
    setWidth(value);
    try {
      localStorage.setItem(WIDTH_KEY, String(value));
    } catch {}
  };
  const { ref: handleRef, ...resize } = useResizeDrag<HTMLButtonElement>((event) => {
    const pane = event.currentTarget.parentElement;
    if (!pane?.parentElement) return null;
    return {
      width: pane.getBoundingClientRect().width,
      edge: "left",
      bounds: { min: MIN_PANE, max: pane.parentElement.clientWidth * 0.72 },
      resize(next) {
        pane.style.width = `${next}px`;
        return next;
      },
      finish: commit,
    };
  });
  return (
    <div
      className="relative flex min-h-0 min-w-[min(420px,100%)] max-w-[72%] shrink-0 flex-col border-l border-(--lw-border) bg-(--lw-bg) max-[999px]:h-[85dvh] max-[999px]:w-full! max-[999px]:max-w-full max-[999px]:shrink-0 max-[999px]:border-t max-[999px]:border-l-0"
      style={{ width }}
    >
      <button
        type="button"
        aria-label={gt`Resize the chat pane`}
        className="absolute inset-y-0 -left-1.5 z-10 flex w-3 cursor-col-resize touch-none items-center justify-center text-(--lw-subtle) hover:bg-(--lw-accent)/20 focus-visible:bg-(--lw-accent)/25 max-[999px]:hidden"
        ref={handleRef}
        onPointerDown={resize.onPointerDown}
        onPointerMove={resize.onPointerMove}
        onPointerUp={resize.onPointerUp}
        onPointerCancel={resize.onPointerCancel}
        onLostPointerCapture={resize.onLostPointerCapture}
        onDoubleClick={() => {
          setWidth(DEFAULT_PANE);
          try {
            localStorage.removeItem(WIDTH_KEY);
          } catch {}
        }}
        onKeyDown={(event) => {
          const pane = event.currentTarget.parentElement;
          if (!pane?.parentElement || (event.key !== "ArrowLeft" && event.key !== "ArrowRight"))
            return;
          event.preventDefault();
          event.stopPropagation();
          const next = pane.clientWidth + (event.key === "ArrowLeft" ? 32 : -32);
          commit(Math.max(MIN_PANE, Math.min(next, pane.parentElement.clientWidth * 0.72)));
        }}
      >
        <GripVerticalIcon className="size-4 shrink-0" aria-hidden />
      </button>
      {children}
    </div>
  );
}

function Briefing(
  props: QueueViewProps & { agent: AgentBrief | null; detail: AgentDetail | null },
) {
  const gt = useGT();
  const { agent, cursor, visible } = props;
  const sectionLabel = useSectionLabel();
  const needHeadline = useNeedHeadline();
  const initiative = agent
    ? props.brief.initiatives.find((item) => item.id === agent.initiativeId)
    : undefined;
  const position = cursor.kind === "agent" ? cursor.index + 1 : null;
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    <section
      data-lw-briefing=""
      tabIndex={-1}
      aria-labelledby="lw-briefing-title"
      data-lw-calm=""
      className="dark flex min-h-0 min-w-0 flex-1 flex-col bg-(--lw-panel) outline-none focus-visible:ring-1 focus-visible:ring-(--lw-accent) focus-visible:ring-inset max-[999px]:flex-none"
    >
      {agent ? (
        <RoomBand
          occupants={[{ key: agent.key, status: agent.status, company: agent.model.company }]}
          activeKey={agent.key}
          className="h-[27%] max-h-80 min-h-32 max-[999px]:h-44"
        />
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-8 pt-5 pb-4 max-sm:px-4 2xl:gap-6 2xl:px-10 2xl:pt-6">
        {agent ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p className="flex items-center gap-3 font-mono text-base text-(--lw-muted) 2xl:text-lg">
                <span>
                  <span className="text-(--lw-text)">{position ? pad(position) : "--"}</span>
                  {" / "}
                  {pad(visible.length)}
                </span>
                <span aria-hidden>·</span>
                <span>{sectionLabel(queueSection(agent))}</span>
                <span aria-hidden>·</span>
                <AgentAge agent={agent} />
              </p>
              <StatusWord status={agent.status} />
            </div>
            <div className="space-y-2">
              {agent.need ? (
                <h2
                  id="lw-briefing-title"
                  className="text-3xl leading-tight font-semibold tracking-tight text-balance 2xl:text-4xl"
                >
                  {needHeadline(agent.need)}
                </h2>
              ) : null}
              {agent.need ? (
                <p className="text-xl leading-snug font-medium text-(--lw-muted) 2xl:text-2xl">
                  {agent.title}
                </p>
              ) : (
                <h2
                  id="lw-briefing-title"
                  className="text-3xl leading-tight font-semibold tracking-tight text-balance 2xl:text-4xl"
                >
                  {agent.title}
                </h2>
              )}
            </div>
            <div className="max-w-[62ch] space-y-2 text-xl leading-relaxed text-(--lw-text) 2xl:text-2xl 2xl:leading-relaxed">
              {summaryLines(props.detail?.summary ?? agent.summary, agent.title).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
            <AgentMeta
              agent={agent}
              initiative={initiative}
              onOpenInitiative={props.onOpenInitiative}
              onOnePager={props.detail?.onePagers.length ? () => props.onTab("pdf") : undefined}
            />
          </>
        ) : (
          <div className="my-auto max-w-xl space-y-3">
            <h2 id="lw-briefing-title" className="text-3xl font-semibold 2xl:text-4xl">
              {gt`This agent finished and left the queue`}
            </h2>
            <p className="text-xl text-(--lw-muted)">
              {gt`Its thread was settled or archived. Move on when you are ready.`}
            </p>
          </div>
        )}
      </div>
      <QueueNav {...props} agent={agent} />
    </section>
  );
}

function AgentMeta({
  agent,
  initiative,
  onOpenInitiative,
  onOnePager,
}: {
  agent: AgentBrief;
  initiative: Initiative | undefined;
  onOpenInitiative: (id: string) => void;
  onOnePager: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <MetaRow>
      <span className="inline-flex items-center gap-2">
        <CompanyBadge company={agent.model.company} />
        <span className="text-(--lw-text)">{agent.model.label}</span>
        {agent.model.harness && <span>{gt`via ${{ harness: agent.model.harness }}`}</span>}
      </span>
      <SubAgentCount count={agent.subAgentCount} />
      {initiative && (
        <button
          type="button"
          onClick={() => onOpenInitiative(initiative.id)}
          className="inline-flex min-h-11 cursor-pointer items-center text-(--lw-text) underline decoration-(--lw-border-strong) underline-offset-4 hover:decoration-(--lw-accent) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--lw-accent)"
        >
          {initiative.name}
        </button>
      )}
      {agent.branch && <span className="font-mono break-all">{agent.branch}</span>}
      {onOnePager && <OnePagerChip onClick={onOnePager} />}
    </MetaRow>
  );
}

function QueueNav(props: QueueViewProps & { agent: AgentBrief | null }) {
  const gt = useGT();
  const { agent } = props;
  return (
    <nav
      aria-label={gt`Queue`}
      className="shrink-0 space-y-2 border-t border-(--lw-border) px-8 py-3 max-sm:px-4 2xl:px-10 2xl:py-4"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="tv" disabled={!props.canPrev} onClick={props.onPrev}>
            <ArrowLeftIcon aria-hidden />
            {gt({ context: "previous agent" })`Prev`}
            <Kbd variant="tv">K</Kbd>
          </Button>
          <Button variant="outline" size="tv" disabled={!props.canNext} onClick={props.onNext}>
            {gt({ context: "next agent" })`Next`}
            <ArrowRightIcon aria-hidden />
            <Kbd variant="tv">J</Kbd>
          </Button>
        </div>
        {agent && (
          <div className="flex flex-wrap items-center gap-1.5">
            {agent.need === "review" && (
              <Button variant="ghost" size="tv" onClick={props.onDone}>
                <CheckIcon aria-hidden />
                {gt`Done · reviewed`}
                <Kbd variant="tv">D</Kbd>
              </Button>
            )}
            <Button variant="ghost" size="tv" onClick={props.onSkip}>
              <RedoIcon aria-hidden />
              {gt({ context: "move agent to the end of the queue" })`Skip`}
              <Kbd variant="tv">S</Kbd>
            </Button>
            <Button variant="ghost" size="tv" onClick={props.onSnooze}>
              <BellOffIcon aria-hidden />
              {gt({ context: "hide agent for this session" })`Snooze`}
              <Kbd variant="tv">Z</Kbd>
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 text-base text-(--lw-subtle)">
        {props.snoozedCount > 0 && (
          <SnoozedNote count={props.snoozedCount} onShow={props.onShowSnoozed} />
        )}
        <ShortcutHint />
        {agent && (
          <Button
            variant="ghost"
            size="tv"
            className="ms-auto"
            onClick={() => props.onOpenThread(agent)}
          >
            <ExternalLinkIcon aria-hidden />
            {gt`Open full thread`}
          </Button>
        )}
      </div>
    </nav>
  );
}

function SnoozedNote({ count, onShow }: { count: number; onShow: () => void }) {
  const gt = useGT();
  return (
    <span className="inline-flex items-center gap-1 font-mono">
      {gt`${{ count }} snoozed`}
      <span aria-hidden>·</span>
      <Button variant="ghost-muted" size="tv" onClick={onShow}>
        {gt({ context: "bring snoozed agents back" })`Show`}
      </Button>
    </span>
  );
}

function ShortcutHint() {
  const gt = useGT();
  const item = (keys: ReactNode, label: string) => (
    <span className="inline-flex min-h-8 items-center gap-1.5">
      {keys}
      <span>{label}</span>
    </span>
  );
  return (
    <p className="flex flex-wrap items-center gap-x-4">
      {item(
        <>
          <Kbd>←</Kbd>
          <Kbd>→</Kbd>
        </>,
        gt`move`,
      )}
      {item(
        <>
          <Kbd>C</Kbd>
          <Kbd>P</Kbd>
        </>,
        gt`chat or PDF`,
      )}
      {item(<Kbd>Esc</Kbd>, gt`leave chat`)}
    </p>
  );
}

function NothingNeedsYou(props: QueueViewProps) {
  const gt = useGT();
  return (
    <section
      data-lw-briefing=""
      tabIndex={-1}
      aria-labelledby="lw-empty-title"
      data-lw-calm=""
      className="dark flex min-h-0 flex-1 items-center justify-center bg-(--lw-panel) p-8 outline-none"
    >
      <div className="max-w-xl space-y-5">
        <svg viewBox="0 0 12 12" aria-hidden className="size-6 text-(--lw-green)">
          <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <h2 id="lw-empty-title" className="text-4xl font-semibold tracking-tight 2xl:text-5xl">
          {gt`Nothing needs you`}
        </h2>
        <p className="text-xl text-(--lw-muted) 2xl:text-2xl">
          {props.snoozedCount > 0
            ? gt`The agents you snoozed stay out of sight until you bring them back.`
            : gt`No agent is in the queue right now.`}
        </p>
        <QueueCounter counts={props.brief.counts} />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="tv" onClick={props.onShowInitiatives}>
            {gt`See initiatives`}
            <Kbd variant="tv">2</Kbd>
          </Button>
          {props.snoozedCount > 0 && (
            <SnoozedNote count={props.snoozedCount} onShow={props.onShowSnoozed} />
          )}
        </div>
      </div>
    </section>
  );
}
