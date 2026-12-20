import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useState } from "react";

import { sidebarProviderEntriesAtom } from "~/components/Sidebar";
import { useNowMinute } from "~/hooks/useNowMinute";
import {
  readEnvironmentThreadGroupsEnabled,
  useDelegatedUnderParent,
  useProjects,
  useServerConfigs,
  useVisibleThreadShells,
} from "~/state/entities";
import { liveShellEnvironmentIdsAtom } from "~/state/shell";
import { readBuildingRules } from "./buildingRules";
import { buildWorldModel } from "./buildWorldModel";

export function useWorldModel() {
  const live = useAtomValue(liveShellEnvironmentIdsAtom);
  const connected = live.size > 0;
  const threads = useVisibleThreadShells(connected).filter((thread) =>
    live.has(thread.environmentId),
  );
  const projects = useProjects();
  const providers = useAtomValue(sidebarProviderEntriesAtom);
  const configs = useServerConfigs();
  const delegatedUnderParent = useDelegatedUnderParent();
  const now = useNowMinute();
  const [buildingRules] = useState(readBuildingRules);
  const groupsEnabled = [...configs.keys()].some(
    (id) => live.has(id) && readEnvironmentThreadGroupsEnabled(id),
  );
  // childThreadApprovalsAtom would open detail streams for children waiting for approval.
  const childApprovals = new Set(
    threads.flatMap((thread) =>
      thread.lineage.relationshipToParent === "subagent" && thread.hasPendingApprovals
        ? [scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))]
        : [],
    ),
  );
  const model = buildWorldModel({
    threads,
    projects,
    providers,
    delegatedUnderParent,
    now,
    groupsEnabled,
    buildingRules,
    childApprovals,
  });
  return { model, connected };
}
