import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useNavigate } from "@tanstack/react-router";
import * as Option from "effect/Option";
import { useGT, useMessages } from "gt-react";
import { AlarmClockIcon, CheckCheckIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useThreadActions } from "../../hooks/useThreadActions";
import { cn, newMessageId } from "../../lib/utils";
import { threadEnvironment, useEnvironmentThread } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { formatRelativeTimeLabel, formatShortTimestamp } from "../../timestampFormat";
import { HudButton } from "../review/hud";
import { RequestAnswer, type RequestAnswerHandle } from "../review/RequestAnswer";
import { decisionsReply, lastAssistantText, readDeliverable } from "../review/reviewDeliverable";
import type { ReviewQueueEntry } from "../review/reviewQueue";
import { ReviewStatusTag } from "../review/ReviewStatusTag";
import { resolveSnoozePresets } from "../Sidebar.snooze";
import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { dropReceipt, recordReceipt, type HomeReceipt } from "./homeReceipts";
import { useHomeKeys } from "./useHomeKeys";

const TAG = "shrink-0 border px-1.5 py-px font-mono text-2xs uppercase leading-4 tracking-wide";

function CardFrame({
  watch,
  ...props
}: {
  readonly itemKey: string;
  readonly focused: boolean;
  readonly onFocus: () => void;
  readonly watch?: (node: HTMLElement | null) => (() => void) | undefined;
  readonly children: ReactNode;
}) {
  return (
    <article
      ref={watch}
      data-home-card={props.itemKey}
      aria-current={props.focused ? "true" : undefined}
      onPointerDown={props.onFocus}
      onFocusCapture={props.onFocus}
      className={cn(
        "flex min-w-0 scroll-mt-3 scroll-mb-40 flex-col gap-2 rounded-sm border border-s-2 bg-card p-3",
        props.focused ? "border-hud-rule border-s-hud-accent" : "border-hud-rule",
      )}
    >
      {props.children}
    </article>
  );
}

function KeyHint(props: { readonly children: string }) {
  return (
    <Kbd aria-hidden>
      <span className="font-mono">{props.children}</span>
    </Kbd>
  );
}

