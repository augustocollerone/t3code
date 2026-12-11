import { scopeProjectRef, scopedProjectKey } from "@t3tools/client-runtime/environment";
import {
  deriveLogicalProjectKeyFromSettings,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { Link } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { formatRelativeTimeLabel } from "../../timestampFormat";

export function ActiveSpaces() {
  const gt = useGT();
  const messages = useMessages();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const groupingSettings = useClientSettings(selectProjectGroupingSettings);

  const activity = new Map<string, { count: number; updatedAt: string }>();
  for (const thread of threads) {
    if (thread.archivedAt != null || thread.deletedAt != null || !isThreadWorking(thread)) continue;
    const key = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
    const previous = activity.get(key);
    activity.set(key, {
      count: (previous?.count ?? 0) + 1,
      updatedAt:
        previous && Date.parse(previous.updatedAt) > Date.parse(thread.updatedAt)
          ? previous.updatedAt
          : thread.updatedAt,
    });
  }

  const spaces = projects
    .flatMap((project) => {
      if (project.archivedAt != null) return [];
      const key = scopedProjectKey(scopeProjectRef(project.environmentId, project.id));
      const running = activity.get(key);
      return running ? [{ key, project, ...running }] : [];
    })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return (
    <section className="min-w-0">
      <h2 className="flex items-center gap-2 border-b border-hud-rule px-2 py-1 font-mono text-2xs tracking-wide text-muted-foreground uppercase">
        <T>Active spaces</T>
        <span className="tabular-nums">{spaces.length}</span>
      </h2>
      {spaces.length === 0 ? (
        <p className="px-2 py-1 text-xs text-muted-foreground">
          <T>Nothing is running.</T>
        </p>
      ) : (
        <ul>
          {spaces.map(({ key, project, count, updatedAt }) => (
            <li key={key}>
              <Link
                to="/projects/$projectKey"
                params={{
                  projectKey: deriveLogicalProjectKeyFromSettings(project, groupingSettings),
                }}
                className="flex h-8 min-w-0 items-center gap-2 rounded-sm border-b border-hud-rule px-2 hover:bg-accent focus-visible:outline focus-visible:outline-hud-accent"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {project.title}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {gt`${{ count }} running`}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {formatRelativeTimeLabel(updatedAt, now, messages)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
