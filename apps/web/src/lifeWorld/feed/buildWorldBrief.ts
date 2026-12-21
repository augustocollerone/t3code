import {
  scopeProjectRef,
  scopedProjectKey,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import {
  hasUnseenCompletion,
  resolveThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { TimestampFormat } from "@t3tools/contracts";
import { backgroundWorkHoldsCompletion } from "@t3tools/shared/orchestrationV2PendingBackgroundWork";
import * as DateTime from "effect/DateTime";
import { mSource, msg, part, plural } from "gt-react";

import type { MessageResolver } from "~/i18n/messages";
import { formatShortTimestamp } from "~/timestampFormat";
import type { AgentBrief, WorldBrief } from "../brief/types";
import { agentModel, type WorldProviders } from "./company";
import { findOnePagers } from "./findOnePagers";
import { rankBrief } from "./rankBrief";
import { summarizeText } from "./summarizeText";

interface WorldBriefInput {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projects: readonly Pick<EnvironmentProject, "id" | "environmentId" | "title">[];
  readonly providers: WorldProviders;
  readonly groupsEnabled: boolean;
  readonly groupEnvironments?: ReadonlySet<string>;
  readonly delegatedUnderParent?: ReadonlySet<string>;
  readonly now: string;
  readonly resolve?: MessageResolver;
  readonly timestampFormat?: TimestampFormat;
  readonly locale?: string;
}

type Thread = EnvironmentThreadShell;
type ListStatus = ReturnType<typeof resolveThreadListStatus>;

function disposition(thread: Thread, listStatus: ListStatus): Pick<AgentBrief, "need" | "status"> {
  switch (listStatus) {
    case "approval":
      return { need: "approval", status: "needs_review" };
    case "input":
    case "action":
      return { need: "question", status: "needs_review" };
    case "limited":
    case "failed":
      return { need: "blocked", status: "blocked" };
  }
  if (thread.hasActionableProposedPlan) return { need: "review", status: "needs_review" };
  if (
    listStatus === "working" ||
    listStatus === "preparing" ||
    (listStatus === "waiting" &&
      (thread.blockedOnThreadWait || backgroundWorkHoldsCompletion(thread.pendingBackgroundTasks)))
  ) {
    return { need: null, status: "working" };
  }
  if (hasUnseenCompletion(thread)) return { need: "review", status: "needs_review" };
  return { need: null, status: "idle" };
}

function sinceOf(thread: Thread, need: AgentBrief["need"]): string {
  const request = thread.source.pendingRuntimeRequest;
  const kind = request?.kind;
  switch (need) {
    case "approval":
      return request && kind !== "user_input" && kind !== "auth_refresh"
        ? DateTime.formatIso(request.createdAt)
        : thread.updatedAt;
    case "question":
      return request?.kind === "user_input"
        ? DateTime.formatIso(request.createdAt)
        : (thread.pendingUserInputAt ?? thread.updatedAt);
    case "blocked":
      return thread.latestRun?.status === "failed"
        ? (thread.latestRun.completedAt ?? thread.updatedAt)
        : thread.updatedAt;
    case "review":
      return thread.latestRun?.completedAt ?? thread.updatedAt;
    default:
      return thread.updatedAt;
  }
}

function stateLine(
  thread: Thread,
  listStatus: ListStatus,
  { need, status }: Pick<AgentBrief, "need" | "status">,
  since: string,
  input: WorldBriefInput,
  m: MessageResolver,
): string {
  const format = (time: string) =>
    formatShortTimestamp(time, input.timestampFormat ?? "locale", input.locale);
  if (need === "approval") {
    if (!thread.hasPendingApprovals && thread.pendingSubagentRequest === "approval") {
      return m(msg("A sub-agent needs your approval"));
    }
    return thread.source.pendingRuntimeRequest?.kind === "command"
      ? m(msg("Needs your approval to run a command"))
      : m(msg("Needs your approval"));
  }
  if (need === "question") {
    return listStatus === "action"
      ? m(msg("Waiting for you to finish a task"))
      : m(msg("Asked you a question"));
  }
  if (need === "blocked") {
    if (listStatus === "limited") {
      const resetAt = thread.runtime?.usageLimitResetAt ?? thread.source.usageLimitResetAt;
      const time = resetAt && format(resetAt);
      return time
        ? m(msg`Blocked: usage limit resets at ${{ time }}`)
        : m(msg("Blocked: usage limit reached"));
    }
    return m(msg("Blocked: the last run failed"));
  }
  if (need === "review") {
    return thread.hasActionableProposedPlan
      ? m(msg("Proposed a plan for your review"))
      : m(msg("Finished and waiting for your review"));
  }
  if (listStatus === "preparing") return m(msg("Preparing to start"));
  if (listStatus === "waiting" && status === "working")
    return m(msg("Waiting for background work"));
  if (listStatus === "working") {
    const count = thread.runningSubagentCount ?? 0;
    return count
      ? m(
          msg`Working · ${plural(
            { count },
            { one: "1 sub-agent", other: part`${{ count }} sub-agents` },
          )}`,
        )
      : m(msg("Working"));
  }
  if (listStatus === "request") return m(msg("A guest left a message"));
  const time = format(since);
  return time ? m(msg`Idle since ${{ time }}`) : m(msg("Idle"));
}

function summaryOf(
  thread: Thread,
  title: string,
  state: string,
  listStatus: ListStatus,
  m: MessageResolver,
): string[] {
  const objective = summarizeText(thread.goal?.objective ?? "");
  const message = thread.source.latestVisibleMessage;
  const gist = summarizeText(message?.text ?? "");
  const label = objective || title;
  const lines = [label];
  if (gist && gist.toLowerCase() !== label.toLowerCase()) {
    lines.push(message?.role === "user" ? summarizeText(m(msg`Last request: ${{ gist }}`)) : gist);
  } else if (listStatus === "failed") {
    const error = summarizeText(thread.runtime?.lastError ?? thread.source.lastError ?? "");
    if (error && error !== label) lines.push(error);
  } else {
    const pr = thread.linkedPullRequest ?? thread.pullRequests[0] ?? thread.branchPullRequest;
    if (pr) lines.push(m(msg`Pull request #${{ number: String(pr.number) }}`));
    else if (thread.branch) {
      const branch = thread.branch;
      lines.push(summarizeText(m(msg`Branch: ${{ branch }}`)));
    }
  }
  lines.push(summarizeText(state));
  return lines;
}

export function buildWorldBrief(input: WorldBriefInput): WorldBrief {
  const m = input.resolve ?? mSource;
  const projects = new Map(
    input.projects.map((project) => [
      scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
      project,
    ]),
  );
  const { pinnedThreads, activeThreads } = partitionThreadList({
    threads: input.threads,
    now: input.now,
    delegatedUnderParent: input.delegatedUnderParent ?? new Set(),
  });
  const rows = [...pinnedThreads, ...activeThreads].filter(
    (thread) => thread.deletedAt === null && thread.lineage.relationshipToParent !== "subagent",
  );
  return rankBrief(
    rows.map((thread) => {
      const ref = scopeThreadRef(thread.environmentId, thread.id);
      const projectKey = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
      // A group names an explicit cross-project workstream. The project is the stable fallback.
      const group =
        input.groupsEnabled && (input.groupEnvironments?.has(thread.environmentId) ?? true)
          ? thread.group
          : null;
      const initiative = group
        ? { id: `group:${group.id}`, name: group.name, source: "group" as const }
        : {
            id: `project:${projectKey}`,
            name: projects.get(projectKey)?.title ?? m(msg("Untitled project")),
            source: "project" as const,
          };
      const listStatus = resolveThreadListStatus(thread);
      const { need, status } = disposition(thread, listStatus);
      const since = sinceOf(thread, need);
      const message = thread.source.latestVisibleMessage;
      const title = summarizeText(thread.title) || m(msg("Untitled thread"));
      return {
        initiative,
        updatedAt: thread.updatedAt,
        agent: {
          key: scopedThreadKey(ref),
          ref,
          title,
          need,
          status,
          since,
          summary: summaryOf(
            thread,
            title,
            stateLine(thread, listStatus, { need, status }, since, input, m),
            listStatus,
            m,
          ),
          model: agentModel(
            thread.modelSelection.model,
            input.providers
              .get(thread.environmentId)
              ?.get(thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId),
          ),
          subAgentCount: thread.runningSubagentCount ?? 0,
          initiativeId: initiative.id,
          branch: thread.branch,
          onePagers: message
            ? findOnePagers(message.text, DateTime.formatIso(message.updatedAt))
            : [],
        },
      };
    }),
  );
}
