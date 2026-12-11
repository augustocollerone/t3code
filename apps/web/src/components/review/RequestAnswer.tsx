import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  buildPendingUserInputAnswers,
  isPendingUserInputOptionSelected,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputAnswer,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  fullAccessOverrideExplanation,
  PUSH_HOOKS_APPROVAL_QUESTION,
  seedUserInputDraftAnswers,
  type ThreadPendingApproval,
  type ThreadPendingUserInput,
  type ThreadUserInputQuestion,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  AuthOrchestrationOperateScope,
  type ProviderApprovalOption,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";
import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import type { Unresolved } from "../../i18n/messages";
import { cn } from "../../lib/utils";
import { questionAttachmentDraftId } from "../../questionAttachments";
import { derivePendingApprovals, derivePendingUserInputs } from "../../session-logic";
import { useEnvironmentScope } from "../../state/session";
import {
  childThreadApprovalsAtom,
  environmentThreadDetails,
  threadEnvironment,
} from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import ChatMarkdown from "../ChatMarkdown";
import { ApprovalText } from "../chat/ApprovalText";
import { PushHooksApprovalDetails } from "../chat/PushHooksApprovalDetails";
import { Kbd } from "../ui/kbd";
import { HudButton, hudBodyClass, hudMetaClass, type HudScale } from "./hud";
import { questionNeedsChat, summarizeAnswers } from "./requestAnswer.logic";
import type { ReviewQueueEntry } from "./reviewQueue";

export interface RequestAnswerHandle {
  /** True when the key belonged to the request and was used. */
  readonly handleKey: (event: KeyboardEvent) => boolean;
}

// The same messages as the composer's approval actions; Approve comes first so key 1 is constant.
const DEFAULT_APPROVAL_OPTIONS = [
  {
    decision: "accept",
    label: msg({ context: "verb, response to an approval request" })`Approve`,
  },
  { decision: "acceptForSession", label: msg("Always allow this session") },
  {
    decision: "decline",
    label: msg({ context: "verb, response to an approval request" })`Decline`,
  },
  {
    decision: "cancel",
    label: msg({ context: "verb, response to an approval request" })`Cancel`,
  },
] satisfies ReadonlyArray<Unresolved<ProviderApprovalOption>>;

interface SharedProps {
  readonly scale: HudScale;
  /** Number hints show only where the page's keys reach this request. */
  readonly hints: boolean;
  readonly ref?: Ref<RequestAnswerHandle> | undefined;
  readonly onAnswered?: ((summary: string) => void) | undefined;
  readonly onOpenChat: () => void;
}

/**
 * The thread's real pending request, answered through T3's own commands. Anything it cannot
 * answer correctly becomes a line that sends the user to the chat.
 */
export function RequestAnswer({
  ref,
  ...props
}: SharedProps & {
  readonly entry: ReviewQueueEntry;
  readonly cwd: string | undefined;
  /** Lets ↑ and ↓ move between the questions of one request. */
  readonly arrowKeys?: boolean;
}) {
  const gt = useGT();
  const { thread } = props.entry;
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const own = useAtomValue(environmentThreadDetails.pendingRequestsAtom(threadRef));
  const childApprovals = useAtomValue(childThreadApprovalsAtom(threadRef));
  const canRespond = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const approvals = [
    ...(own === null ? [] : derivePendingApprovals(own.approvals)).map((approval) => ({
      thread: threadRef,
      title: null,
      approval,
    })),
    ...childApprovals,
  ];
  const approval = approvals[0];
  const userInput = own === null ? undefined : derivePendingUserInputs(own.userInputs)[0];
  const shared = {
    scale: props.scale,
    hints: props.hints,
    ref,
    onAnswered: props.onAnswered,
    onOpenChat: props.onOpenChat,
  };

  if (approval !== undefined) {
    return (
      <ApprovalAnswer
        key={approval.approval.requestId}
        {...shared}
        thread={approval.thread}
        title={approval.title}
        approval={approval.approval}
        more={approvals.length - 1}
        canRespond={canRespond}
      />
    );
  }
  if (userInput !== undefined) {
    return (
      <QuestionAnswer
        key={userInput.requestId}
        {...shared}
        threadRef={threadRef}
        request={userInput}
        cwd={props.cwd}
        arrowKeys={props.arrowKeys ?? false}
        canRespond={canRespond}
      />
    );
  }
  if (own === null) {
    return (
      <p className={cn(hudMetaClass(props.scale), "text-muted-foreground")}>
        {gt`Loading the request…`}
      </p>
    );
  }
  return (
    <NeedsChat scale={props.scale} onOpenChat={props.onOpenChat}>
      {props.entry.status === "request"
        ? gt`A guest sent a message that waits for you.`
        : gt`This request cannot be answered from here.`}
    </NeedsChat>
  );
}

