import { useGT } from "gt-react";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentType,
  type KeyboardEvent,
} from "react";
import { Kbd } from "~/components/ui/kbd";
import { cn } from "~/lib/utils";
import "../calm.css";
import type { AgentBrief, WorldBrief } from "../brief/types";
import { BriefDetail, type AgentPaneProps, type DetailProps } from "./AgentPane";
import {
  afterRemoval,
  applyHeldReviews,
  releaseHold,
  trackHeldReviews,
  type HeldReview,
  type HeldReviews,
  pageShortcut,
  pageWindow,
  pushSkipped,
  queueCursor,
  stepKey,
  visibleQueue,
  type PaneTab,
} from "./calmLogic";
import { QueueCounter } from "./calmParts";
import {
  FOCUS_PAGE_SIZE,
  InitiativeFocus,
  InitiativeOverview,
  OVERVIEW_LIMIT,
} from "./CalmInitiatives";
import { QueueView } from "./CalmQueue";

export type WorldView = "queue" | "initiatives";

export interface CalmLocation {
  readonly view: WorldView;
  readonly initiative?: string | undefined;
  readonly agent?: string | undefined;
}

export interface CalmWorldProps {
  readonly brief: WorldBrief;
  readonly location: CalmLocation;
  /** `replace` for moves inside one view, so Back leaves the page instead of replaying them. */
  readonly onNavigate: (next: CalmLocation, replace: boolean) => void;
  readonly Pane: ComponentType<AgentPaneProps>;
  /** Per on-screen agent: richer summary and one-pagers from thread detail. */
  readonly Detail?: ComponentType<DetailProps>;
  readonly onOpenThread: (agent: AgentBrief) => void;
  /** The page header element, e.g. one that reserves the desktop title bar. */
  readonly Header?: ComponentType<ComponentPropsWithoutRef<"header">>;
  /** True while a native popup or palette owns the keyboard. */
  readonly keyboardHeld?: () => boolean;
  readonly initialTab?: PaneTab | undefined;
  readonly notice?: string | null;
}

const SNOOZED_KEY = "lifeWorld.calm.snoozed";
const SKIPPED_KEY = "lifeWorld.calm.skipped";
const HELD_KEY = "lifeWorld.calm.heldReviews";

function readHeld(): HeldReviews {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(HELD_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const held: Record<string, HeldReview> = {};
    for (const [key, hold] of Object.entries(value)) {
      if (hold && typeof hold === "object" && typeof hold.since === "string")
        held[key] = {
          since: hold.since,
          state: typeof hold.state === "string" ? hold.state : null,
        };
    }
    return held;
  } catch {
    return {};
  }
}

function writeHeld(held: HeldReviews) {
  try {
    sessionStorage.setItem(HELD_KEY, JSON.stringify(held));
  } catch {}
}

