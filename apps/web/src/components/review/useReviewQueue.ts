import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";

import { useNowMinute } from "../../hooks/useNowMinute";
import {
  useDelegatedUnderParent,
  useQuietThreadShells,
  useServerConfigs,
} from "../../state/entities";
import { orderReviewQueue, type ReviewQueueEntry } from "./reviewQueue";

/** The threads that wait on the user, shared by Home, the sidebar and the review board. */
export function useReviewQueue(): ReadonlyArray<ReviewQueueEntry> {
  const threads = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const serverConfigs = useServerConfigs();
  const now = useNowMinute();
  const partition = partitionThreadList({
    threads,
    now,
    delegatedUnderParent,
    snoozeEnvironmentIds: serverConfigs,
    settlementEnvironmentIds: serverConfigs,
    workingShelfEnabled: true,
    isWorking: isThreadWorking,
  });
  return orderReviewQueue([...partition.pinnedThreads, ...partition.activeThreads]);
}

/** Stable across reloads; `/review?thread=<key>` opens the board on that entry. */
export function reviewEntryKey(entry: ReviewQueueEntry) {
  return scopedThreadKey(scopeThreadRef(entry.thread.environmentId, entry.thread.id));
}
