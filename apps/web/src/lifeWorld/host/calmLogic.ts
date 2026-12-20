import type { AgentBrief, BriefCounts, OnePager, WorldBrief } from "../brief/types";
import { rankBrief } from "../feed/rankBrief";

export type QueueSection = "needs" | "working" | "idle";

export function queueSection(agent: Pick<AgentBrief, "need" | "status">): QueueSection {
  if (agent.need) return "needs";
  return agent.status === "working" ? "working" : "idle";
}

/** Snoozed agents leave the line; skipped ones go to its end, in the order they were skipped. */
export function visibleQueue<A extends { readonly key: string }>(
  queue: ReadonlyArray<A>,
  skipped: ReadonlyArray<string>,
  snoozed: ReadonlySet<string>,
): ReadonlyArray<A> {
  const shown = queue.filter((agent) => !snoozed.has(agent.key));
  const skipRank = new Map(skipped.map((key, index) => [key, index]));
  const front = shown.filter((agent) => !skipRank.has(agent.key));
  const back = shown
    .filter((agent) => skipRank.has(agent.key))
    .toSorted((a, b) => (skipRank.get(a.key) ?? 0) - (skipRank.get(b.key) ?? 0));
  return [...front, ...back];
}

export type QueueCursor<A> =
  | { readonly kind: "empty" }
  | { readonly kind: "agent"; readonly agent: A; readonly index: number }
  /** The agent the user looked at left the queue. `index` is where it stood. */
  | { readonly kind: "gone"; readonly key: string; readonly index: number };

/**
 * Finds the agent the user looks at. A key that no longer exists stays "gone" until the user
 * moves on, so the page never jumps by itself.
 */
export function queueCursor<A extends { readonly key: string }>(
  visible: ReadonlyArray<A>,
  key: string | undefined,
  lastIndex: number,
): QueueCursor<A> {
  if (key !== undefined) {
    const index = visible.findIndex((agent) => agent.key === key);
    const agent = visible[index];
    if (agent) return { kind: "agent", agent, index };
    return { kind: "gone", key, index: Math.max(0, lastIndex) };
  }
  const first = visible[0];
  return first ? { kind: "agent", agent: first, index: 0 } : { kind: "empty" };
}

/** The key one step away, or null at either end. The queue does not wrap. */
export function stepKey<A extends { readonly key: string }>(
  visible: ReadonlyArray<A>,
  cursor: QueueCursor<A>,
  step: 1 | -1,
): string | null {
  if (cursor.kind === "empty") return null;
  if (cursor.kind === "gone") {
    const target = step === 1 ? cursor.index : cursor.index - 1;
    return visible[Math.min(Math.max(target, 0), visible.length - 1)]?.key ?? null;
  }
  return visible[cursor.index + step]?.key ?? null;
}

/** The agent to show after the current one is skipped or snoozed. */
export function afterRemoval<A extends { readonly key: string }>(
  nextVisible: ReadonlyArray<A>,
  index: number,
): string | null {
  return nextVisible[Math.min(index, nextVisible.length - 1)]?.key ?? null;
}

export function pushSkipped(skipped: ReadonlyArray<string>, key: string): ReadonlyArray<string> {
  return [...skipped.filter((other) => other !== key), key];
}

export interface PageWindow {
  readonly page: number;
  readonly pageCount: number;
  readonly start: number;
  /** Exclusive. */
  readonly end: number;
}

export function pageWindow(total: number, pageSize: number, page: number): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const clamped = Math.min(Math.max(0, page), pageCount - 1);
  const start = clamped * pageSize;
  return { page: clamped, pageCount, start, end: Math.min(total, start + pageSize) };
}

export type CountPart = { readonly kind: keyof BriefCounts; readonly count: number };

/** Plain-words status line parts: "needs you" first, zero parts left out. */
export function countParts(counts: BriefCounts): ReadonlyArray<CountPart> {
  const order: ReadonlyArray<keyof BriefCounts> = ["waiting", "working", "idle"];
  return order.map((kind) => ({ kind, count: counts[kind] })).filter((part) => part.count > 0);
}

