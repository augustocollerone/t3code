import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import { htmlRenderFromToolItem } from "@t3tools/shared/toolOutput";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import * as Option from "effect/Option";
import { ExternalLinkIcon, InboxIcon } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { isElectron } from "~/env";
import { useOpenInSystemBrowser } from "../../browser/useOpenInSystemBrowser";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useThreadActions } from "../../hooks/useThreadActions";
import { newMessageId } from "../../lib/utils";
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
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  decisionsReply,
  mediaMarkdown,
  readDeliverable,
  type ReviewDeliverable,
} from "./reviewDeliverable";
import { orderReviewQueue, type ReviewQueueEntry, type ReviewStatus } from "./reviewQueue";

type Tab = "summary" | "media" | "live" | "decisions" | "message";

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

export function ReviewBoardPage() {
  const gt = useGT();
  const queue = useReviewQueue();
  const [cursor, setCursor] = useState<{ key: string | null; index: number }>({
    key: null,
    index: 0,
  });
  const keyed = queue.map((entry) =>
    scopedThreadKey(scopeThreadRef(entry.thread.environmentId, entry.thread.id)),
  );
  // Keep the card the user is on; when it leaves the queue, the next one slides into its place.
  const found = cursor.key === null ? -1 : keyed.indexOf(cursor.key);
  const index =
    queue.length === 0 ? 0 : Math.min(found >= 0 ? found : cursor.index, queue.length - 1);
  const entry = queue[index] ?? null;
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(next, queue.length - 1));
    setCursor({ key: keyed[clamped] ?? null, index: clamped });
  };

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="gap-3 border-b">
          <InboxIcon className="size-4 text-muted-foreground" />
          <h1 className="font-medium text-sm">{gt`Review`}</h1>
          <span className="font-mono text-muted-foreground text-xs">
            {queue.length === 0 ? "0" : `${index + 1} / ${queue.length}`}
          </span>
          <span className="ms-auto hidden text-muted-foreground text-xs md:inline">
            {gt`← → card · Enter open · Esc back · R reply · S settle · Z snooze · O thread`}
          </span>
        </WorkspacePageHeader>
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {entry === null ? (
            <div className="m-auto flex flex-col items-center gap-2 text-center">
              <p className="font-medium text-lg">{gt`Nothing waits on you`}</p>
              <p className="text-muted-foreground text-sm">
                {gt`Finished threads that need an answer, a review or a decision show up here.`}
              </p>
            </div>
          ) : (
            <ReviewEntry
              key={keyed[index]}
              entry={entry}
              onPrevious={() => go(index - 1)}
              onNext={() => go(index + 1)}
            />
          )}
        </main>
      </div>
    </SidebarInset>
  );
}

