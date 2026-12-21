import { useGT } from "gt-react";
import {
  CheckIcon,
  CopyIcon,
  FileWarningIcon,
  MessageSquareIcon,
  FileTextIcon,
} from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { RenderErrorBoundary } from "~/components/RenderErrorBoundary";
import { Button } from "~/components/ui/button";
import { Kbd } from "~/components/ui/kbd";
import { cn } from "~/lib/utils";
import type { AgentBrief, OnePager } from "../brief/types";
import { defaultTab, type PaneTab } from "./calmLogic";
import { RelativeAge } from "./calmParts";

export interface AgentDetail {
  readonly summary: ReadonlyArray<string>;
  /** Newest first. */
  readonly onePagers: ReadonlyArray<OnePager>;
}

export interface DetailProps {
  readonly agent: AgentBrief;
  readonly children: (detail: AgentDetail) => ReactNode;
}

/** The detail the brief already carries; hosts with thread detail pass a richer one. */
export function BriefDetail({ agent, children }: DetailProps) {
  return children({ summary: agent.summary, onePagers: agent.onePagers });
}

export interface AgentPaneProps {
  readonly agent: AgentBrief;
  readonly onePagers: ReadonlyArray<OnePager>;
  /** The tab the user picked for this agent, or null to follow the default. */
  readonly tab: PaneTab | null;
  readonly onTab: (tab: PaneTab) => void;
  /** Esc from a native surface: give the keyboard back to the briefing. */
  readonly onLeave: (from: HTMLElement) => void;
  readonly onOpenThread: () => void;
}

/** What the host supplies per agent: the native chat and the PDF renderer. */
export interface AgentPaneViewProps extends AgentPaneProps {
  readonly chat: ReactNode;
  readonly renderPdf: (onePager: OnePager) => ReactNode;
  /** True while a native popup (menu, picker, palette) should keep its own Escape. */
  readonly holdsEscape?: (() => boolean) | undefined;
}

export function AgentPaneView(props: AgentPaneViewProps) {
  const gt = useGT();
  const hasPdf = props.onePagers.length > 0;
  const tab = hasPdf ? (props.tab ?? defaultTab(props.agent, props.onePagers.length)) : "chat";
  const settle = () => {
    if (props.tab === null) props.onTab(tab);
  };
  const tabId = (name: PaneTab) => `lw-tab-${name}`;
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasPdf || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    const next = tab === "chat" ? "pdf" : "chat";
    props.onTab(next);
    event.currentTarget.ownerDocument.getElementById(tabId(next))?.focus();
  };
  const tabClass = (active: boolean) =>
    cn(
      "inline-flex h-11 cursor-pointer items-center gap-2 border-b-2 px-4 text-base font-medium outline-none 2xl:h-14 2xl:px-5 2xl:text-lg",
      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--lw-accent)",
      active
        ? "border-(--lw-accent) text-(--lw-text)"
        : "border-transparent text-(--lw-muted) hover:text-(--lw-text)",
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        data-lw-calm=""
        className="dark flex shrink-0 items-end gap-1 border-b border-(--lw-border) bg-(--lw-panel) px-2"
      >
        <div
          role="tablist"
          aria-label={gt`Agent surface`}
          className="flex items-end"
          onKeyDown={onTabKey}
        >
          <button
            type="button"
            role="tab"
            id={tabId("chat")}
            aria-selected={tab === "chat"}
            aria-controls="lw-pane-panel"
            tabIndex={tab === "chat" ? 0 : -1}
            className={tabClass(tab === "chat")}
            onClick={() => props.onTab("chat")}
          >
            <MessageSquareIcon className="size-4.5" aria-hidden />
            {gt({ context: "tab name" })`Chat`}
            <Kbd variant="outline">C</Kbd>
          </button>
          {hasPdf && (
            <button
              type="button"
              role="tab"
              id={tabId("pdf")}
              aria-selected={tab === "pdf"}
              aria-controls="lw-pane-panel"
              tabIndex={tab === "pdf" ? 0 : -1}
              className={tabClass(tab === "pdf")}
              onClick={() => props.onTab("pdf")}
            >
              <FileTextIcon className="size-4.5" aria-hidden />
              {gt`One-pager PDF`}
              <Kbd variant="outline">P</Kbd>
            </button>
          )}
        </div>
      </div>
      <div
        id="lw-pane-panel"
        role="tabpanel"
        tabIndex={-1}
        aria-labelledby={tabId(tab)}
        data-lw-native=""
        data-side-chat-pane=""
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background outline-none"
        onFocusCapture={settle}
        onPointerDownCapture={settle}
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            props.holdsEscape?.()
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          props.onLeave(event.currentTarget);
        }}
      >
        {tab === "chat" ? (
          props.chat
        ) : (
          <OnePagerPanel
            key={props.agent.key}
            onePagers={props.onePagers}
            renderPdf={props.renderPdf}
            onOpenThread={props.onOpenThread}
          />
        )}
      </div>
    </div>
  );
}

