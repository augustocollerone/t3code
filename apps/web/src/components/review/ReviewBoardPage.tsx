import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import { htmlRenderFromToolItem } from "@t3tools/shared/toolOutput";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import * as Option from "effect/Option";
import { ExternalLinkIcon, InboxIcon } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { isElectron } from "~/env";
import { useOpenInSystemBrowser } from "../../browser/useOpenInSystemBrowser";
import { cn, newMessageId } from "../../lib/utils";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useThreadActions } from "../../hooks/useThreadActions";
import {
  useDelegatedUnderParent,
  useProjects,
  useQuietThreadShells,
  useServerConfigs,
} from "../../state/entities";
import { threadEnvironment, useEnvironmentThread } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { buildThreadRouteParams } from "../../threadRoutes";
import ChatMarkdown from "../ChatMarkdown";
import { HtmlRenderFrame } from "../chat/HtmlRenderFrame";
import { resolveSnoozePresets } from "../Sidebar.snooze";
import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SidebarInset, useSidebar } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  decisionsReply,
  mediaMarkdown,
  readDeliverable,
  type DeliverableMedia,
  type ReviewDeliverable,
} from "./reviewDeliverable";
import { orderReviewQueue, type ReviewQueueEntry, type ReviewStatus } from "./reviewQueue";

type Tab = "media" | "live" | "decisions" | "message";

/** Sofa-distance type scale; the extra step is for a native 4K viewport. */
const TITLE = "font-semibold text-4xl leading-tight 2xl:text-5xl min-[2400px]:text-6xl";
const BODY = "text-xl leading-relaxed 2xl:text-2xl min-[2400px]:text-3xl";
const META = "text-lg 2xl:text-xl min-[2400px]:text-2xl";

function lastAssistantText(projection: OrchestrationV2ThreadProjection | null): string | null {
  if (projection === null) return null;
  for (let index = projection.messages.length - 1; index >= 0; index--) {
    const message = projection.messages[index]!;
    if (message.role === "user") return null;
    if (message.role === "assistant" && message.text.trim() !== "") return message.text;
  }
  return null;
}

/** html_render outputs since the user's last message. */
function latestHtmlRenders(projection: OrchestrationV2ThreadProjection | null) {
  if (projection === null) return [];
  const renders = [];
  for (let index = projection.turnItems.length - 1; index >= 0; index--) {
    const item = projection.turnItems[index]!;
    if (item.type === "user_message") break;
    if (item.type !== "dynamic_tool") continue;
    const render = htmlRenderFromToolItem(item);
    if (render !== undefined) renders.unshift(render);
  }
  return renders;
}

function isLoopbackUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function useReviewQueue(): ReadonlyArray<ReviewQueueEntry> {
  const threads = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const serverConfigs = useServerConfigs();
  const now = useNowMinute();
  const partition = partitionThreadList({
    threads,
    now,
    delegatedUnderParent,
    snoozeEnvironmentIds: serverConfigs,
    settlementEnvironmentIds: serverConfigs,
    workingShelfEnabled: true,
    isWorking: isThreadWorking,
  });
  return orderReviewQueue([...partition.pinnedThreads, ...partition.activeThreads]);
}

function entryKey(entry: ReviewQueueEntry) {
  return scopedThreadKey(scopeThreadRef(entry.thread.environmentId, entry.thread.id));
}

