// oxlint-disable t3code/no-untranslated-copy -- synthetic dev data for screenshots and performance checks, never shown to users of the live feed
import type {
  AgentStatus,
  BuildingKind,
  Company,
  WorldAgent,
  WorldBuilding,
  WorldGroup,
  WorldModel,
  WorldPet,
} from "../model";

const MODELS: ReadonlyArray<{ slug: string; label: string; company: Company; harness?: string }> = [
  { slug: "claude-fable-5-2", label: "Fable 5.2", company: "anthropic" },
  { slug: "claude-opus-5-5", label: "Opus 5.5", company: "anthropic" },
  { slug: "claude-sonnet-5-5", label: "Sonnet 5.5", company: "anthropic" },
  { slug: "gpt-6.3-astra", label: "GPT-6.3 Astra", company: "openai" },
  { slug: "gpt-6.2-sol", label: "GPT-6.2 Sol", company: "openai" },
  { slug: "grok-5-build", label: "Grok 5 Build", company: "xai" },
  { slug: "gemini-4-pro", label: "Gemini 4 Pro", company: "google", harness: "Antigravity" },
  { slug: "claude-opus-5-5", label: "Opus 5.5", company: "anthropic", harness: "Cursor" },
  { slug: "local-llm", label: "Local LLM", company: "unknown" },
];

const STATUSES: ReadonlyArray<AgentStatus> = [
  "working",
  "working",
  "working",
  "needs_review",
  "idle",
  "working",
  "blocked",
  "idle",
];

const DETAIL: Record<AgentStatus, string | null> = {
  working: null,
  needs_review: "Waiting for approval",
  blocked: "Usage limit reached",
  idle: null,
};

const TASKS = [
  "Fix flaky relay reconnect",
  "Port interiors to procedural modules",
  "Review PR #482",
  "Draft release notes",
  "Trace GPU spike on thread open",
  "Refactor seat allocator",
  "Write migration for groups",
  "Investigate pairing timeout",
  "Tune tag atlas",
  "Audit keyboard focus",
];

const BUILDINGS: ReadonlyArray<{ id: string; kind: BuildingKind; title: string; share: number }> = [
  { id: "workshop", kind: "workshop", title: "Workshop", share: 0.3 },
  { id: "office", kind: "office", title: "Office", share: 0.55 },
  { id: "home", kind: "home", title: "Personal Life", share: 0.15 },
];

const GROUP_NAMES = ["Launch crew", "Perf strike team", "Docs sprint", "Release train"];

function pet(parentKey: string, index: number, seed: number): WorldPet {
  const key = `${parentKey}/pet-${index}`;
  const status = STATUSES[(seed + index * 3) % STATUSES.length]!;
  return {
    key,
    ref: { environmentId: "demo", threadId: key },
    title: `Sub-agent ${index + 1}`,
    status,
    company: MODELS[(seed + index) % MODELS.length]!.company,
    needsApproval: status === "needs_review",
  };
}

function agent(buildingId: string, index: number, seed: number): WorldAgent {
  const key = `demo:${buildingId}-${index}`;
  const model = MODELS[seed % MODELS.length]!;
  const status = STATUSES[seed % STATUSES.length]!;
  const petCount = seed % 5 === 0 ? 7 : seed % 3 === 0 ? (seed % 4) + 1 : 0;
  return {
    key,
    ref: { environmentId: "demo", threadId: `${buildingId}-${index}` },
    title: TASKS[seed % TASKS.length]!,
    status,
    statusDetail: DETAIL[status],
    model: {
      slug: model.slug,
      label: model.label,
      company: model.company,
      harness: model.harness ?? null,
    },
    projectName: buildingId,
    groupId: null,
    pets: Array.from({ length: Math.min(petCount, 6) }, (_, i) => pet(key, i, seed)),
    petCount,
    homeBuildingId: null,
    updatedAt: new Date(Date.UTC(2026, 11, 20, 8, seed % 60)).toISOString(),
  };
}

/** A synthetic world for the dev harness, screenshots and performance checks. Deterministic. */
export function buildDemoModel(agentCount: number): WorldModel {
  let seed = 0;
  let remaining = agentCount;
  const buildings: WorldBuilding[] = BUILDINGS.map((def, buildingIndex) => {
    const count =
      buildingIndex === BUILDINGS.length - 1 ? remaining : Math.round(agentCount * def.share);
    remaining -= count;
    const agents = Array.from({ length: Math.max(0, count) }, (_, i) => agent(def.id, i, seed++));
    const groupSizes = count >= 20 ? [9, 5, 3] : count >= 8 ? [5, 3] : count >= 4 ? [2] : [];
    const groups: WorldGroup[] = [];
    let cursor = 1;
    groupSizes.forEach((size, groupIndex) => {
      const id = `${def.id}-group-${groupIndex}`;
      const members = agents.slice(cursor, cursor + size);
      cursor += size + 1;
      if (members.length < 2) return;
      for (const member of members) {
        agents[agents.indexOf(member)] = { ...member, groupId: id };
      }
      groups.push({
        id,
        name: GROUP_NAMES[(buildingIndex + groupIndex) % GROUP_NAMES.length]!,
        icon: null,
        memberKeys: members.map((member) => member.key),
      });
    });
    return { id: def.id, kind: def.kind, title: def.title, agents, groups };
  });
  return { buildings, groupsEnabled: true };
}
