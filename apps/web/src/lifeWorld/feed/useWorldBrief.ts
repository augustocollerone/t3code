import { useAtomValue } from "@effect/atom-react";
import { useLocale, useMessages } from "gt-react";

import { sidebarProviderEntriesAtom } from "~/components/Sidebar";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useClientSettings } from "~/hooks/useSettings";
import {
  useDelegatedUnderParent,
  useProjects,
  useServerConfigs,
  useVisibleThreadShells,
} from "~/state/entities";
import { liveShellEnvironmentIdsAtom } from "~/state/shell";
import type { WorldBrief } from "../brief/types";
import { buildWorldBrief } from "./buildWorldBrief";

export function useWorldBrief(): WorldBrief {
  const live = useAtomValue(liveShellEnvironmentIdsAtom);
  const shells = useVisibleThreadShells(live.size > 0);
  const projects = useProjects();
  const providers = useAtomValue(sidebarProviderEntriesAtom);
  const configs = useServerConfigs();
  const delegatedUnderParent = useDelegatedUnderParent();
  const now = useNowMinute();
  const resolve = useMessages();
  const locale = useLocale();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const groupEnvironments = new Set(
    [...live].filter((id) => configs.get(id)?.settings.threadGroupsEnabled === true),
  );
  return buildWorldBrief({
    threads: shells.filter((thread) => live.has(thread.environmentId)),
    projects,
    providers,
    delegatedUnderParent,
    now,
    resolve,
    locale,
    timestampFormat,
    groupsEnabled: groupEnvironments.size > 0,
    groupEnvironments,
  });
}
