import {
  scopeProjectRef,
  scopedProjectKey,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import { Link } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useThreadRouteRef } from "../../hooks/useThreadRouteTarget";
import { cn } from "../../lib/utils";
import { useProjects } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { useReviewStatusLabel } from "../review/ReviewStatusTag";
import { reviewEntryKey, useReviewQueue } from "../review/useReviewQueue";
import { useSidebar } from "../ui/sidebar";

const ROW_LIMIT = 6;
const ROW_CLASS =
  "block min-w-0 rounded-sm border-s border-transparent px-2 py-0.5 hover:bg-accent focus-visible:outline focus-visible:outline-hud-accent";

export function SidebarNeedsMe() {
  const { isMobile, open, setOpenMobile } = useSidebar();
  if (!isMobile && !open) return null;

  return <NeedsMeQueue closeSidebar={isMobile ? () => setOpenMobile(false) : undefined} />;
}

function NeedsMeQueue({ closeSidebar }: { closeSidebar: (() => void) | undefined }) {
  const queue = useReviewQueue();
  const projects = useProjects();
  const threadRouteRef = useThreadRouteRef();
  const currentKey = threadRouteRef ? scopedThreadKey(threadRouteRef) : null;
  const statusLabel = useReviewStatusLabel();
  const gt = useGT();
  const messages = useMessages();
  const now = Date.parse(`${useNowMinute()}:00Z`);

  if (queue.length === 0) return null;

  const projectTitles = new Map(
    projects.map((project) => [
      scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
      project.title,
    ]),
  );
  const moreCount = queue.length - ROW_LIMIT;
  const unknownProject = gt`Unknown project`;

  return (
    <section className="mx-2 border-b border-hud-rule pb-1">
      <h2 className="flex items-center gap-2 px-2 py-1 font-mono text-2xs tracking-wide text-muted-foreground uppercase">
        <T>Needs me</T>
        <span className="font-mono text-hud-accent tabular-nums">{queue.length}</span>
      </h2>
      <ul>
        {queue.slice(0, ROW_LIMIT).map((entry) => {
          const { thread, status, waitingSince } = entry;
          const key = reviewEntryKey(entry);
          const isCurrent = key === currentKey;
          const projectTitle =
            projectTitles.get(
              scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId)),
            ) ?? unknownProject;
          const row = (
            <>
              <span className="block truncate text-sm leading-4 text-foreground">
                {thread.title}
              </span>
              <span className="flex min-w-0 items-center gap-1 text-2xs leading-3 text-muted-foreground">
                <span className="truncate">{projectTitle}</span>
                <span aria-hidden>·</span>
                <span className="shrink-0">{statusLabel(status)}</span>
                <span aria-hidden>·</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {formatRelativeTimeLabel(waitingSince, now, messages)}
                </span>
              </span>
            </>
          );
          const className = cn(ROW_CLASS, isCurrent && "border-hud-accent bg-accent");
          return (
            <li key={key}>
              {status === "ready" ? (
                <Link
                  to="/review"
                  search={{ thread: key }}
                  aria-current={isCurrent ? "true" : undefined}
                  className={className}
                  onClick={closeSidebar}
                >
                  {row}
                </Link>
              ) : (
                <Link
                  to="/$environmentId/$threadId"
                  params={buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id))}
                  aria-current={isCurrent ? "page" : undefined}
                  className={className}
                  onClick={closeSidebar}
                >
                  {row}
                </Link>
              )}
            </li>
          );
        })}
        {moreCount > 0 && (
          <li>
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className={cn(ROW_CLASS, "text-xs text-muted-foreground")}
              onClick={closeSidebar}
            >
              {gt`+${{ count: moreCount }} more`}
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