function NeedsChat(props: {
  readonly scale: HudScale;
  readonly children: ReactNode;
  readonly onOpenChat: () => void;
}) {
  const gt = useGT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className={cn(hudMetaClass(props.scale), "text-warning-foreground")}>{props.children}</p>
      <HudButton scale={props.scale} tone="primary" onClick={props.onOpenChat}>
        {gt`Open chat to answer`}
      </HudButton>
    </div>
  );
}

function Notice(props: {
  readonly scale: HudScale;
  readonly tone: "muted" | "warning" | "error" | "sent";
  readonly children: ReactNode;
}) {
  return (
    <p
      role={props.tone === "error" ? "alert" : props.tone === "sent" ? "status" : undefined}
      className={cn(
        hudMetaClass(props.scale),
        props.tone === "muted" && "text-muted-foreground",
        props.tone === "warning" && "text-warning-foreground",
        props.tone === "error" && "text-destructive-foreground",
        props.tone === "sent" && "font-mono text-foreground",
      )}
    >
      {props.children}
    </p>
  );
}

function ApprovalAnswer({
  ref,
  ...props
}: SharedProps & {
  readonly thread: ScopedThreadRef;
  /** The child thread that asks, when it is not the queue's own thread. */
  readonly title: string | null;
  readonly approval: ThreadPendingApproval;
  readonly more: number;
  readonly canRespond: boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const respond = useAtomCommand(threadEnvironment.respondToApproval, { reportFailure: false });
  const [responding, setResponding] = useState(false);
  // State lags a second key press in the same frame; a decision must go out once.
  const inFlight = useRef(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { approval, scale } = props;
  const live = approval.responseCapability === "live";
  // Provider options carry server-authored labels; only the built-in defaults are translated.
  const options: ReadonlyArray<ProviderApprovalOption> =
    approval.options ??
    DEFAULT_APPROVAL_OPTIONS.map((option) => ({ ...option, label: messages(option.label) }));
  const locked = !props.canRespond || !live || responding || sent !== null;

  const decide = async (option: ProviderApprovalOption) => {
    if (locked || inFlight.current) return;
    inFlight.current = true;
    setResponding(true);
    setError(null);
    const result = await respond({
      environmentId: props.thread.environmentId,
      input: {
        threadId: props.thread.threadId,
        requestId: approval.requestId,
        decision: option.decision,
      },
    });
    inFlight.current = false;
    setResponding(false);
    if (result._tag === "Success") {
      setSent(option.label);
      props.onAnswered?.(option.label);
    } else if (!isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(
        failure instanceof Error ? failure.message : gt`Failed to submit approval decision.`,
      );
    }
  };

  useImperativeHandle(ref, () => ({
    handleKey: (event) => {
      if (!/^[1-9]$/.test(event.key)) return false;
      const option = options[Number(event.key) - 1];
      if (option === undefined) return false;
      void decide(option);
      return true;
    },
  }));

  return (
    <section aria-label={gt`Approval request`} className="flex min-w-0 flex-col gap-2">
      {props.title === null ? null : (
        <Notice scale={scale} tone="muted">
          <T>
            Approval needed from <Var>{props.title}</Var>
          </T>
        </Notice>
      )}
      {approval.pushHooks ? (
        <div className="flex flex-col gap-1">
          <p className={hudBodyClass(scale)}>{messages(PUSH_HOOKS_APPROVAL_QUESTION)}</p>
          <PushHooksApprovalDetails pushHooks={approval.pushHooks} />
        </div>
      ) : (
        <div className="min-w-0 rounded-sm border border-hud-rule bg-background px-2 py-1.5">
          <ApprovalText
            text={approval.detail || approval.requestKind}
            className={scale === "sofa" ? "max-h-96 text-lg leading-relaxed 2xl:text-xl" : ""}
          />
        </div>
      )}
      {approval.appName ? (
        <Notice scale={scale} tone="muted">
          {approval.appName}
        </Notice>
      ) : null}
      {approval.reason ? (
        <Notice scale={scale} tone="muted">
          {approval.reason}
        </Notice>
      ) : null}
      {approval.fullAccessOverride ? (
        <Notice scale={scale} tone="muted">
          {fullAccessOverrideExplanation(approval.fullAccessOverride, messages)}
        </Notice>
      ) : null}
      {props.more > 0 ? (
        <Notice scale={scale} tone="muted">
          <span className="font-mono tabular-nums">{gt`+${{ count: props.more }} more after this one`}</span>
        </Notice>
      ) : null}
      {!live || options.length === 0 ? (
        <NeedsChat scale={scale} onOpenChat={props.onOpenChat}>
          {live
            ? gt`This request cannot be answered from here.`
            : gt`The agent process is gone. Interrupt or restart the thread to respond.`}
        </NeedsChat>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {options.map((option, index) => (
            <HudButton
              key={option.decision}
              scale={scale}
              tone={option.decision === "accept" ? "primary" : "default"}
              hint={props.hints && index < 9 ? String(index + 1) : undefined}
              disabled={locked}
              description={option.warning}
              onClick={() => void decide(option)}
            >
              {option.warning ? (
                <TriangleAlertIcon aria-hidden className="me-1 inline size-3.5 align-text-bottom" />
              ) : null}
              {option.label}
            </HudButton>
          ))}
        </div>
      )}
      {options.map((option) =>
        option.warning ? (
          <Notice key={option.decision} scale={scale} tone="warning">
            {`${option.label}: ${option.warning}`}
          </Notice>
        ) : null,
      )}
      {props.canRespond ? null : (
        <Notice scale={scale} tone="warning">
          {gt`This connection cannot change threads or projects.`}
        </Notice>
      )}
      {sent === null ? null : (
        <Notice scale={scale} tone="sent">
          {gt`Sent: ${{ answer: sent }}`}
        </Notice>
      )}
      {error === null ? null : (
        <Notice scale={scale} tone="error">
          {error}
        </Notice>
      )}
    </section>
  );
}

function QuestionAnswer({
  ref,
  ...props
}: SharedProps & {
  readonly threadRef: ScopedThreadRef;
  readonly request: ThreadPendingUserInput;
  readonly cwd: string | undefined;
  readonly arrowKeys: boolean;
  readonly canRespond: boolean;
}) {
  const gt = useGT();
  const { request, scale, threadRef } = props;
  const { questions } = request;
  const respond = useOrchestrationCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const [drafts, setDrafts] = useState<Record<string, PendingUserInputDraftAnswer>>({});
  const [customOpen, setCustomOpen] = useState<ReadonlyArray<string>>([]);
  const [rawActiveIndex, setActiveIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const focusCustom = useRef<string | null>(null);
  const inFlight = useRef(false);
  // Files attached to the answer in the chat composer cannot be sent from here.
  const hasChatAttachments = useComposerDraftStore((state) =>
    questions.some((question) => {
      const draft =
        state.draftsByThreadKey[
          questionAttachmentDraftId(
            threadRef.environmentId,
            threadRef.threadId,
            request.requestId,
            question.id,
          )
        ];
      return draft !== undefined && draft.images.length + draft.files.length > 0;
    }),
  );

  const activeIndex = Math.max(0, Math.min(rawActiveIndex, questions.length - 1));
  const seeded = seedUserInputDraftAnswers(questions, drafts);
  const resolved = buildPendingUserInputAnswers(questions, seeded);
  const needsChat =
    request.responseCapability === "not_resumable"
      ? gt`The agent process is gone. Interrupt or restart the thread to respond.`
      : hasChatAttachments
        ? gt`This answer has attachments in the chat.`
        : questions.length === 0 || questions.some(questionNeedsChat)
          ? gt`This question cannot be answered from here.`
          : null;
  const locked = needsChat !== null || !props.canRespond || sending || sent !== null;
  const oneTap = questions.length === 1 && questions[0]?.multiSelect === false;
  const customVisible = (question: ThreadUserInputQuestion) =>
    question.allowCustomAnswer !== false &&
    (question.options.length === 0 ||
      customOpen.includes(question.id) ||
      (seeded[question.id]?.customAnswer ?? "") !== "");

  const send = async (answers: Record<string, PendingUserInputAnswer>) => {
    if (locked || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError(null);
    const result = await respond({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, requestId: request.requestId, answers },
    });
    inFlight.current = false;
    setSending(false);
    if (result._tag === "Success") {
      const summary = summarizeAnswers(questions, answers) || gt`No answer`;
      setSent(summary);
      props.onAnswered?.(summary);
    } else if (!isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(failure instanceof Error ? failure.message : gt`Failed to submit user input.`);
    }
  };

  const pick = (index: number, question: ThreadUserInputQuestion, value: string) => {
    if (locked) return;
    const next = {
      ...drafts,
      [question.id]: togglePendingUserInputOptionSelection(question, seeded[question.id], value),
    };
    setDrafts(next);
    setTouched(true);
    setActiveIndex(question.multiSelect ? index : Math.min(index + 1, questions.length - 1));
    if (!oneTap) return;
    const answers = buildPendingUserInputAnswers(
      questions,
      seedUserInputDraftAnswers(questions, next),
    );
    if (answers !== null) void send(answers);
  };

  const typeCustom = (question: ThreadUserInputQuestion, value: string) => {
    if (locked) return;
    setDrafts({
      ...drafts,
      [question.id]: setPendingUserInputCustomAnswer(question, seeded[question.id], value),
    });
    setTouched(true);
  };

  useImperativeHandle(ref, () => ({
    handleKey: (event) => {
      if (locked) return false;
      if (
        props.arrowKeys &&
        questions.length > 1 &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        setActiveIndex(activeIndex + (event.key === "ArrowUp" ? -1 : 1));
        return true;
      }
      if (event.key === "Enter") {
        if (!touched || resolved === null) return false;
        void send(resolved);
        return true;
      }
      if (!/^[1-9]$/.test(event.key)) return false;
      const question = questions[activeIndex];
      const option = question?.options[Number(event.key) - 1];
      if (question === undefined || option === undefined) return false;
      pick(activeIndex, question, option.value ?? option.label);
      return true;
    },
  }));

  return (
    <section aria-label={gt`Question`} className="flex min-w-0 flex-col gap-2">
      <ol className="flex min-w-0 flex-col gap-3">
        {questions.map((question, index) => {
          const active = index === activeIndex;
          const draft = seeded[question.id];
          return (
            <li
              key={question.id}
              className={cn(
                "flex min-w-0 flex-col gap-1.5",
                questions.length > 1 && "border-s-2 ps-2",
                questions.length > 1 && (active ? "border-hud-accent" : "border-transparent"),
              )}
            >
              <p className="font-mono text-2xs text-muted-foreground uppercase tracking-wide">
                {question.header}
                {question.multiSelect ? ` · ${gt`pick any`}` : ""}
                {question.required === false ? ` · ${gt`optional`}` : ""}
              </p>
              <ChatMarkdown
                text={question.question}
                cwd={props.cwd}
                threadRef={threadRef}
                environmentId={threadRef.environmentId}
                lineBreaks
                className={scale === "sofa" ? "text-xl 2xl:text-2xl" : "text-sm"}
              />
              {needsChat !== null ? null : (
                <div className="flex flex-wrap gap-1.5">
                  {question.options.map((option, optionIndex) => {
                    const value = option.value ?? option.label;
                    return (
                      <HudButton
                        key={value}
                        scale={scale}
                        selected={isPendingUserInputOptionSelected(question, draft, value)}
                        hint={
                          props.hints && active && optionIndex < 9
                            ? String(optionIndex + 1)
                            : undefined
                        }
                        disabled={locked}
                        onClick={() => pick(index, question, value)}
                      >
                        {option.label}
                        {option.description !== option.label ? (
                          <span className="text-muted-foreground">{` · ${option.description}`}</span>
                        ) : null}
                      </HudButton>
                    );
                  })}
                  {question.allowCustomAnswer !== false && !customVisible(question) ? (
                    <HudButton
                      scale={scale}
                      disabled={locked}
                      onClick={() => {
                        focusCustom.current = question.id;
                        setCustomOpen([...customOpen, question.id]);
                        setActiveIndex(index);
                      }}
                    >
                      {gt`Other…`}
                    </HudButton>
                  ) : null}
                </div>
              )}
              {needsChat === null && customVisible(question) ? (
                <input
                  ref={(node) => {
                    if (node === null || focusCustom.current !== question.id) return;
                    focusCustom.current = null;
                    node.focus();
                  }}
                  type="text"
                  value={draft?.customAnswer ?? ""}
                  disabled={locked}
                  aria-label={gt`Your own answer`}
                  placeholder={gt`Your own answer`}
                  onFocus={() => setActiveIndex(index)}
                  onChange={(event) => typeCustom(question, event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === "Escape") event.currentTarget.blur();
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    if (!event.repeat && resolved !== null) void send(resolved);
                  }}
                  className={cn(
                    "min-w-0 rounded-sm border border-hud-rule bg-background text-foreground placeholder:text-muted-foreground focus:border-hud-accent focus:outline-none disabled:opacity-50",
                    scale === "sofa"
                      ? "h-11 px-4 text-base 2xl:h-14 2xl:text-xl"
                      : "h-7 px-2 text-sm",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      {needsChat !== null ? (
        <NeedsChat scale={scale} onOpenChat={props.onOpenChat}>
          {needsChat}
        </NeedsChat>
      ) : !oneTap || questions.some(customVisible) ? (
        <div className="flex items-center gap-2">
          <HudButton
            scale={scale}
            tone="solid"
            disabled={locked || resolved === null}
            onClick={() => {
              if (resolved !== null) void send(resolved);
            }}
          >
            {gt`Send answer`}
          </HudButton>
          {props.hints && touched && resolved !== null && !locked ? (
            <Kbd variant={scale === "sofa" ? "tv" : "default"} aria-hidden>
              Enter
            </Kbd>
          ) : null}
        </div>
      ) : null}
      {props.canRespond ? null : (
        <Notice scale={scale} tone="warning">
          {gt`This connection cannot change threads or projects.`}
        </Notice>
      )}
      {sent === null ? null : (
        <Notice scale={scale} tone="sent">
          {gt`Sent: ${{ answer: sent }}`}
        </Notice>
      )}
      {error === null ? null : (
        <Notice scale={scale} tone="error">
          {error}
        </Notice>
      )}
    </section>
  );
}