function ReviewEntry(props: {
  readonly entry: ReviewQueueEntry;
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
  const project = useProjects().find(
    (candidate) =>
      candidate.environmentId === thread.environmentId && candidate.id === thread.projectId,
  );
  const cwd = thread.worktreePath ?? project?.workspaceRoot;
  const tabs = availableTabs(deliverable, htmlRenders.length > 0);
  const [open, setOpen] = useState(false);
  const [chosenTab, setTab] = useState<Tab>(tabs[0]!);
  const tab = tabs.includes(chosenTab) ? chosenTab : tabs[0]!;
  const [mediaIndex, setMediaIndex] = useState(0);
  const [decisionIndex, setDecisionIndex] = useState(0);
  const [picks, setPicks] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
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
  const send = async () => {
    const message = decisionsReply(deliverable.decisions, picks, reply);
    if (message === "" || sending) return;
    setSending(true);
    const result = await startTurn({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        message: { messageId: newMessageId(), role: "user", text: message, attachments: [] },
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
  const decision = deliverable.decisions[decisionIndex];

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
    const handled = () => event.preventDefault();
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
        if (!open) return;
        const step = event.key === "ArrowUp" ? -1 : 1;
        if (tab === "media" && deliverable.media.length > 0) {
          handled();
          setMediaIndex((current) =>
            Math.max(0, Math.min(deliverable.media.length - 1, current + step)),
          );
        } else if (tab === "decisions" && deliverable.decisions.length > 0) {
          handled();
          setDecisionIndex((current) =>
            Math.max(0, Math.min(deliverable.decisions.length - 1, current + step)),
          );
        }
        return;
      }
      case "Enter":
        handled();
        if (!open) setOpen(true);
        else if (tab === "decisions" && picks.size > 0) void send();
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
      setDecisionIndex((current) => Math.min(deliverable.decisions.length - 1, current + 1));
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- page-wide keys drive the board from a keyboard or a mapped controller
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const title = deliverable.title ?? thread.title;
  const media = deliverable.media[mediaIndex];

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:p-8">
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
        <span>{project?.title}</span>
        <span aria-hidden>·</span>
        <span className="truncate">{thread.title}</span>
        <StatusPill status={status} />
        <span className="ms-auto font-mono text-xs">
          {formatRelativeTimeLabel(props.entry.waitingSince)}
        </span>
      </div>

      {!open ? (
        <section className="flex flex-1 flex-col justify-center gap-5 rounded-2xl border bg-card p-6 md:p-10">
          <h2 className="font-semibold text-2xl md:text-3xl">{title}</h2>
          {status === "approval" || status === "input" || status === "request" ? (
            <p className="text-lg text-warning-foreground">
              {gt`This thread asked you something. Press O to answer it in the thread.`}
            </p>
          ) : null}
          {deliverable.summary ? (
            <p className="line-clamp-4 text-lg text-muted-foreground">{deliverable.summary}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {deliverable.media.length > 0 ? (
              <Chip>{gt`${deliverable.media.length} media`}</Chip>
            ) : null}
            {htmlRenders.length > 0 ? <Chip>{gt`${htmlRenders.length} rendered`}</Chip> : null}
            {deliverable.live.length > 0 ? <Chip>{gt`Live UI`}</Chip> : null}
            {deliverable.decisions.length > 0 ? (
              <Chip>{gt`${deliverable.decisions.length} decisions`}</Chip>
            ) : null}
            {!deliverable.structured ? <Chip muted>{gt`No deliverable block`}</Chip> : null}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button size="lg" onClick={() => setOpen(true)}>
              {gt`View deliverable`}
            </Button>
            <Button size="lg" variant="outline" onClick={() => replyRef.current?.focus()}>
              {gt`Reply`}
            </Button>
            <Button size="lg" variant="outline" onClick={snooze}>
              {gt`Snooze`}
            </Button>
            <Button size="lg" variant="outline" onClick={settle}>
              {gt`Settle`}
            </Button>
            <Button size="lg" variant="ghost" onClick={openThread}>
              {gt`Open thread`}
            </Button>
          </div>
        </section>
      ) : (
        <section className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-1" role="tablist">
            {tabs.map((candidate) => (
              <Button
                key={candidate}
                role="tab"
                aria-selected={candidate === tab}
                size="sm"
                variant={candidate === tab ? "default" : "ghost"}
                onClick={() => setTab(candidate)}
              >
                {tabLabel(candidate, gt)}
              </Button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-2xl border bg-card p-4 md:p-6">
            {tab === "summary" ? (
              <div className="flex flex-col gap-3">
                <h2 className="font-semibold text-2xl">{title}</h2>
                {deliverable.summary ? <p className="text-lg">{deliverable.summary}</p> : null}
                {deliverable.next ? (
                  <p className="text-muted-foreground">
                    {gt`Next:`} {deliverable.next}
                  </p>
                ) : null}
                {htmlRenders.map((render) => (
                  <HtmlRenderFrame
                    key={render.attachmentId}
                    environmentId={thread.environmentId}
                    htmlRender={render}
                    threadRef={threadRef}
                  />
                ))}
              </div>
            ) : null}
            {tab === "media" && media ? (
              <div className="flex flex-col gap-2">
                <span className="font-mono text-muted-foreground text-xs">
                  {`${mediaIndex + 1} / ${deliverable.media.length}`}
                </span>
                <ChatMarkdown
                  key={media.path}
                  text={mediaMarkdown(media)}
                  cwd={cwd}
                  environmentId={thread.environmentId}
                  threadRef={threadRef}
                  isStreaming={false}
                />
              </div>
            ) : null}
            {tab === "live" ? (
              <div className="flex h-full flex-col gap-3">
                {deliverable.live.map((live) => (
                  <div key={live.url} className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{live.label ?? live.url}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void openExternal(live.url)}
                      >
                        <ExternalLinkIcon />
                        {gt`Open in browser`}
                      </Button>
                    </div>
                    {isLoopbackUrl(live.url) ? (
                      <p className="text-muted-foreground text-sm">
                        {gt`This address runs on the agent's machine. Open it in the browser to use a port forward.`}
                      </p>
                    ) : (
                      <iframe
                        title={live.label ?? live.url}
                        src={live.url}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                        className="min-h-[60vh] w-full flex-1 rounded-lg border bg-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : null}
            {tab === "decisions" ? (
              <ol className="flex flex-col gap-4">
                {deliverable.decisions.map((item, itemIndex) => (
                  <li
                    key={item.id}
                    className={
                      itemIndex === decisionIndex
                        ? "rounded-xl border-2 border-primary p-4"
                        : "rounded-xl border p-4"
                    }
                  >
                    <p className="font-medium text-lg">{item.question}</p>
                    {item.context ? (
                      <p className="mt-1 text-muted-foreground">{item.context}</p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.options.map((option, optionIndex) => (
                        <Button
                          key={option.id}
                          variant={picks.get(item.id) === option.id ? "default" : "outline"}
                          onClick={() => {
                            setDecisionIndex(itemIndex);
                            setPicks((current) => new Map(current).set(item.id, option.id));
                          }}
                          title={option.detail}
                        >
                          <span className="font-mono text-xs opacity-70">{optionIndex + 1}</span>
                          {option.label}
                          {item.recommended === option.id ? ` (${gt`recommended`})` : ""}
                        </Button>
                      ))}
                    </div>
                  </li>
                ))}
                <li className="text-muted-foreground text-sm">
                  {gt`Pick with 1-9, add a note below if you want, then press Enter to send.`}
                </li>
              </ol>
            ) : null}
            {tab === "message" ? (
              <ChatMarkdown
                text={deliverable.body}
                cwd={cwd}
                environmentId={thread.environmentId}
                threadRef={threadRef}
                isStreaming={false}
              />
            ) : null}
          </div>
        </section>
      )}

      <form
        className="flex items-end gap-2"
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
              void send();
            }
          }}
          rows={2}
          placeholder={gt`Reply to this thread (R to focus, Enter to send)`}
          className="min-h-12 flex-1 resize-none rounded-xl border bg-background px-3 py-2 text-base outline-none focus:border-primary"
        />
        <Button type="submit" size="lg" disabled={sending}>
          {gt`Send`}
        </Button>
      </form>
    </div>
  );
}

function availableTabs(deliverable: ReviewDeliverable, hasHtmlRenders: boolean): Tab[] {
  const tabs: Tab[] = [];
  if (deliverable.summary || deliverable.title || hasHtmlRenders) tabs.push("summary");
  if (deliverable.media.length > 0) tabs.push("media");
  if (deliverable.live.length > 0) tabs.push("live");
  if (deliverable.decisions.length > 0) tabs.push("decisions");
  tabs.push("message");
  return tabs;
}

function tabLabel(tab: Tab, gt: ReturnType<typeof useGT>): string {
  switch (tab) {
    case "summary":
      return gt`Summary`;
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

function StatusPill(props: { readonly status: ReviewStatus }) {
  const gt = useGT();
  const label = {
    approval: gt`Needs approval`,
    input: gt`Asked a question`,
    request: gt`Guest request`,
    failed: gt`Failed`,
    limited: gt`Usage limit`,
    ready: gt`Ready for review`,
  }[props.status];
  return (
    <span className="rounded-full border px-2 py-0.5 font-medium text-foreground text-xs">
      {label}
    </span>
  );
}

function Chip(props: { readonly children: string; readonly muted?: boolean }) {
  return (
    <span
      className={
        props.muted
          ? "rounded-full border border-dashed px-3 py-1 text-muted-foreground text-sm"
          : "rounded-full bg-muted px-3 py-1 text-sm"
      }
    >
      {props.children}
    </span>
  );
}