export function ReviewBoardPage() {
  const gt = useGT();
  const queue = useReviewQueue();
  const projects = useProjects();
  const sidebar = useSidebar();
  // The queue rail replaces the thread list here; leaving gives the sidebar back.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- collapses the app sidebar while the board is open and restores it after
  useEffect(() => {
    const wasOpen = sidebar.open && !sidebar.isMobile;
    if (wasOpen) sidebar.setOpen(false);
    return () => {
      if (wasOpen) sidebar.setOpen(true);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- once per visit to the board
  }, []);
  const [cursor, setCursor] = useState<{ key: string | null; index: number }>({
    key: null,
    index: 0,
  });
  const keyed = queue.map(entryKey);
  // Keep the card the user is on; when it leaves the queue, the next one slides into its place.
  const found = cursor.key === null ? -1 : keyed.indexOf(cursor.key);
  const index =
    queue.length === 0 ? 0 : Math.min(found >= 0 ? found : cursor.index, queue.length - 1);
  const entry = queue[index] ?? null;
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(next, queue.length - 1));
    setCursor({ key: keyed[clamped] ?? null, index: clamped });
  };
  const projectOf = (item: ReviewQueueEntry) =>
    projects.find(
      (project) =>
        project.environmentId === item.thread.environmentId && project.id === item.thread.projectId,
    );
  const projectTitle = (item: ReviewQueueEntry) => projectOf(item)?.title;

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="gap-3 border-b">
          <InboxIcon className="size-4 text-muted-foreground" />
          <h1 className="font-medium text-sm">{gt`Review`}</h1>
          <span className="font-mono text-muted-foreground text-xs">
            {queue.length === 0 ? "0" : `${index + 1} / ${queue.length}`}
          </span>
        </WorkspacePageHeader>
        <div className="flex min-h-0 flex-1">
          {queue.length > 0 ? (
            <QueueRail
              queue={queue}
              keys={keyed}
              index={index}
              projectTitle={projectTitle}
              onSelect={go}
            />
          ) : null}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {entry === null ? (
              <div className="m-auto flex flex-col items-center gap-3 text-center">
                <p className={TITLE}>{gt`Nothing waits on you`}</p>
                <p className={cn(BODY, "text-muted-foreground")}>
                  {gt`Finished threads that need an answer, a review or a decision show up here.`}
                </p>
              </div>
            ) : (
              <ReviewEntry
                key={keyed[index]}
                entry={entry}
                projectTitle={projectTitle(entry)}
                projectRoot={projectOf(entry)?.workspaceRoot}
                hasPrevious={index > 0}
                hasNext={index < queue.length - 1}
                onPrevious={() => go(index - 1)}
                onNext={() => go(index + 1)}
              />
            )}
          </main>
        </div>
      </div>
    </SidebarInset>
  );
}

