import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";

export type ReviewStatus = Extract<
  ThreadListStatus,
  "approval" | "input" | "request" | "failed" | "limited" | "ready"
>;

export interface ReviewQueueEntry {
  readonly thread: EnvironmentThreadShell;
  readonly status: ReviewStatus;
  /** When the thread started waiting on the user, for ordering and the "waiting for" label. */
  readonly waitingSince: string;
}

const PRIORITY: Record<ReviewStatus, number> = {
  approval: 0,
  input: 0,
  request: 0,
  failed: 1,
  limited: 1,
  ready: 2,
};

function asReviewStatus(status: ThreadListStatus): ReviewStatus | null {
  return status in PRIORITY ? (status as ReviewStatus) : null;
}

/**
 * Threads that wait on the user: the sidebar's pinned and active rows minus working ones.
 * Blocked threads come first, then failures, then finished work; each group oldest first.
 */
export function orderReviewQueue(
  threads: ReadonlyArray<EnvironmentThreadShell>,
): ReadonlyArray<ReviewQueueEntry> {
  const entries: ReviewQueueEntry[] = [];
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    if (isThreadWorking(thread)) continue;
    const status = asReviewStatus(resolveThreadListRowStatus(thread));
    if (status === null) continue;
    if (status === "ready" && thread.latestRun === null) continue;
    entries.push({
      thread,
      status,
      waitingSince:
        thread.pendingUserInputAt ??
        thread.latestRun?.completedAt ??
        thread.latestRun?.requestedAt ??
        thread.updatedAt,
    });
  }
  return entries.sort(
    (left, right) =>
      PRIORITY[left.status] - PRIORITY[right.status] ||
      left.waitingSince.localeCompare(right.waitingSince) ||
      left.thread.id.localeCompare(right.thread.id),
  );
}