function OnePagerPanel({
  onePagers,
  renderPdf,
  onOpenThread,
}: {
  onePagers: ReadonlyArray<OnePager>;
  renderPdf: (onePager: OnePager) => ReactNode;
  onOpenThread: () => void;
}) {
  const gt = useGT();
  const [href, setHref] = useState(onePagers[0]?.href);
  const selected = onePagers.find((item) => item.href === href) ?? onePagers[0];
  if (!selected) return null;
  const others = onePagers.filter((item) => item.href !== selected.href);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {others.length > 0 && (
        <div
          data-lw-calm=""
          className="dark flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-(--lw-border) bg-(--lw-panel) px-4 py-1 text-base text-(--lw-muted)"
        >
          <span className="font-mono text-sm tracking-wide uppercase">
            {selected === onePagers[0] ? gt`Earlier` : gt`Other versions`}
          </span>
          {others.map((item) => (
            <button
              key={item.href}
              type="button"
              onClick={() => setHref(item.href)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-2 hover:text-(--lw-text) focus-visible:outline-2 focus-visible:outline-(--lw-accent)"
            >
              <span className="underline decoration-(--lw-border-strong) underline-offset-4">
                {item.name}
              </span>
              <span aria-hidden>·</span>
              <RelativeAge iso={item.at} />
            </button>
          ))}
        </div>
      )}
      <RenderErrorBoundary
        key={selected.href}
        fallback={
          <OnePagerUnavailable onePager={selected} reason="error" onOpenThread={onOpenThread} />
        }
      >
        {renderPdf(selected)}
      </RenderErrorBoundary>
    </div>
  );
}

export type UnavailableReason = "outside-workspace" | "unsupported" | "error" | "missing";

export function OnePagerUnavailable({
  onePager,
  reason,
  onOpenThread,
}: {
  onePager: OnePager;
  reason: UnavailableReason;
  onOpenThread: () => void;
}) {
  const gt = useGT();
  const [copied, setCopied] = useState(false);
  const why =
    reason === "outside-workspace"
      ? gt`The path is relative and this thread has no workspace folder to resolve it against.`
      : reason === "unsupported"
        ? gt`This kind of link cannot be opened here.`
        : reason === "missing"
          ? gt`The file is not there anymore.`
          : gt`The PDF could not be loaded.`;
  const copy = () => {
    void navigator.clipboard?.writeText(onePager.href).then(() => setCopied(true));
  };
  return (
    <div
      data-lw-calm=""
      className="dark flex min-h-0 flex-1 flex-col items-start justify-center gap-4 bg-(--lw-bg) p-8"
    >
      <FileWarningIcon className="size-8 text-(--lw-muted)" aria-hidden />
      <h3 className="text-xl font-semibold 2xl:text-2xl">{onePager.name}</h3>
      <p className="max-w-xl text-lg text-(--lw-muted)">{why}</p>
      <div className="flex max-w-full items-center gap-2 border border-(--lw-border) bg-(--lw-panel) py-1 ps-3 pe-1">
        <code className="min-w-0 truncate font-mono text-base">{onePager.href}</code>
        <Button
          variant="ghost"
          size="icon-xl"
          aria-label={copied ? gt`Path copied` : gt`Copy path`}
          onClick={copy}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </div>
      <Button variant="outline" size="tv" onClick={onOpenThread}>
        {gt`Open in thread`}
      </Button>
    </div>
  );
}