/** One thread that waits on the user, answerable without opening its chat. */
export function HomeCard(props: {
  readonly entry: ReviewQueueEntry;
  readonly itemKey: string;
  readonly position: number;
  readonly projectTitle: string | undefined;
  readonly projectRoot: string | undefined;
  readonly focused: boolean;
  readonly onFocus: () => void;
}) {
  const { thread, status } = props.entry;
  const { focused } = props;
  const gt = useGT();
  const messages = useMessages();
  const navigate = useNavigate();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const blocked = status === "approval" || status === "input" || status === "request";
  // Thread detail is one stream per thread, so a card opens it only once it was on screen.
  const [seen, setSeen] = useState(false);
  const load = seen || focused;
  const detail = useEnvironmentThread(
    load && !blocked ? thread.environmentId : null,
    load && !blocked ? thread.id : null,
  );
  const projection = Option.getOrNull(detail.data);
  const deliverable = readDeliverable(lastAssistantText(projection) ?? "");
  const decisions = status === "ready" ? deliverable.decisions : [];
  const [picks, setPicks] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [rawDecisionIndex, setDecisionIndex] = useState(0);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const replyRef = useRef<HTMLInputElement>(null);
  const answerRef = useRef<RequestAnswerHandle>(null);
  // State lags a second Enter in the same frame; a reply must go out once.
  const inFlight = useRef(false);
  const actions = useThreadActions();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn);

  const decisionIndex = Math.max(0, Math.min(rawDecisionIndex, decisions.length - 1));
  const title = (blocked ? null : deliverable.title) ?? thread.title;
  const outgoing = decisionsReply(decisions, picks, reply);
  const sentSummary = [
    ...decisions.flatMap((decision) => {
      const pick = decision.options.find((option) => option.id === picks.get(decision.id));
      return pick ? [pick.label] : [];
    }),
    reply.trim(),
  ]
    .filter((part) => part !== "")
    .join(" · ");

  const answered = (summary: string) =>
    recordReceipt({
      key: props.itemKey,
      threadRef,
      title,
      project: props.projectTitle,
      summary,
      sentAt: new Date().toISOString(),
      position: props.position,
    });
  const openChat = () =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  const viewDeliverable = () => void navigate({ to: "/review", search: { thread: props.itemKey } });
  const settle = () => {
    dropReceipt(props.itemKey);
    void actions.settleThread(threadRef);
  };
  const snooze = () => {
    const preset = resolveSnoozePresets(new Date(), timestampFormat, thread.environmentId)[0];
    if (!preset) return;
    dropReceipt(props.itemKey);
    void actions.snoozeThread(threadRef, preset.snoozedUntil);
  };
  const send = async () => {
    if (outgoing === "" || sending || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError(null);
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
    inFlight.current = false;
    setSending(false);
    if (result._tag === "Success") {
      answered(sentSummary);
      setReply("");
      setPicks(new Map());
      replyRef.current?.blur();
    } else if (!isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(failure instanceof Error ? failure.message : gt`Failed to send the reply.`);
    }
  };
  const pick = (index: number, decisionId: string, optionId: string) => {
    setPicks((current) => {
      const next = new Map(current);
      if (next.get(decisionId) === optionId) next.delete(decisionId);
      else next.set(decisionId, optionId);
      return next;
    });
    setDecisionIndex(index);
  };

  useHomeKeys(focused, (event) => {
    if (answerRef.current?.handleKey(event)) {
      event.preventDefault();
      return;
    }
    const handled = () => event.preventDefault();
    switch (event.key) {
      case "Enter": {
        // The card owns Enter for its own controls; a link or button elsewhere keeps it.
        const target = event.target instanceof Element ? event.target : null;
        const elsewhere =
          target?.closest("a, button") != null && target.closest("[data-home-card]") === null;
        if (elsewhere) return;
        if (outgoing !== "") {
          handled();
          void send();
        } else if (status === "ready") {
          handled();
          viewDeliverable();
        }
        return;
      }
      case "r":
      case "R":
        handled();
        replyRef.current?.focus();
        return;
      case "z":
      case "Z":
        handled();
        snooze();
        return;
      case "s":
      case "S":
        handled();
        settle();
        return;
      case "o":
      case "O":
        handled();
        openChat();
        return;
    }
    const decision = decisions[decisionIndex];
    if (decision === undefined || !/^[1-9]$/.test(event.key)) return;
    const option = decision.options[Number(event.key) - 1];
    if (option === undefined) return;
    handled();
    setPicks((current) => new Map(current).set(decision.id, option.id));
    setDecisionIndex(Math.min(decisions.length - 1, decisionIndex + 1));
  });

  const watch = (node: HTMLElement | null) => {
    if (node === null || seen) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  };

  return (
    <CardFrame itemKey={props.itemKey} focused={focused} onFocus={props.onFocus} watch={watch}>
      <header className="flex min-w-0 items-start gap-2">
        <ReviewStatusTag status={status} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium text-foreground text-sm">{title}</h3>
          <p className="truncate text-muted-foreground text-xs">
            {props.projectTitle}
            {props.projectTitle ? " · " : ""}
            <span className="font-mono tabular-nums">
              {formatRelativeTimeLabel(props.entry.waitingSince, now, messages)}
            </span>
          </p>
        </div>
        <SharedTooltipTrigger
          label={
            <span className="flex items-center gap-1.5">
              {gt`Snooze`}
              <KeyHint>Z</KeyHint>
            </span>
          }
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={gt`Snooze`}
              aria-keyshortcuts="Z"
              onClick={snooze}
            />
          }
        >
          <AlarmClockIcon />
        </SharedTooltipTrigger>
        <SharedTooltipTrigger
          label={
            <span className="flex items-center gap-1.5">
              {gt`Settle`}
              <KeyHint>S</KeyHint>
            </span>
          }
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={gt`Settle`}
              aria-keyshortcuts="S"
              onClick={settle}
            />
          }
        >
          <CheckCheckIcon />
        </SharedTooltipTrigger>
      </header>

      {blocked ? (
        load ? (
          <RequestAnswer
            ref={answerRef}
            entry={props.entry}
            cwd={thread.worktreePath ?? props.projectRoot}
            scale="desk"
            hints={focused}
            onAnswered={answered}
            onOpenChat={openChat}
          />
        ) : null
      ) : projection === null ? (
        <p className="text-muted-foreground text-xs">{load ? gt`Loading the last message…` : ""}</p>
      ) : (
        <>
          {deliverable.summary ? (
            <p className="line-clamp-3 max-w-prose text-foreground text-sm">
              {deliverable.summary}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">{gt`No message from the agent.`}</p>
          )}
          {status === "ready" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {deliverable.media.length > 0 ? (
                <span className={cn(TAG, "border-hud-rule text-muted-foreground")}>
                  {gt`${{ count: deliverable.media.length }} media`}
                </span>
              ) : null}
              {deliverable.live.length > 0 ? (
                <span className={cn(TAG, "border-hud-rule text-muted-foreground")}>
                  {gt`Live UI`}
                </span>
              ) : null}
              {decisions.length > 0 ? (
                <span className={cn(TAG, "border-hud-accent text-hud-accent")}>
                  {gt`${{ count: decisions.length }} decisions`}
                </span>
              ) : null}
              <HudButton
                hint={focused && outgoing === "" ? "Enter" : undefined}
                onClick={viewDeliverable}
              >
                {gt`View deliverable`}
              </HudButton>
            </div>
          ) : null}
          {decisions.length > 0 ? (
            <ol className="flex min-w-0 flex-col gap-2 border-hud-rule border-t pt-2">
              {decisions.map((decision, index) => {
                const active = index === decisionIndex;
                return (
                  <li
                    key={decision.id}
                    className={cn(
                      "flex min-w-0 flex-col gap-1",
                      decisions.length > 1 && "border-s-2 ps-2",
                      decisions.length > 1 &&
                        (active && focused ? "border-hud-accent" : "border-transparent"),
                    )}
                  >
                    <p className="font-medium text-foreground text-sm">{decision.question}</p>
                    {decision.context ? (
                      <p className="max-w-prose text-muted-foreground text-xs">
                        {decision.context}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5">
                      {decision.options.map((option, optionIndex) => (
                        <HudButton
                          key={option.id}
                          selected={picks.get(decision.id) === option.id}
                          tone={decision.recommended === option.id ? "primary" : "default"}
                          hint={
                            focused && active && optionIndex < 9
                              ? String(optionIndex + 1)
                              : undefined
                          }
                          onClick={() => pick(index, decision.id, option.id)}
                        >
                          {option.label}
                          {decision.recommended === option.id ? ` · ${gt`recommended`}` : ""}
                          {option.detail ? (
                            <span className="text-muted-foreground">{` · ${option.detail}`}</span>
                          ) : null}
                        </HudButton>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </>
      )}

      <form
        className="flex min-w-0 items-center gap-1.5 border-hud-rule border-t pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {focused ? <KeyHint>R</KeyHint> : null}
        <input
          ref={replyRef}
          type="text"
          value={reply}
          aria-label={gt`Reply`}
          aria-keyshortcuts="R"
          placeholder={decisions.length > 0 ? gt`Add a note or reply…` : gt`Reply…`}
          onChange={(event) => setReply(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.currentTarget.blur();
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (!event.repeat) void send();
            }
          }}
          className="h-7 min-w-0 flex-1 rounded-sm border border-hud-rule bg-background px-2 text-foreground text-sm placeholder:text-muted-foreground focus:border-hud-accent focus:outline-none"
        />
        {outgoing === "" ? null : (
          <HudButton type="submit" tone="solid" disabled={sending}>
            {gt`Send`}
          </HudButton>
        )}
        {outgoing !== "" && focused ? <KeyHint>Enter</KeyHint> : null}
        <HudButton hint={focused ? "O" : undefined} onClick={openChat}>
          {gt`Open chat`}
        </HudButton>
      </form>
      {error === null ? null : (
        <p role="alert" className="text-destructive-foreground text-xs">
          {error}
        </p>
      )}
    </CardFrame>
  );
}

/** What was sent for a thread that has left the queue, in the place its card had. */
export function HomeReceiptCard(props: {
  readonly receipt: HomeReceipt;
  readonly focused: boolean;
  readonly onFocus: () => void;
}) {
  const { receipt, focused } = props;
  const gt = useGT();
  const navigate = useNavigate();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const openChat = () =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(receipt.threadRef),
    });
  useHomeKeys(focused, (event) => {
    if (event.key !== "o" && event.key !== "O") return;
    event.preventDefault();
    openChat();
  });
  return (
    <CardFrame itemKey={receipt.key} focused={focused} onFocus={props.onFocus}>
      <div className="flex min-w-0 items-center gap-2">
        <span className={cn(TAG, "border-hud-rule text-muted-foreground")}>{gt({
          context: "an answer was sent",
        })`Sent`}</span>
        <h3 className="min-w-0 flex-1 truncate text-muted-foreground text-sm">
          {receipt.title}
          {receipt.project ? ` · ${receipt.project}` : ""}
        </h3>
        <span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">
          {formatShortTimestamp(receipt.sentAt, timestampFormat)}
        </span>
        <HudButton hint={focused ? "O" : undefined} onClick={openChat}>
          {gt`Open chat`}
        </HudButton>
      </div>
      <p className="line-clamp-2 font-mono text-foreground text-xs">{receipt.summary}</p>
    </CardFrame>
  );
}
