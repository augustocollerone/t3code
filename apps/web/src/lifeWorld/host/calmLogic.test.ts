import { describe, expect, it } from "vite-plus/test";
import type { AgentBrief, WorldBrief } from "../brief/types";
import {
  afterRemoval,
  applyHeldReviews,
  releaseHold,
  trackHeldReviews,
  countParts,
  defaultTab,
  mergeOnePagers,
  pageShortcut,
  pageWindow,
  pushSkipped,
  queueCursor,
  stepKey,
  summaryLines,
  visibleQueue,
} from "./calmLogic";

const queue = ["a", "b", "c", "d"].map((key) => ({ key }));
const keys = (list: ReadonlyArray<{ key: string }>) => list.map(({ key }) => key);

describe("queue navigation", () => {
  it("moves skipped agents to the end in skip order and hides snoozed ones", () => {
    expect(keys(visibleQueue(queue, ["b", "a"], new Set(["c"])))).toEqual(["d", "b", "a"]);
    expect(pushSkipped(["a", "b"], "a")).toEqual(["b", "a"]);
  });

  it("starts at the head and does not wrap at either end", () => {
    const first = queueCursor(queue, undefined, 0);
    expect(first).toMatchObject({ kind: "agent", index: 0 });
    expect(stepKey(queue, first, -1)).toBeNull();
    expect(stepKey(queue, first, 1)).toBe("b");
    expect(stepKey(queue, queueCursor(queue, "d", 0), 1)).toBeNull();
  });

  it("keeps a departed agent on screen and resumes from where it stood", () => {
    const shown = queue.filter(({ key }) => key !== "b");
    const gone = queueCursor(shown, "b", 1);
    expect(gone).toEqual({ kind: "gone", key: "b", index: 1 });
    expect(stepKey(shown, gone, 1)).toBe("c");
    expect(stepKey(shown, gone, -1)).toBe("a");
  });

  it("shows the agent that took the removed one's place, or the new last one", () => {
    expect(afterRemoval(visibleQueue(queue, ["b"], new Set()), 1)).toBe("c");
    expect(afterRemoval(visibleQueue(queue, [], new Set(["d"])), 3)).toBe("c");
    expect(afterRemoval([], 0)).toBeNull();
    expect(queueCursor([], undefined, 0)).toEqual({ kind: "empty" });
  });
});

describe("pageWindow", () => {
  it("clamps the page and reports the visible range", () => {
    expect(pageWindow(7, 3, 0)).toEqual({ page: 0, pageCount: 3, start: 0, end: 3 });
    expect(pageWindow(7, 3, 2)).toEqual({ page: 2, pageCount: 3, start: 6, end: 7 });
    expect(pageWindow(7, 3, 9).page).toBe(2);
    expect(pageWindow(0, 3, 1)).toEqual({ page: 0, pageCount: 1, start: 0, end: 0 });
  });
});

describe("status line parts", () => {
  it("puts the waiting count first and leaves out zeros", () => {
    expect(countParts({ waiting: 1, working: 2, idle: 0 })).toEqual([
      { kind: "waiting", count: 1 },
      { kind: "working", count: 2 },
    ]);
    expect(countParts({ waiting: 0, working: 0, idle: 0 })).toEqual([]);
  });
});

describe("one-pagers", () => {
  it("dedupes by href, keeps the newest copy and sorts newest first", () => {
    const merged = mergeOnePagers(
      [{ href: "/a.pdf", name: "a.pdf", at: "2026-12-20T09:00:00Z" }],
      [
        { href: "/a.pdf", name: "a.pdf", at: "2026-12-20T10:00:00Z" },
        { href: "/b.pdf", name: "b.pdf", at: "2026-12-19T10:00:00Z" },
      ],
    );
    expect(merged.map(({ href, at }) => [href, at])).toEqual([
      ["/a.pdf", "2026-12-20T10:00:00Z"],
      ["/b.pdf", "2026-12-19T10:00:00Z"],
    ]);
  });

  it("opens the PDF first only when the agent waits on the user", () => {
    expect(defaultTab({ need: "approval" }, 1)).toBe("pdf");
    expect(defaultTab({ need: null }, 1)).toBe("chat");
    expect(defaultTab({ need: "review" }, 0)).toBe("chat");
  });

  it("drops the summary line that repeats the title", () => {
    expect(summaryLines(["Fix relay", "Patch is ready."], " fix relay")).toEqual([
      "Patch is ready.",
    ]);
  });
});

