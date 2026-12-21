import {
  EnvironmentId,
  MessageId,
  ProjectId,
  RunId,
  RuntimeRequestId,
  ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";
import { makeThreadFixture, type ThreadFixtureOverrides } from "~/test-fixtures";
import { buildWorldBrief } from "./buildWorldBrief";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const project = ProjectId.make("project");
const at = "2026-12-20T12:00:00.000Z";
const older = "2026-12-20T11:00:00.000Z";
const newer = "2026-12-20T13:00:00.000Z";
const now = "2026-12-20T14:00:00.000Z";

function shell(id: string, fields: ThreadFixtureOverrides = {}) {
  return makeThreadFixture({
    id: ThreadId.make(id),
    projectId: project,
    environmentId: local,
    ...fields,
  });
}

function request(
  id: string,
  kind: "command" | "user_input",
  createdAt: string,
  fields?: ThreadFixtureOverrides,
) {
  const thread = shell(id, {
    hasPendingApprovals: kind === "command",
    hasPendingUserInput: kind === "user_input",
    updatedAt: newer,
    ...fields,
  });
  return {
    ...thread,
    source: {
      ...thread.source,
      pendingRuntimeRequest: {
        id: RuntimeRequestId.make(id),
        kind,
        createdAt: DateTime.makeUnsafe(createdAt),
      },
    },
  };
}

function brief(
  threads: ReturnType<typeof shell>[],
  options: Partial<Parameters<typeof buildWorldBrief>[0]> = {},
) {
  return buildWorldBrief({
    threads,
    projects: [
      { environmentId: local, id: project, title: "Local work" },
      { environmentId: remote, id: project, title: "Remote work" },
    ],
    providers: new Map(),
    groupsEnabled: true,
    now,
    ...options,
  });
}

const runtime = {
  providerInstanceId: shell("fixture").providerInstanceId,
  status: "running",
  activeRunId: null,
  providerName: null,
  lastError: null,
  updatedAt: at,
} as const;

const finished = {
  runId: RunId.make("r"),
  status: "completed",
  completedAt: older,
  startedAt: null,
  requestedAt: null,
  assistantMessageId: null,
} as const;

describe("buildWorldBrief", () => {
  it("sorts needs by priority and time, then active and idle agents by last update", () => {
    const rows = [
      shell("idle-old", { updatedAt: older }),
      shell("read", { updatedAt: newer, latestRun: finished, lastVisitedAt: at }),
      shell("work-old", { updatedAt: older, runtime }),
      shell("work-new", { updatedAt: newer, runtime }),
      shell("limited", {
        updatedAt: newer,
        latestRun: { ...finished, status: "failed" },
        runtime: { ...runtime, status: "failed", lastErrorClass: "usage_limit" },
      }),
      shell("finished", { latestRun: { ...finished, completedAt: at }, lastVisitedAt: older }),
      shell("plan", { hasActionableProposedPlan: true, updatedAt: older }),
      request("question", "user_input", older),
      request("approve-z", "command", at),
      request("approve-a", "command", at),
      request("approve-old", "command", older),
    ];
    const result = brief(rows);
    expect(result.queue.map((agent) => [agent.ref.threadId, agent.need, agent.status])).toEqual([
      ["approve-old", "approval", "needs_review"],
      ["approve-a", "approval", "needs_review"],
      ["approve-z", "approval", "needs_review"],
      ["question", "question", "needs_review"],
      ["limited", "blocked", "blocked"],
      ["plan", "review", "needs_review"],
      ["finished", "review", "needs_review"],
      ["work-new", null, "working"],
      ["work-old", null, "working"],
      ["read", null, "idle"],
      ["idle-old", null, "idle"],
    ]);
    expect(result.queue[0]?.since).toBe(older);
    expect(result.counts).toEqual({ waiting: 7, working: 2, idle: 2 });
  });

  it("joins explicit groups by ID across environments and ranks initiatives by waiting count and wait age", () => {
    const group = { id: "initiative", name: "Design" };
    const rows = [
      shell("quiet", { updatedAt: now, group: { id: "solo", name: "Solo" } }),
      request("a", "command", at, { group }),
      request("r", "user_input", newer, { group, environmentId: remote }),
      request("old", "user_input", older, { environmentId: remote }),
      request("b", "command", at),
    ];
    const result = brief(rows);
    expect(
      result.initiatives.map((initiative) => [initiative.id, initiative.counts.waiting]),
    ).toEqual([
      ["group:initiative", 2],
      ["project:remote:project", 1],
      ["project:local:project", 1],
      ["group:solo", 0],
    ]);
    expect(result.initiatives[0]).toMatchObject({
      name: "Design",
      agentKeys: ["local:a", "remote:r"],
      updatedAt: newer,
    });
    expect(brief(rows, { groupsEnabled: false }).initiatives[0]?.name).toBe("Remote work");
    expect(
      brief(rows, { groupEnvironments: new Set([local]) }).queue.find(
        ({ key }) => key === "remote:r",
      )?.initiativeId,
    ).toBe("project:remote:project");
  });

  it("lists pinned and active roots or forks, with child waits shown on the parent", () => {
    const parent = shell("parent", {
      pinnedAt: at,
      runningSubagentCount: 4,
      pendingSubagentRequest: "approval",
    });
    const lineage = {
      parentThreadId: parent.id,
      rootThreadId: parent.id,
      relationshipToParent: "subagent",
    } as const;
    const result = brief([
      parent,
      shell("child", { lineage, runtime }),
      shell("fork", { lineage: { ...lineage, relationshipToParent: "fork" } }),
      shell("archived", { archivedAt: at }),
      shell("deleted", { deletedAt: at }),
      shell("snoozed", { snoozedUntil: "2026-12-21T00:00:00Z" }),
      shell("settled", { settledOverride: "settled" }),
    ]);
    expect(result.queue.map((agent) => agent.ref.threadId)).toEqual(["parent", "fork"]);
    expect(result.queue[0]).toMatchObject({
      subAgentCount: 4,
      need: "approval",
      summary: ["Thread", "A sub-agent needs your approval"],
    });
  });

  it("uses goal, TLDR and pending state in the summary and puts PDFs on the agent and initiative", () => {
    const row = request("agent", "command", older, {
      title: "**Billing follow-up**",
      goal: { status: "active", objective: "Choose **pilot pricing**" },
    });
    const result = brief([
      {
        ...row,
        source: {
          ...row.source,
          latestVisibleMessage: {
            id: MessageId.make("m"),
            role: "assistant",
            text: "**TL;DR:** Four teams asked for fixed pricing.\n\n[Compare options](file:///tmp/Pilot%20Plan.pdf)",
            updatedAt: DateTime.makeUnsafe(at),
          },
        },
      },
    ]);
    expect(result.queue[0]).toMatchObject({
      title: "Billing follow-up",
      summary: [
        "Choose pilot pricing",
        "Four teams asked for fixed pricing.",
        "Needs your approval to run a command",
      ],
      onePagers: [{ href: "file:///tmp/Pilot%20Plan.pdf", name: "Pilot Plan.pdf", at }],
    });
    expect(result.initiatives[0]?.hasOnePager).toBe(true);
  });
});
