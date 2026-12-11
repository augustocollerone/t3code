import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

import type { ReviewQueueEntry } from "../review/reviewQueue";

/** What Home sent for a thread. The thread leaves the queue, so the card's text is kept here. */
export interface HomeReceipt {
  readonly key: string;
  readonly threadRef: ScopedThreadRef;
  readonly title: string;
  readonly project: string | undefined;
  readonly summary: string;
  readonly sentAt: string;
  /** Where the card was in the list, so the receipt takes its place. */
  readonly position: number;
  /** Set once the thread left the queue. A thread that is back after that waits anew. */
  readonly left: boolean;
}

export type HomeReceipts = Readonly<Record<string, HomeReceipt>>;

export type HomeItem =
  | { readonly key: string; readonly entry: ReviewQueueEntry; readonly receipt?: undefined }
  | { readonly key: string; readonly receipt: HomeReceipt; readonly entry?: undefined };

/** Session-only: Home empties it when it is left, and a reload starts empty. */
export const useHomeReceipts = create<HomeReceipts>(() => ({}));

export function recordReceipt(receipt: Omit<HomeReceipt, "left">) {
  useHomeReceipts.setState(
    (receipts) => ({ ...receipts, [receipt.key]: { ...receipt, left: false } }),
    true,
  );
}

export function dropReceipt(key: string) {
  useHomeReceipts.setState((receipts) => {
    if (!Object.hasOwn(receipts, key)) return receipts;
    const { [key]: _dropped, ...rest } = receipts;
    return rest;
  }, true);
}

export function clearReceipts() {
  useHomeReceipts.setState({}, true);
}

/**
 * Follows the queue: marks a receipt whose thread left, and drops one whose thread came back
 * after it left. Returns the input when nothing changes.
 */
export function reconcileReceipts(
  receipts: HomeReceipts,
  queueKeys: ReadonlySet<string>,
): HomeReceipts {
  let next: Record<string, HomeReceipt> | null = null;
  for (const receipt of Object.values(receipts)) {
    const waiting = queueKeys.has(receipt.key);
    if (waiting === receipt.left) {
      next ??= { ...receipts };
      if (waiting) delete next[receipt.key];
      else next[receipt.key] = { ...receipt, left: true };
    }
  }
  return next ?? receipts;
}

/** The queue, with each answered thread's receipt where its card was. */
export function homeItems(
  queue: ReadonlyArray<ReviewQueueEntry>,
  keys: ReadonlyArray<string>,
  receipts: HomeReceipts,
): ReadonlyArray<HomeItem> {
  const items: HomeItem[] = queue.map((entry, index) => ({ key: keys[index]!, entry }));
  const waiting = new Set(keys);
  const answered = Object.values(receipts)
    .filter((receipt) => !waiting.has(receipt.key))
    .sort((left, right) => left.position - right.position || left.key.localeCompare(right.key));
  for (const receipt of answered) {
    items.splice(Math.min(receipt.position, items.length), 0, { key: receipt.key, receipt });
  }
  return items;
}