describe("pageShortcut", () => {
  const element = (matches: string[], editable = false) => ({
    isContentEditable: editable,
    closest: (selector: string) => matches.some((match) => selector.includes(match)) || null,
  });
  const press = (key: string, target: unknown = null, extra: Partial<KeyboardEvent> = {}) =>
    pageShortcut({
      key,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      defaultPrevented: false,
      isComposing: false,
      target: target as EventTarget | null,
      ...extra,
    });

  it("maps page keys outside native surfaces", () => {
    expect(press("j")).toBe("next");
    expect(press("ArrowLeft")).toBe("prev");
    expect(press("Z")).toBe("snooze");
    expect(press("d")).toBe("done");
    expect(press("2")).toBe("initiatives");
    expect(press("Enter")).toBe("open");
  });

  it("leaves keys to fields, the chat surface, modifiers and controls", () => {
    expect(press("j", element(["input"]))).toBeNull();
    expect(press("j", element([], true))).toBeNull();
    expect(press("j", element(["data-lw-native"]))).toBeNull();
    expect(press("j", null, { metaKey: true })).toBeNull();
    expect(press("S", null, { shiftKey: true })).toBeNull();
    expect(press("j", null, { defaultPrevented: true })).toBeNull();
    expect(press("ArrowRight", element(["role='tablist'"]))).toBeNull();
    expect(press("Enter", element(["button"]))).toBeNull();
  });
});

describe("held reviews", () => {
  const agent = (key: string, over: Partial<AgentBrief>): AgentBrief => ({
    key,
    ref: { environmentId: "e", threadId: key },
    title: key,
    status: "idle",
    need: null,
    summary: [key, "Idle since 9:00"],
    model: { slug: null, label: "M", company: "unknown", harness: null },
    subAgentCount: 0,
    initiativeId: "i",
    branch: null,
    since: "2026-12-20T09:00:00Z",
    onePagers: [],
    ...over,
  });
  const brief = (queue: AgentBrief[]): WorldBrief => ({
    queue,
    initiatives: [
      {
        id: "i",
        name: "Billing",
        source: "project",
        agentKeys: queue.map(({ key }) => key),
        counts: { waiting: 0, working: 0, idle: 0 },
        hasOnePager: false,
        updatedAt: "2026-12-20T09:00:00Z",
      },
    ],
    counts: { waiting: 0, working: 0, idle: 0 },
  });
  const review = agent("r", {
    need: "review",
    status: "needs_review",
    since: "2026-12-20T08:00:00Z",
    summary: ["r", "Finished and waiting for your review"],
  });
  const seen = agent("r", { since: "2026-12-20T09:05:00Z" });
  const working = agent("w", { status: "working" });

  it("keeps a review need after T3 marks the thread seen", () => {
    const held = trackHeldReviews({}, brief([review, working]));
    const shown = applyHeldReviews(
      brief([working, seen]),
      trackHeldReviews(held, brief([working, seen])),
    );
    expect(shown.queue.map(({ key, need }) => [key, need])).toEqual([
      ["r", "review"],
      ["w", null],
    ]);
    expect(shown.queue[0]?.summary.at(-1)).toBe("Finished and waiting for your review");
    expect(shown.counts).toEqual({ waiting: 1, working: 1, idle: 0 });
    expect(shown.initiatives[0]?.counts.waiting).toBe(1);
  });

  it("releases on Done, on work or on a different need, and leaves other briefs alone", () => {
    const held = trackHeldReviews({}, brief([review]));
    expect(applyHeldReviews(brief([seen]), releaseHold(held, "r")).queue[0]?.need).toBeNull();
    expect(trackHeldReviews(held, brief([agent("r", { status: "working" })]))).toEqual({});
    expect(trackHeldReviews(held, brief([agent("r", { need: "question" })]))).toEqual({});
    expect(trackHeldReviews(held, brief([seen]))).toBe(held);
    const plain = brief([working]);
    expect(applyHeldReviews(plain, held)).toBe(plain);
  });
});
