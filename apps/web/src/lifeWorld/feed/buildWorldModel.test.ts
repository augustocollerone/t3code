import {
  EnvironmentId,
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  RunId,
  ThreadId,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { makeThreadFixture, type ThreadFixtureOverrides } from "~/test-fixtures";
import { buildWorldModel } from "./buildWorldModel";
import { modelCompany } from "./company";

const now = "2026-01-05T00:00:00.000Z";
const env = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const projectId = ProjectId.make("p");
const instanceId = ProviderInstanceId.make("same-id");
const group = { id: "g", name: "Design" };
const runtime = {
  providerInstanceId: instanceId,
  status: "running",
  activeRunId: null,
  providerName: null,
  lastError: null,
  updatedAt: now,
} as const;
function shell(id: string, overrides: ThreadFixtureOverrides = {}) {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId: env,
    projectId,
    modelSelection: { instanceId, model: "claude-opus-5-5" },
    ...overrides,
  });
}
function world(
  threads: ReturnType<typeof shell>[],
  overrides: Partial<Parameters<typeof buildWorldModel>[0]> = {},
) {
  return buildWorldModel({
    now,
    threads,
    groupsEnabled: true,
    buildingRules: new Map(),
    childApprovals: new Set(),
    delegatedUnderParent: new Set(),
    projects: [
      { id: projectId, environmentId: env, title: "Hardware", workspaceRoot: "/workbench" },
      { id: projectId, environmentId: remote, title: "Team", workspaceRoot: "/projects/office" },
    ],
    providers: new Map([
      [
        env,
        new Map([
          [
            instanceId,
            {
              driverKind: ProviderDriverKind.make("claudeAgent"),
              displayName: "Claude",
              models: [],
            },
          ],
        ]),
      ],
      [
        remote,
        new Map([
          [
            instanceId,
            { driverKind: ProviderDriverKind.make("cursor"), displayName: "Cursor", models: [] },
          ],
        ]),
      ],
    ]),
    ...overrides,
  });
}