/** Newest first, one entry per href. */
export function mergeOnePagers(
  ...lists: ReadonlyArray<ReadonlyArray<OnePager>>
): ReadonlyArray<OnePager> {
  const byHref = new Map<string, OnePager>();
  for (const onePager of lists.flat()) {
    const known = byHref.get(onePager.href);
    if (!known || Date.parse(onePager.at) > Date.parse(known.at))
      byHref.set(onePager.href, onePager);
  }
  return [...byHref.values()].toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export type PaneTab = "chat" | "pdf";

/** The agent's own message to the user comes first: a one-pager beside a need opens the PDF. */
export function defaultTab(agent: Pick<AgentBrief, "need">, onePagerCount: number): PaneTab {
  return agent.need && onePagerCount > 0 ? "pdf" : "chat";
}

/** Summary lines without the one that only repeats the title shown above them. */
export function summaryLines(summary: ReadonlyArray<string>, title: string): ReadonlyArray<string> {
  const key = title.trim().toLowerCase();
  return summary.filter((line) => line.trim().toLowerCase() !== key);
}

interface KeyLike {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly defaultPrevented: boolean;
  readonly isComposing: boolean;
  readonly target: EventTarget | null;
}

interface ElementLike {
  readonly closest?: (selector: string) => unknown;
  readonly isContentEditable?: boolean;
}

const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
/** Native T3 surfaces own their keys; the page only listens outside them. */
const NATIVE = "[data-lw-native], [role='dialog'], [role='menu'], [role='listbox']";
const OWN_ARROWS = "[role='tablist'], [role='radiogroup']";
const ACTIVATES = "button, a[href], [role='button'], [role='tab'], [role='radio']";

export type ShortcutKey =
  | "next"
  | "prev"
  | "skip"
  | "snooze"
  | "done"
  | "chat"
  | "pdf"
  | "queue"
  | "initiatives"
  | "toggle"
  | "open"
  | "back";

/** Maps a page key press to an action, or null when the key belongs to something else. */
export function pageShortcut(event: KeyLike): ShortcutKey | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  const target = event.target as ElementLike | null;
  if (target?.isContentEditable) return null;
  if (typeof target?.closest === "function" && (target.closest(TYPING) || target.closest(NATIVE)))
    return null;
  const arrowsOwned = typeof target?.closest === "function" && !!target.closest(OWN_ARROWS);
  if (event.shiftKey && event.key.length === 1) return null;
  switch (event.key) {
    case "ArrowRight":
      return arrowsOwned ? null : "next";
    case "ArrowLeft":
      return arrowsOwned ? null : "prev";
    case "j":
    case "J":
      return "next";
    case "k":
    case "K":
      return "prev";
    case "s":
    case "S":
      return "skip";
    case "z":
    case "Z":
      return "snooze";
    case "d":
    case "D":
      return "done";
    case "c":
    case "C":
      return "chat";
    case "p":
    case "P":
      return "pdf";
    case "1":
      return "queue";
    case "2":
      return "initiatives";
    case "v":
    case "V":
      return "toggle";
    case "Enter":
      return typeof target?.closest === "function" && target.closest(ACTIVATES) ? null : "open";
    case "Escape":
      return "back";
    default:
      return null;
  }
}

/** A "ready for review" need seen this session, kept until the user decides. */
export interface HeldReview {
  readonly since: string;
  /** The brief's state line while the need was live, e.g. "Finished and waiting for your review". */
  readonly state: string | null;
}

export type HeldReviews = Readonly<Record<string, HeldReview>>;

/**
 * Records every review need in an incoming brief and drops holds the agent itself released by
 * working again or by waiting for something else. T3 marks a thread seen once its chat shows,
 * so the review need may exist for a single brief; holds must come from the brief as received.
 */
export function trackHeldReviews(held: HeldReviews, brief: WorldBrief): HeldReviews {
  let next: Record<string, HeldReview> | null = null;
  const edit = () => (next ??= { ...held });
  for (const agent of brief.queue) {
    const hold = held[agent.key];
    if (agent.need === "review") {
      if (!hold) edit()[agent.key] = { since: agent.since, state: agent.summary.at(-1) ?? null };
    } else if (hold && (agent.need !== null || agent.status === "working")) {
      delete edit()[agent.key];
    }
  }
  return next ?? held;
}

export function releaseHold(held: HeldReviews, key: string): HeldReviews {
  if (!held[key]) return held;
  const { [key]: _released, ...rest } = held;
  return rest;
}

/** Shows held agents as still waiting for review, everywhere the brief is read. */
export function applyHeldReviews(brief: WorldBrief, held: HeldReviews): WorldBrief {
  let changed = false;
  const queue = brief.queue.map((agent) => {
    const hold = held[agent.key];
    if (!hold || agent.need !== null || agent.status === "working") return agent;
    changed = true;
    const summary =
      hold.state && agent.summary.length > 1
        ? [...agent.summary.slice(0, -1), hold.state]
        : agent.summary;
    return {
      ...agent,
      need: "review" as const,
      status: "needs_review" as const,
      since: hold.since,
      summary,
    };
  });
  if (!changed) return brief;
  const initiatives = new Map(brief.initiatives.map((item) => [item.id, item]));
  const ranked = rankBrief(
    queue.map((agent) => ({
      agent,
      initiative: initiatives.get(agent.initiativeId) ?? {
        name: agent.initiativeId,
        source: "project",
      },
      updatedAt: agent.since,
    })),
  );
  return {
    ...ranked,
    initiatives: ranked.initiatives.map((item) => {
      const original = initiatives.get(item.id);
      return original ? { ...item, name: original.name, updatedAt: original.updatedAt } : item;
    }),
  };
}