function readKeys(key: string): ReadonlyArray<string> {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeKeys(key: string, keys: ReadonlyArray<string>) {
  try {
    sessionStorage.setItem(key, JSON.stringify(keys));
  } catch {}
}

function PlainHeader({ className, ...props }: ComponentPropsWithoutRef<"header">) {
  return <header className={cn("h-14 px-4", className)} {...props} />;
}

export function CalmWorld(props: CalmWorldProps) {
  const gt = useGT();
  const { location } = props;
  const Header = props.Header ?? PlainHeader;
  const root = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(() => trackHeldReviews(readHeld(), props.brief));
  const [snoozed, setSnoozed] = useState(() => readKeys(SNOOZED_KEY));
  const [skipped, setSkipped] = useState(() => readKeys(SKIPPED_KEY));
  const [tabChoice, setTabChoice] = useState<{ key: string; tab: PaneTab } | null>(null);
  const [initialTab] = useState(props.initialTab);
  const [lastIndex, setLastIndex] = useState(0);
  const [announced, setAnnounced] = useState<{ key: string; text: string } | null>(null);
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [pageOf, setPageOf] = useState<{ id: string; page: number } | null>(null);

  const tracked = trackHeldReviews(held, props.brief);
  if (tracked !== held) {
    setHeld(tracked);
    writeHeld(tracked);
  }
  const brief = applyHeldReviews(props.brief, tracked);
  const snoozedSet = new Set(snoozed);
  const visible = visibleQueue(brief.queue, skipped, snoozedSet);
  const cursor = queueCursor(visible, location.agent, lastIndex);
  const current = cursor.kind === "agent" ? cursor.agent : null;
  if (cursor.kind === "agent" && cursor.index !== lastIndex) setLastIndex(cursor.index);
  if (current && announced?.key !== current.key) {
    setAnnounced({
      key: current.key,
      text: gt`Agent ${{ position: cursor.kind === "agent" ? cursor.index + 1 : 0 }} of ${{ total: visible.length }}: ${{ title: current.title }}`,
    });
  }
  const tab: PaneTab | null =
    current && tabChoice?.key === current.key ? tabChoice.tab : (initialTab ?? null);
  const Detail = props.Detail ?? BriefDetail;

  const agentsByKey = new Map(brief.queue.map((agent) => [agent.key, agent]));
  const initiative =
    location.view === "initiatives" && location.initiative
      ? brief.initiatives.find((item) => item.id === location.initiative)
      : undefined;
  const initiativeAgents = initiative
    ? initiative.agentKeys.flatMap((key) => agentsByKey.get(key) ?? [])
    : [];
  const win = pageWindow(
    initiativeAgents.length,
    FOCUS_PAGE_SIZE,
    pageOf && pageOf.id === initiative?.id ? pageOf.page : 0,
  );
  const overviewCount = Math.min(brief.initiatives.length, OVERVIEW_LIMIT);

  const goAgent = (key: string | null) => {
    if (key) props.onNavigate({ view: "queue", agent: key }, true);
  };
  const setView = (view: WorldView) => {
    if (view === location.view) return;
    props.onNavigate({ view, agent: location.agent }, false);
  };
  const skip = () => {
    if (!current || cursor.kind !== "agent") return;
    const nextSkipped = pushSkipped(skipped, current.key);
    setSkipped(nextSkipped);
    writeKeys(SKIPPED_KEY, nextSkipped);
    goAgent(afterRemoval(visibleQueue(brief.queue, nextSkipped, snoozedSet), cursor.index));
  };
  const snooze = () => {
    if (!current || cursor.kind !== "agent") return;
    const nextSnoozed = [...snoozed, current.key];
    setSnoozed(nextSnoozed);
    writeKeys(SNOOZED_KEY, nextSnoozed);
    const nextHeld = releaseHold(tracked, current.key);
    setHeld(nextHeld);
    writeHeld(nextHeld);
    const next = afterRemoval(
      visibleQueue(brief.queue, skipped, new Set(nextSnoozed)),
      cursor.index,
    );
    if (next) goAgent(next);
    else props.onNavigate({ view: "queue", agent: undefined }, true);
  };
  const done = () => {
    if (current?.need !== "review" || cursor.kind !== "agent") return;
    const nextHeld = releaseHold(tracked, current.key);
    setHeld(nextHeld);
    writeHeld(nextHeld);
    const rest = visibleQueue(applyHeldReviews(props.brief, nextHeld).queue, skipped, snoozedSet);
    goAgent(
      afterRemoval(
        rest.filter((agent) => agent.key !== current.key),
        cursor.index,
      ),
    );
  };
  const showSnoozed = () => {
    setSnoozed([]);
    writeKeys(SNOOZED_KEY, []);
  };
  const openAgent = (key: string) => {
    if (snoozed.includes(key)) {
      const nextSnoozed = snoozed.filter((other) => other !== key);
      setSnoozed(nextSnoozed);
      writeKeys(SNOOZED_KEY, nextSnoozed);
    }
    props.onNavigate({ view: "queue", agent: key }, false);
  };
  const chooseTab = (next: PaneTab) => {
    if (current) setTabChoice({ key: current.key, tab: next });
  };
  const openInitiative = (id: string) =>
    props.onNavigate({ view: "initiatives", initiative: id, agent: location.agent }, false);
  const focusCard = (index: number) => {
    setSelected(index);
    root.current?.querySelector<HTMLElement>(`[data-lw-card="${index}"]`)?.focus();
  };
  const setPage = (page: number) => {
    if (initiative)
      setPageOf({
        id: initiative.id,
        page: pageWindow(initiativeAgents.length, FOCUS_PAGE_SIZE, page).page,
      });
  };

  const onShortcut = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (props.keyboardHeld?.()) return;
    const action = pageShortcut(event);
    if (!action) return;
    const handled = (() => {
      switch (action) {
        case "queue":
          setView("queue");
          return true;
        case "initiatives":
          setView("initiatives");
          return true;
        case "toggle":
          setView(location.view === "queue" ? "initiatives" : "queue");
          return true;
        default:
          break;
      }
      if (location.view === "queue") {
        switch (action) {
          case "next":
            goAgent(stepKey(visible, cursor, 1));
            return true;
          case "prev":
            goAgent(stepKey(visible, cursor, -1));
            return true;
          case "skip":
            skip();
            return true;
          case "snooze":
            snooze();
            return true;
          case "done":
            done();
            return current?.need === "review";
          case "chat":
            chooseTab("chat");
            return true;
          case "pdf":
            chooseTab("pdf");
            return true;
          default:
            return false;
        }
      }
      if (initiative) {
        switch (action) {
          case "next":
            setPage(win.page + 1);
            return true;
          case "prev":
            setPage(win.page - 1);
            return true;
          case "back":
            props.onNavigate({ view: "initiatives", agent: location.agent }, false);
            return true;
          default:
            return false;
        }
      }
      switch (action) {
        case "next":
          if (overviewCount) focusCard(Math.min(selected + 1, overviewCount - 1));
          return true;
        case "prev":
          if (overviewCount) focusCard(Math.max(selected - 1, 0));
          return true;
        case "open": {
          const target = brief.initiatives[selected];
          if (target) openInitiative(target.id);
          return !!target;
        }
        default:
          return false;
      }
    })();
    if (handled) event.preventDefault();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- page shortcuts listen on the window that shows the page
  useEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (!view) return;
    const listener = (event: globalThis.KeyboardEvent) => onShortcut(event);
    view.addEventListener("keydown", listener);
    return () => view.removeEventListener("keydown", listener);
  }, []);

  const onToggleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = location.view === "queue" ? "initiatives" : "queue";
    setView(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-view="${next}"]`)?.focus();
  };
  const option = (view: WorldView, label: string, key: string) => (
    <button
      type="button"
      role="radio"
      data-view={view}
      aria-checked={location.view === view}
      tabIndex={location.view === view ? 0 : -1}
      onClick={() => setView(view)}
      className={cn(
        "inline-flex h-11 cursor-pointer items-center gap-2 border-b-2 border-transparent px-4 text-base font-medium transition-colors duration-150 2xl:text-lg",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--lw-accent)",
        location.view === view
          ? "bg-(--lw-raised) text-(--lw-text) border-(--lw-accent)"
          : "text-(--lw-muted) hover:text-(--lw-text)",
      )}
    >
      {label}
      <Kbd>{key}</Kbd>
    </button>
  );

  return (
    <div
      ref={root}
      data-lw-root=""
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-(--lw-bg)"
    >
      <Header
        data-lw-calm=""
        className="dark flex shrink-0 items-center gap-4 border-b border-(--lw-border) bg-(--lw-bg) text-(--lw-text)"
      >
        <h1 className="shrink-0 text-lg font-semibold tracking-tight 2xl:text-xl">{gt`Life World`}</h1>
        <div
          role="radiogroup"
          aria-label={gt`View`}
          className="flex border border-(--lw-border)"
          onKeyDown={onToggleKey}
        >
          {option("queue", gt`CEO Queue`, "1")}
          {option("initiatives", gt`Initiatives`, "2")}
        </div>
        {props.notice && (
          <span role="status" className="truncate text-base text-(--lw-muted)">
            {props.notice}
          </span>
        )}
        <div className="ms-auto max-md:hidden">
          <QueueCounter counts={brief.counts} />
        </div>
      </Header>
      <p aria-live="polite" className="sr-only">
        {location.view === "queue" ? (announced?.text ?? "") : ""}
      </p>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {location.view === "queue" ? (
          <QueueView
            brief={brief}
            visible={visible}
            cursor={cursor}
            canPrev={stepKey(visible, cursor, -1) !== null}
            canNext={stepKey(visible, cursor, 1) !== null}
            snoozedCount={snoozed.filter((key) => agentsByKey.has(key)).length}
            tab={tab}
            Pane={props.Pane}
            Detail={Detail}
            onPrev={() => goAgent(stepKey(visible, cursor, -1))}
            onNext={() => goAgent(stepKey(visible, cursor, 1))}
            onSkip={skip}
            onSnooze={snooze}
            onDone={done}
            onShowSnoozed={showSnoozed}
            onTab={chooseTab}
            onOpenThread={props.onOpenThread}
            onOpenInitiative={openInitiative}
            onShowInitiatives={() => setView("initiatives")}
          />
        ) : initiative ? (
          <InitiativeFocus
            key={initiative.id}
            initiative={initiative}
            agents={initiativeAgents}
            Detail={Detail}
            window={win}
            onBack={() => props.onNavigate({ view: "initiatives", agent: location.agent }, false)}
            onPage={setPage}
            onOpenAgent={openAgent}
          />
        ) : (
          <InitiativeOverview
            brief={brief}
            agentsByKey={agentsByKey}
            selected={Math.min(selected, Math.max(0, overviewCount - 1))}
            expanded={expanded}
            onExpand={() => setExpanded(true)}
            onSelect={setSelected}
            onOpen={openInitiative}
          />
        )}
      </main>
    </div>
  );
}