describe("Life World", () => {
  it.each([
    ["claude-opus-5-5", "anthropic"],
    ["fable", "anthropic"],
    ["opus", "anthropic"],
    ["sonnet", "anthropic"],
    ["haiku", "anthropic"],
    ["gpt-6.3-astra", "openai"],
    ["o1", "openai"],
    ["o3-mini", "openai"],
    ["o4-mini", "openai"],
    ["codex", "openai"],
    ["grok-5", "xai"],
    ["google/gemini-4", "google"],
    ["local", "unknown"],
  ])("recognizes %s", (slug, company) => expect(modelCompany(slug)).toBe(company));

  it("uses the slug before the catalog hint and the driver last", () => {
    expect(modelCompany("claude-fable", "OpenAI", "codex")).toBe("anthropic");
    expect(modelCompany("custom", "Google", "codex")).toBe("google");
    expect(modelCompany("custom", undefined, "codex")).toBe("openai");
    expect(modelCompany("custom", undefined, "claudeAgent")).toBe("anthropic");
    expect(modelCompany("custom", undefined, "grok")).toBe("xai");
  });

  it("joins by group id across environments, breaks ties in building order and moves only visitors", () => {
    const a = shell("a", { group });
    const b = shell("a", { group, environmentId: remote });
    const c = shell("c", { group, environmentId: remote });
    const tie = world([b, a]).buildings;
    expect(tie.map((building) => building.kind)).toEqual(["workshop", "office", "home"]);
    expect(tie[0]?.groups[0]?.memberKeys).toEqual(["local:a", "remote:a"]);
    expect(tie[0]?.agents[0]?.model).toMatchObject({
      label: "Opus 5.5",
      company: "anthropic",
      harness: null,
    });
    expect(tie[0]?.agents[1]).toMatchObject({
      homeBuildingId: "office",
      model: { harness: "Cursor" },
    });
    expect(tie[1]?.agents).toHaveLength(0);
    const majority = world([c, b, a]).buildings;
    expect(majority[1]?.agents.map((agent) => agent.homeBuildingId)).toEqual([
      "workshop",
      null,
      null,
    ]);
    expect(majority[0]?.agents).toHaveLength(0);
    expect(
      world([a, b], { groupsEnabled: false }).buildings.map((building) => building.agents.length),
    ).toEqual([1, 1, 0]);
    expect(world([a]).buildings[0]?.agents[0]?.groupId).toBeNull();
  });

  it("keeps live children with their scoped parent and lists forks independently", () => {
    const parent = shell("p", {
      group,
      runningSubagentCount: 4,
      runtime,
    });
    const lineage = {
      parentThreadId: parent.id,
      rootThreadId: parent.id,
      relationshipToParent: "subagent",
    } as const;
    const child = shell("child", { lineage, group, runtime });
    const { agents, groups } = world(
      [
        parent,
        child,
        shell("done", { lineage }),
        shell("fork", { lineage: { ...lineage, relationshipToParent: "fork" } }),
        shell("p", { environmentId: remote }),
      ],
      { childApprovals: new Set(["local:child"]) },
    ).buildings[0]!;
    expect(groups).toHaveLength(0);
    expect(agents.map((a) => a.key)).toEqual(["local:fork", "local:p"]);
    expect(agents[1]).toMatchObject({
      status: "needs_review",
      petCount: 4,
      pets: [{ key: "local:child", needsApproval: true, status: "needs_review" }],
    });
    expect(world([shell("p"), child]).buildings[0]?.agents[0]?.petCount).toBe(1);
  });

  it("uses a runtime instance catalog before the configured harness and falls back to project ids", () => {
    const thread = shell("model", {
      modelSelection: { instanceId: ProviderInstanceId.make("other"), model: "custom" },
      runtime,
    });
    const result = world([thread], {
      buildingRules: new Map([
        ["Hardware", "office"],
        [projectId, "home"],
      ]),
      providers: new Map([
        [
          env,
          new Map([
            [
              instanceId,
              {
                driverKind: ProviderDriverKind.make("cursor"),
                displayName: "Cursor",
                models: [
                  {
                    slug: "custom",
                    name: "Full model name",
                    shortName: "Claude Opus 5.5",
                    subProvider: "Anthropic",
                    isCustom: true,
                    capabilities: null,
                  },
                ],
              },
            ],
          ]),
        ],
      ]),
    });
    expect(result.buildings[2]?.agents[0]?.model).toEqual({
      slug: "custom",
      label: "Opus 5.5",
      company: "anthropic",
      harness: "Cursor",
    });
  });

  it("partitions like the sidebar and keeps seats stable through status changes", () => {
    const completed = {
      runId: RunId.make("r"),
      status: "completed",
      completedAt: now,
      startedAt: null,
      requestedAt: null,
      assistantMessageId: null,
    } as const;
    const rows = [
      shell("a", { runtime, createdAt: now }),
      shell("b", { hasPendingUserInput: true }),
      shell("c", { hasPendingApprovals: true }),
      shell("d", { runtime: { ...runtime, status: "failed" } }),
      shell("e", { runtime: { ...runtime, status: "failed", lastErrorClass: "usage_limit" } }),
      shell("f", { latestRun: completed, lastVisitedAt: "2026-01-01T00:00:00Z" }),
      shell("g", { latestRun: completed, lastVisitedAt: now, pinnedAt: now }),
      shell("settled", { settledOverride: "settled" }),
      shell("archived", { archivedAt: now }),
      shell("snoozed", { snoozedUntil: "2026-02-01T00:00:00Z" }),
    ];
    const agents = world(rows).buildings[0]!.agents;
    expect(agents.map((a) => a.ref.threadId)).toEqual(["b", "c", "d", "e", "f", "g", "a"]);
    expect(agents.map((a) => a.status)).toEqual([
      "needs_review",
      "needs_review",
      "blocked",
      "blocked",
      "needs_review",
      "idle",
      "working",
    ]);
    expect(agents[4]?.model.label).toBe("Opus 5.5");
    expect(
      world([shell("gpt", { modelSelection: { instanceId, model: "gpt-6.3-astra" } })], {
        buildingRules: new Map([["Hardware", "home"]]),
      }).buildings[2]?.agents[0]?.model.label,
    ).toBe("GPT-6.3 Astra");
  });
});