function QueueRail(props: {
  readonly queue: ReadonlyArray<ReviewQueueEntry>;
  readonly keys: ReadonlyArray<string>;
  readonly index: number;
  readonly projectTitle: (entry: ReviewQueueEntry) => string | undefined;
  readonly onSelect: (index: number) => void;
}) {
  const gt = useGT();
  return (
    <nav className="hidden w-72 shrink-0 flex-col gap-1 overflow-y-auto border-e p-3 xl:flex 2xl:w-96 2xl:p-4">
      <div className="flex items-center gap-2 px-2 pb-2 text-muted-foreground text-sm 2xl:text-base">
        <span>{gt`Waiting on you`}</span>
        <span className="ms-auto flex gap-1">
          <Kbd variant="tv" aria-hidden>
            ←
          </Kbd>
          <Kbd variant="tv" aria-hidden>
            →
          </Kbd>
        </span>
      </div>
      {props.queue.map((item, itemIndex) => {
        const active = itemIndex === props.index;
        return (
          <button
            key={props.keys[itemIndex]}
            ref={active ? (node) => node?.scrollIntoView({ block: "nearest" }) : undefined}
            type="button"
            tabIndex={-1}
            onClick={() => props.onSelect(itemIndex)}
            className={cn(
              "flex flex-col gap-1 rounded-xl border-2 px-3 py-2.5 text-start 2xl:px-4 2xl:py-3",
              active ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted",
            )}
          >
            <span className="flex items-center gap-2">
              <StatusPill status={item.status} />
              <span className="ms-auto font-mono text-muted-foreground text-xs 2xl:text-sm">
                {formatRelativeTimeLabel(item.waitingSince)}
              </span>
            </span>
            <span className="line-clamp-2 font-medium text-base 2xl:text-lg">
              {item.thread.title}
            </span>
            <span className="truncate text-muted-foreground text-sm 2xl:text-base">
              {props.projectTitle(item)}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function ReviewEntry(props: {
  readonly entry: ReviewQueueEntry;
  readonly projectTitle: string | undefined;
  readonly projectRoot: string | undefined;
  readonly hasPrevious: boolean;
  readonly hasNext: boolean;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
}) {
  const { thread, status } = props.entry;
  const gt = useGT();
  const navigate = useNavigate();
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const detail = useEnvironmentThread(thread.environmentId, thread.id);
  const projection = Option.getOrNull(detail.data);
  const text = lastAssistantText(projection) ?? thread.source.latestVisibleMessage?.text ?? "";
  const deliverable = readDeliverable(text);
  const htmlRenders = latestHtmlRenders(projection);
  const cwd = thread.worktreePath ?? props.projectRoot;
  const tabs = availableTabs(deliverable, htmlRenders.length > 0);
  const asked = status === "approval" || status === "input" || status === "request";
  const [open, setOpen] = useState(false);
  // Null until the user picks one, so the first tab follows the detail as it loads.
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const tab = chosenTab !== null && tabs.includes(chosenTab) ? chosenTab : tabs[0]!;
  const [rawMediaIndex, setMediaIndex] = useState(0);
  const [decisionIndex, setDecisionIndex] = useState(0);
  const [picks, setPicks] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const actions = useThreadActions();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const openExternal = useOpenInSystemBrowser(thread.environmentId);

  const openThread = () =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  const settle = () => void actions.settleThread(threadRef);
  const snooze = () => {
    const preset = resolveSnoozePresets(new Date(), timestampFormat, thread.environmentId)[0];
    if (preset) void actions.snoozeThread(threadRef, preset.snoozedUntil);
  };
  const outgoing = decisionsReply(deliverable.decisions, picks, reply);
  const send = async () => {
    if (outgoing === "" || sending) return;
    setSending(true);
    const result = await startTurn({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        message: { messageId: newMessageId(), role: "user", text: outgoing, attachments: [] },
        runtimeMode: thread.runtimeMode,
        interactionMode: thread.interactionMode,
        dispatchMode: "auto",
        createdAt: new Date().toISOString(),
      },
    });
    setSending(false);
    if (result._tag === "Success") {
      setReply("");
      replyRef.current?.blur();
    }
  };
  const tabIndex = Math.max(0, tabs.indexOf(tab));
  const galleryCount = deliverable.media.length + htmlRenders.length;
  // The gallery can shrink while the detail reloads; keep the index on an item that exists.
  const mediaIndex = Math.min(rawMediaIndex, Math.max(0, galleryCount - 1));
  const decision = deliverable.decisions[decisionIndex];
  const focusDecision = (next: number) => {
    setDecisionIndex(next);
    paneRef.current
      ?.querySelector(`[data-decision="${next}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const typing =
      target !== null &&
      (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable);
    if (typing) {
      if (event.key === "Escape") target.blur();
      return;
    }
    if (target?.closest("[role=dialog]")) return;
    // A held key repeats; only navigation may repeat, never an action.
    // A held key repeats; only the board's own actions are guarded, so arrows and scroll keys still repeat.
    const action = event.key === "Enter" || /^[rRsSzZoO1-9]$/.test(event.key);
    const handled = () => event.preventDefault();
    if (event.repeat && action) {
      handled();
      return;
    }
    switch (event.key) {
      case "ArrowLeft":
        handled();
        if (open) setTab(tabs[Math.max(0, tabIndex - 1)]!);
        else props.onPrevious();
        return;
      case "ArrowRight":
        handled();
        if (open) setTab(tabs[Math.min(tabs.length - 1, tabIndex + 1)]!);
        else props.onNext();
        return;
      case "ArrowUp":
      case "ArrowDown": {
        const step = event.key === "ArrowUp" ? -1 : 1;
        handled();
        const nextMedia = mediaIndex + step;
        // At either end of the gallery, the arrows scroll the item instead, so tall ones stay reachable.
        if (open && tab === "media" && nextMedia >= 0 && nextMedia < galleryCount) {
          setMediaIndex(nextMedia);
        } else if (open && tab === "decisions" && deliverable.decisions.length > 0) {
          focusDecision(
            Math.max(0, Math.min(deliverable.decisions.length - 1, decisionIndex + step)),
          );
        } else {
          const pane = paneRef.current;
          pane?.scrollBy({ top: step * pane.clientHeight * 0.6 });
        }
        return;
      }
      case "Enter":
        // The board owns Enter, so a button left focused by a click never takes it over.
        handled();
        if (outgoing !== "") void send();
        else if (!open) setOpen(true);
        else if (tab === "live" && deliverable.live[0]) void openExternal(deliverable.live[0].url);
        return;
      case "Escape":
        if (open) {
          handled();
          setOpen(false);
        }
        return;
      case "r":
      case "R":
        handled();
        replyRef.current?.focus();
        return;
      case "s":
      case "S":
        handled();
        settle();
        return;
      case "z":
      case "Z":
        handled();
        snooze();
        return;
      case "o":
      case "O":
        handled();
        openThread();
        return;
    }
    if (open && tab === "decisions" && decision && /^[1-9]$/.test(event.key)) {
      const option = decision.options[Number(event.key) - 1];
      if (!option) return;
      handled();
      setPicks((current) => new Map(current).set(decision.id, option.id));
      focusDecision(Math.min(deliverable.decisions.length - 1, decisionIndex + 1));
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- page-wide keys drive the board from a keyboard or a mapped controller
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const title = deliverable.title ?? thread.title;
  const hero = deliverable.media.find((item) => item.type !== "file");
  const heroRender = hero === undefined ? htmlRenders[0] : undefined;
  const media = deliverable.media[mediaIndex];
  const render =
    media === undefined ? htmlRenders[mediaIndex - deliverable.media.length] : undefined;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[110rem] flex-1 flex-col gap-5 p-6 2xl:gap-8 2xl:px-16 2xl:py-10">
      <div className={cn("flex flex-wrap items-center gap-3 text-muted-foreground", META)}>
        <StatusPill status={status} large />
        <span>{props.projectTitle}</span>
        <span aria-hidden>·</span>
        <span className="truncate">{thread.title}</span>
        <span className="ms-auto font-mono">
          {formatRelativeTimeLabel(props.entry.waitingSince)}
        </span>
      </div>

      {!open ? (
        <section className="grid min-h-0 gap-8 rounded-3xl border bg-card p-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] 2xl:gap-12 2xl:p-12">
          <div className="flex min-w-0 flex-col gap-5 2xl:gap-7">
            <h2 className={TITLE}>{title}</h2>
            {asked ? (
              <p className={cn(BODY, "font-medium text-warning-foreground")}>
                {gt`This thread asked you something. Open the thread to answer it.`}
              </p>
            ) : null}
            {deliverable.summary ? (
              <p className={cn(BODY, "line-clamp-4 max-w-[65ch] text-muted-foreground")}>
                {deliverable.summary}
              </p>
            ) : null}
            {deliverable.next ? (
              <p className={cn(META, "max-w-[65ch]")}>
                <span className="font-medium">{gt`Next:`}</span> {deliverable.next}
              </p>
            ) : null}
            <div className={cn("flex flex-wrap gap-2", META)}>
              {galleryCount > 0 ? <Chip>{gt`${galleryCount} media`}</Chip> : null}
              {deliverable.live.length > 0 ? <Chip>{gt`Live UI`}</Chip> : null}
              {deliverable.decisions.length > 0 ? (
                <Chip>{gt`${deliverable.decisions.length} decisions`}</Chip>
              ) : null}
              {!deliverable.structured ? <Chip muted>{gt`No deliverable block`}</Chip> : null}
            </div>
          </div>
          {hero || heroRender ? (
            <div className="flex min-w-0 items-center justify-center">
              {hero ? (
                <MediaFrame item={hero} cwd={cwd} thread={thread} size="hero" />
              ) : heroRender ? (
                <div className="max-h-[50dvh] w-full overflow-hidden">
                  <HtmlRenderFrame
                    environmentId={thread.environmentId}
                    htmlRender={heroRender}
                    threadRef={threadRef}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist">
            <ActionButton variant="outline" shortcut="Esc" onClick={() => setOpen(false)}>
              {gt`Back`}
            </ActionButton>
            <span className="mx-2 h-8 w-px bg-border" aria-hidden />
            <Kbd variant="tv" aria-hidden>
              ←
            </Kbd>
            {tabs.map((candidate) => (
              <Button
                key={candidate}
                role="tab"
                aria-selected={candidate === tab}
                variant={candidate === tab ? "default" : "ghost"}
                size="tv"
                onClick={() => setTab(candidate)}
              >
                {tabLabel(candidate, gt)}
              </Button>
            ))}
            <Kbd variant="tv" aria-hidden>
              →
            </Kbd>
          </div>
          <div
            ref={paneRef}
            className="min-h-0 flex-1 overflow-auto rounded-3xl border bg-card p-6 2xl:p-10"
          >
            {tab === "media" && galleryCount > 0 ? (
              <div className="flex h-full flex-col gap-4">
                <div className={cn("flex items-center gap-3 text-muted-foreground", META)}>
                  <span className="font-mono">{`${mediaIndex + 1} / ${galleryCount}`}</span>
                  <Kbd variant="tv" aria-hidden>
                    ↑
                  </Kbd>
                  <Kbd variant="tv" aria-hidden>
                    ↓
                  </Kbd>
                  <span className="text-foreground">{media?.caption ?? render?.title}</span>
                </div>
                <div className="flex min-h-0 flex-1 justify-center">
                  {media ? (
                    <MediaFrame
                      key={media.path}
                      item={media}
                      cwd={cwd}
                      thread={thread}
                      size="full"
                    />
                  ) : render ? (
                    <div className="w-full">
                      <HtmlRenderFrame
                        key={render.attachmentId}
                        environmentId={thread.environmentId}
                        htmlRender={render}
                        threadRef={threadRef}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {tab === "live" ? (
              <div className="flex h-full flex-col gap-4">
                {deliverable.live.map((live, liveIndex) => (
                  <div key={live.url} className="flex min-h-0 flex-1 flex-col gap-3">
                    <div className={cn("flex items-center gap-3", META)}>
                      <span className="font-medium">{live.label ?? live.url}</span>
                      <ActionButton
                        variant="outline"
                        shortcut={liveIndex === 0 && outgoing === "" ? "Enter" : undefined}
                        onClick={() => void openExternal(live.url)}
                      >
                        <ExternalLinkIcon />
                        {gt`Open in browser`}
                      </ActionButton>
                    </div>
                    {isLoopbackUrl(live.url) ? (
                      <p className={cn(BODY, "text-muted-foreground")}>
                        {gt`This address runs on the agent's machine. Open it in the browser to use a port forward.`}
                      </p>
                    ) : (
                      <iframe
                        title={live.label ?? live.url}
                        src={live.url}
                        tabIndex={-1}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                        className="min-h-[60vh] w-full flex-1 rounded-xl border bg-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : null}
            {tab === "decisions" ? (
              <ol className="flex flex-col gap-5">
                {deliverable.decisions.map((item, itemIndex) => {
                  const active = itemIndex === decisionIndex;
                  return (
                    <li
                      key={item.id}
                      data-decision={itemIndex}
                      className={cn(
                        "rounded-2xl border-2 p-5 2xl:p-7",
                        active ? "border-primary" : "border-border",
                      )}
                    >
                      <p className={cn(BODY, "font-medium")}>{item.question}</p>
                      {item.context ? (
                        <p className={cn(META, "mt-2 max-w-[65ch] text-muted-foreground")}>
                          {item.context}
                        </p>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-3">
                        {item.options.map((option, optionIndex) => (
                          <ActionButton
                            key={option.id}
                            variant={picks.get(item.id) === option.id ? "default" : "outline"}
                            shortcut={String(optionIndex + 1)}
                            dimShortcut={!active}
                            leadingShortcut
                            onClick={() => {
                              setDecisionIndex(itemIndex);
                              setPicks((current) => new Map(current).set(item.id, option.id));
                            }}
                          >
                            {option.label}
                            {item.recommended === option.id ? ` · ${gt`recommended`}` : ""}
                            {option.detail ? (
                              <span className="opacity-70">{` · ${option.detail}`}</span>
                            ) : null}
                          </ActionButton>
                        ))}
                      </div>
                    </li>
                  );
                })}
                <li className={cn(META, "flex items-center gap-2 text-muted-foreground")}>
                  <Kbd variant="tv" aria-hidden>
                    ↑
                  </Kbd>
                  <Kbd variant="tv" aria-hidden>
                    ↓
                  </Kbd>
                  {gt`Pick with the number keys, add a note below if you want, then press Enter to send.`}
                </li>
              </ol>
            ) : null}
            {tab === "message" ? (
              <div>
                <ChatMarkdown
                  className="text-lg 2xl:text-2xl min-[2400px]:text-3xl"
                  text={deliverable.body}
                  cwd={cwd}
                  environmentId={thread.environmentId}
                  threadRef={threadRef}
                  isStreaming={false}
                />
              </div>
            ) : null}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!open ? (
          asked ? (
            <ActionButton shortcut="O" onClick={openThread}>
              {gt`Open thread`}
            </ActionButton>
          ) : (
            <ActionButton
              shortcut={outgoing === "" ? "Enter" : undefined}
              onClick={() => setOpen(true)}
            >
              {gt`View deliverable`}
            </ActionButton>
          )
        ) : null}
        <ActionButton variant="outline" shortcut="R" onClick={() => replyRef.current?.focus()}>
          {gt`Reply`}
        </ActionButton>
        <ActionButton variant="outline" shortcut="Z" onClick={snooze}>
          {gt`Snooze`}
        </ActionButton>
        <ActionButton variant="outline" shortcut="S" onClick={settle}>
          {gt`Settle`}
        </ActionButton>
        {open || !asked ? (
          <ActionButton variant="ghost" shortcut="O" onClick={openThread}>
            {gt`Open thread`}
          </ActionButton>
        ) : null}
        <span className="ms-auto flex items-center gap-2">
          <ActionButton
            variant="ghost"
            shortcut="←"
            leadingShortcut
            disabled={open || !props.hasPrevious}
            onClick={props.onPrevious}
          >
            {gt`Previous`}
          </ActionButton>
          <ActionButton
            variant="ghost"
            shortcut="→"
            disabled={open || !props.hasNext}
            onClick={props.onNext}
          >
            {gt`Next`}
          </ActionButton>
        </span>
      </div>

      <form
        className="flex items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={replyRef}
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!event.repeat) void send();
            }
          }}
          rows={2}
          placeholder={gt`Reply to this thread. R to write, Enter to send, Esc to stop writing.`}
          className={cn(
            "min-h-16 flex-1 resize-none rounded-2xl border bg-background px-4 py-3 outline-none focus:border-primary 2xl:min-h-24",
            META,
          )}
        />
        <ActionButton type="submit" shortcut="Enter" disabled={sending || outgoing === ""}>
          {gt`Send`}
        </ActionButton>
      </form>
    </div>
  );
}

function ActionButton(props: {
  readonly children: ReactNode;
  readonly shortcut?: string | undefined;
  readonly leadingShortcut?: boolean;
  /** Shown faded where the key does not act yet, such as options of an unfocused decision. */
  readonly dimShortcut?: boolean;
  readonly variant?: "default" | "outline" | "ghost";
  readonly disabled?: boolean;
  readonly type?: "button" | "submit";
  readonly onClick?: () => void;
}) {
  const hint =
    props.shortcut === undefined ? null : (
      <span aria-hidden className={props.dimShortcut ? "opacity-40" : undefined}>
        <Kbd variant="tv">{props.shortcut}</Kbd>
      </span>
    );
  return (
    <Button
      type={props.type ?? "button"}
      variant={props.variant ?? "default"}
      disabled={props.disabled}
      onClick={props.onClick}
      aria-keyshortcuts={props.shortcut}
      size="tv"
    >
      {props.leadingShortcut ? hint : null}
      {props.children}
      {props.leadingShortcut ? null : hint}
    </Button>
  );
}

/** One image or video sized to the pane; the chat renderer resolves agent file paths. */
function MediaFrame(props: {
  readonly item: DeliverableMedia;
  readonly cwd: string | undefined;
  readonly thread: ReviewQueueEntry["thread"];
  readonly size: "hero" | "full";
}) {
  // Overrides the chat renderer's 30rem cap so media fills the pane.
  const sizing =
    props.size === "hero"
      ? "[&_img]:max-h-[50dvh]! [&_video]:max-h-[50dvh]!"
      : "[&_img]:max-h-[calc(100dvh-36rem)]! [&_video]:max-h-[calc(100dvh-36rem)]!";
  return (
    <div
      className={cn(
        "w-full text-center [&_img]:mx-auto [&_img]:max-w-full! [&_img]:w-auto [&_video]:mx-auto [&_video]:max-w-full!",
        sizing,
      )}
    >
      <ChatMarkdown
        text={mediaMarkdown({ ...props.item, caption: undefined })}
        cwd={props.cwd}
        environmentId={props.thread.environmentId}
        threadRef={scopeThreadRef(props.thread.environmentId, props.thread.id)}
        isStreaming={false}
      />
    </div>
  );
}

function availableTabs(deliverable: ReviewDeliverable, hasHtmlRenders: boolean): Tab[] {
  const tabs: Tab[] = [];
  if (deliverable.media.length > 0 || hasHtmlRenders) tabs.push("media");
  if (deliverable.live.length > 0) tabs.push("live");
  if (deliverable.decisions.length > 0) tabs.push("decisions");
  tabs.push("message");
  return tabs;
}

function tabLabel(tab: Tab, gt: ReturnType<typeof useGT>): string {
  switch (tab) {
    case "media":
      return gt`Media`;
    case "live":
      return gt`Live UI`;
    case "decisions":
      return gt`Decisions`;
    case "message":
      return gt`Full message`;
  }
}

function StatusPill(props: { readonly status: ReviewStatus; readonly large?: boolean }) {
  const gt = useGT();
  const label = {
    approval: gt`Needs approval`,
    input: gt`Asked a question`,
    request: gt`Guest request`,
    failed: gt`Failed`,
    limited: gt`Usage limit`,
    ready: gt`Ready for review`,
  }[props.status];
  const tone =
    props.status === "ready"
      ? "border-success/40 text-success-foreground"
      : props.status === "failed" || props.status === "limited"
        ? "border-destructive/40 text-destructive-foreground"
        : "border-warning/40 text-warning-foreground";
  return (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2 py-0.5 font-medium",
        props.large ? "text-sm 2xl:text-base" : "text-xs 2xl:text-sm",
        tone,
      )}
    >
      {label}
    </span>
  );
}

function Chip(props: { readonly children: string; readonly muted?: boolean }) {
  return (
    <span
      className={
        props.muted
          ? "rounded-full border border-dashed px-3 py-1 text-muted-foreground"
          : "rounded-full bg-muted px-3 py-1"
      }
    >
      {props.children}
    </span>
  );
}
