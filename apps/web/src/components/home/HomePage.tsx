import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { Link } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { isElectron } from "~/env";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "../../lib/utils";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { HudLabel } from "../review/hud";
import type { ReviewQueueEntry } from "../review/reviewQueue";
import { ReviewStatusTag } from "../review/ReviewStatusTag";
import { reviewEntryKey, useReviewQueue } from "../review/useReviewQueue";
import { Kbd } from "../ui/kbd";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { ActiveSpaces } from "./ActiveSpaces";
import { HomeCard, HomeReceiptCard } from "./HomeCard";
import { HomeComposer } from "./HomeComposer";
import { clearReceipts, homeItems, reconcileReceipts, useHomeReceipts } from "./homeReceipts";
import { useHomeKeys } from "./useHomeKeys";

const LINK =
  "rounded-sm font-mono text-muted-foreground text-xs hover:text-foreground focus-visible:outline-2 focus-visible:outline-hud-accent focus-visible:-outline-offset-2";

/** What needs the user first, answerable in place; running work after it. */
export function HomePage() {
  const gt = useGT();
  const messages = useMessages();
  const queue = useReviewQueue();
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const receipts = useHomeReceipts();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const cardsRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ key: string | null; index: number }>({
    key: null,
    index: 0,
  });

  const keys = queue.map(reviewEntryKey);
  const queueSignature = keys.join("\n");
  const items = homeItems(queue, keys, receipts);
  // Keep the card the user is on; when it goes away, the next one takes its place.
  const found = cursor.key === null ? -1 : items.findIndex((item) => item.key === cursor.key);
  const index =
    items.length === 0 ? 0 : Math.min(found >= 0 ? found : cursor.index, items.length - 1);
  const waiting = queue.length;
  const blocked = queue.filter(
    (entry) =>
      entry.status === "approval" || entry.status === "input" || entry.status === "request",
  ).length;
  const running = threads.filter(
    (thread) => thread.archivedAt == null && thread.deletedAt == null && isThreadWorking(thread),
  ).length;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the receipt store follows the queue: a thread that waits again loses its receipt
  useEffect(() => {
    useHomeReceipts.setState(
      (current) => reconcileReceipts(current, new Set(queueSignature.split("\n"))),
      true,
    );
  }, [queueSignature]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- receipts last for one visit to Home
  useEffect(() => clearReceipts, []);

  const projectOf = (entry: ReviewQueueEntry) =>
    projects.find(
      (project) =>
        project.environmentId === entry.thread.environmentId &&
        project.id === entry.thread.projectId,
    );
  const focus = (next: number, scroll: boolean) => {
    const clamped = Math.max(0, Math.min(next, items.length - 1));
    const key = items[clamped]?.key ?? null;
    if (key !== cursor.key || clamped !== cursor.index) setCursor({ key, index: clamped });
    if (!scroll || key === null) return;
    for (const card of cardsRef.current?.querySelectorAll<HTMLElement>("[data-home-card]") ?? []) {
      if (card.dataset.homeCard === key) card.scrollIntoView({ block: "nearest" });
    }
  };

  useHomeKeys(true, (event) => {
    switch (event.key) {
      case "ArrowUp":
      case "k":
      case "K":
        event.preventDefault();
        focus(index - 1, true);
        return;
      case "ArrowDown":
      case "j":
      case "J":
        event.preventDefault();
        focus(index + 1, true);
        return;
      case "Escape":
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        return;
    }
  });

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="gap-3 border-hud-rule border-b">
          <h1 className="font-medium text-sm">{gt`Home`}</h1>
          <p className="min-w-0 truncate font-mono text-muted-foreground text-xs tabular-nums">
            {gt`${{ waiting }} waiting · ${{ blocked }} blocked · ${{ running }} running`}
          </p>
          <span className="ms-auto hidden items-center gap-1 xl:flex" aria-hidden>
            {["↑", "↓", "1-9", "R", "Z", "S", "O"].map((key) => (
              <Kbd key={key}>
                <span className="font-mono">{key}</span>
              </Kbd>
            ))}
          </span>
          <Link to="/review" className={cn(LINK, "ms-auto shrink-0 xl:ms-2")}>
            {gt`Review board`}
          </Link>
        </WorkspacePageHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <aside className="order-2 flex min-w-0 flex-col gap-4 p-3 pb-40 lg:order-1 lg:w-96 lg:shrink-0 lg:overflow-y-auto lg:border-hud-rule lg:border-e">
            <section className="hidden min-w-0 lg:block" aria-label={gt`Needs you`}>
              <HudLabel count={waiting} className="border-hud-rule border-b px-2 py-1">
                {gt`Needs you`}
              </HudLabel>
              <ul>
                {items.map((item, itemIndex) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      aria-current={itemIndex === index ? "true" : undefined}
                      onClick={() => focus(itemIndex, true)}
                      className={cn(
                        "flex h-8 w-full min-w-0 items-center gap-2 border-hud-rule border-s-2 border-b px-2 text-start hover:bg-accent focus-visible:outline-2 focus-visible:outline-hud-accent focus-visible:-outline-offset-2",
                        itemIndex === index
                          ? "border-s-hud-accent bg-accent"
                          : "border-s-transparent",
                      )}
                    >
                      {item.entry ? (
                        <>
                          <ReviewStatusTag status={item.entry.status} />
                          <span className="min-w-0 flex-1 truncate text-foreground text-sm">
                            {item.entry.thread.title}
                          </span>
                          <span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">
                            {formatRelativeTimeLabel(item.entry.waitingSince, now, messages)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="shrink-0 border border-hud-rule px-1.5 py-px font-mono text-2xs text-muted-foreground uppercase leading-4 tracking-wide">
                            {gt({ context: "an answer was sent" })`Sent`}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-muted-foreground text-sm line-through">
                            {item.receipt.title}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <ActiveSpaces />
          </aside>

          <main
            ref={cardsRef}
            className="hud-grid order-1 flex min-w-0 flex-col gap-2 p-3 lg:order-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-40"
          >
            {items.length === 0 ? (
              <p className="px-1 py-2 text-muted-foreground text-sm">{gt`Nothing waits on you`}</p>
            ) : (
              items.map((item, itemIndex) =>
                item.entry ? (
                  <HomeCard
                    key={item.key}
                    entry={item.entry}
                    itemKey={item.key}
                    position={itemIndex}
                    projectTitle={projectOf(item.entry)?.title}
                    projectRoot={projectOf(item.entry)?.workspaceRoot}
                    focused={itemIndex === index}
                    onFocus={() => focus(itemIndex, false)}
                  />
                ) : (
                  <HomeReceiptCard
                    key={item.key}
                    receipt={item.receipt}
                    focused={itemIndex === index}
                    onFocus={() => focus(itemIndex, false)}
                  />
                ),
              )
            )}
          </main>
        </div>
        <HomeComposer />
      </div>
    </SidebarInset>
  );
}
