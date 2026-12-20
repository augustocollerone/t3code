import {
  scopeProjectRef,
  scopedProjectKey,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { threadGroups } from "@t3tools/client-runtime/state/thread-groups";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import {
  hasUnseenCompletion,
  resolveThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { isLiveSubagentShell } from "@t3tools/contracts";
import type { BuildingKind, WorldAgent, WorldGroup, WorldModel, WorldPet } from "../model";
import { buildingFor, type BuildingRules, type WorldProject } from "./buildingRules";
import { agentModel, type WorldProviders } from "./company";

interface WorldInput {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projects: readonly WorldProject[];
  readonly providers: WorldProviders;
  readonly groupsEnabled: boolean;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly childApprovals: ReadonlySet<string>;
  readonly buildingRules: BuildingRules;
  readonly now: string;
}

function statusOf(thread: EnvironmentThreadShell): Pick<WorldAgent, "status" | "statusDetail"> {
  switch (resolveThreadListStatus(thread)) {
    case "working":
      return { status: "working", statusDetail: "Working" };
    case "approval":
      return { status: "needs_review", statusDetail: "Waiting for approval" };
    case "input":
      return { status: "needs_review", statusDetail: "Asked a question" };
    case "limited":
      return { status: "blocked", statusDetail: "Usage limit" };
    case "failed":
      return { status: "blocked", statusDetail: "Failed" };
    default:
      return hasUnseenCompletion(thread)
        ? { status: "needs_review", statusDetail: "New result" }
        : { status: "idle", statusDetail: null };
  }
}

function threadKey(thread: EnvironmentThreadShell) {
  return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
}

function byCreation(a: EnvironmentThreadShell, b: EnvironmentThreadShell) {
  return (
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || threadKey(a).localeCompare(threadKey(b))
  );
}

function building(kind: BuildingKind, title: string) {
  return {
    id: kind,
    kind,
    title,
    agents: new Array<WorldAgent>(),
    groups: new Array<WorldGroup>(),
  };
}

export function buildWorldModel(input: WorldInput): WorldModel {
  const { threads, groupsEnabled, childApprovals } = input;
  const buildings = {
    workshop: building("workshop", "Workshop"),
    office: building("office", "Office"),
    home: building("home", "Personal Life"),
  };
  const projects = new Map(
    input.projects.map((project) => [
      scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
      project,
    ]),
  );
  const modelOf = (thread: EnvironmentThreadShell) =>
    agentModel(
      thread.modelSelection.model,
      input.providers
        .get(thread.environmentId)
        ?.get(thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId),
    );
  const petsByParent = new Map<string, WorldPet[]>();
  const children = threads.filter(
    (t) =>
      t.lineage.relationshipToParent === "subagent" &&
      !t.archivedAt &&
      !t.deletedAt &&
      isLiveSubagentShell(t.source),
  );
  for (const child of children.sort(byCreation)) {
    if (!child.lineage.parentThreadId) continue;
    const parent = scopedThreadKey(
      scopeThreadRef(child.environmentId, child.lineage.parentThreadId),
    );
    const key = threadKey(child);
    const pets = petsByParent.get(parent) ?? [];
    const needsApproval =
      childApprovals.has(key) ||
      child.hasPendingApprovals ||
      child.pendingSubagentRequest === "approval";
    pets.push({
      key,
      ref: scopeThreadRef(child.environmentId, child.id),
      title: child.title,
      status: needsApproval ? "needs_review" : statusOf(child).status,
      company: modelOf(child).company,
      needsApproval,
    });
    petsByParent.set(parent, pets);
  }

  const { pinnedThreads, activeThreads } = partitionThreadList({
    threads,
    now: input.now,
    delegatedUnderParent: input.delegatedUnderParent,
  });
  const rows = [...pinnedThreads, ...activeThreads]
    .filter((thread) => !thread.deletedAt)
    .sort(byCreation)
    .map((thread) => {
      const project = projects.get(
        scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId)),
      );
      return {
        thread,
        key: threadKey(thread),
        group: thread.group,
        project,
        home: buildingFor(thread.projectId, project, input.buildingRules),
      };
    });
  const hosts = new Map<string, BuildingKind>();
  if (groupsEnabled) {
    for (const [id, members] of threadGroups(rows)) {
      if (members.length < 2) continue;
      const counts = { workshop: 0, office: 0, home: 0 };
      for (const member of members) counts[member.home]++;
      const host = Object.values(buildings).reduce((best, next) =>
        counts[next.id] > counts[best.id] ? next : best,
      );
      hosts.set(id, host.id);
      const group = (members.find((member) => member.group?.icon) ?? members[0]!).group!;
      const icon = group.icon;
      host.groups.push({
        id,
        name: group.name,
        icon: !icon
          ? null
          : icon.kind === "emoji"
            ? icon.emoji
            : icon.kind === "lucide"
              ? icon.name
              : icon.text,
        memberKeys: members.map((member) => member.key),
      });
    }
  }
  for (const { thread, key, group, project, home } of rows) {
    const host = group && hosts.get(group.id);
    const pets = petsByParent.get(key) ?? [];
    buildings[host ?? home].agents.push({
      key,
      ref: scopeThreadRef(thread.environmentId, thread.id),
      title: thread.title,
      ...statusOf(
        pets.some((pet) => pet.needsApproval)
          ? { ...thread, pendingSubagentRequest: "approval" }
          : thread,
      ),
      model: modelOf(thread),
      projectName: project?.title ?? null,
      groupId: host && group ? group.id : null,
      pets,
      petCount: Math.max(thread.runningSubagentCount ?? 0, pets.length),
      homeBuildingId: host && host !== home ? home : null,
      updatedAt: thread.updatedAt,
    });
  }
  return { buildings: Object.values(buildings), groupsEnabled };
}
