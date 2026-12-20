import { describe, expect, it } from "vite-plus/test";
import { composeLiveSummary, lastAssistantText } from "./liveSummary";

describe("lastAssistantText", () => {
  it("takes the newest finished assistant text", () => {
    expect(
      lastAssistantText([
        { role: "user", text: "Ship it" },
        { role: "assistant", text: "Shipped." },
        { role: "assistant", text: "   " },
        { role: "assistant", text: "Half a sen", streaming: true },
      ]),
    ).toBe("Shipped.");
  });

  it("falls back past the last user message when the new turn has no text yet", () => {
    expect(
      lastAssistantText([
        { role: "assistant", text: "Earlier answer." },
        { role: "user", text: "And now?" },
      ]),
    ).toBe("Earlier answer.");
    expect(lastAssistantText([{ role: "user", text: "Hello" }])).toBeNull();
  });
});

describe("composeLiveSummary", () => {
  const agent = {
    title: "Fix relay",
    need: null,
    summary: ["Fix relay", "Branch: fix/relay", "Working"],
  } as const;

  it("puts the reply gist between the goal and the state", () => {
    expect(composeLiveSummary(agent, "The patch keeps subscriptions alive.")).toEqual([
      "Fix relay",
      "The patch keeps subscriptions alive.",
      "Working",
    ]);
  });

  it("keeps the brief summary without a reply or when the gist repeats the goal", () => {
    expect(composeLiveSummary(agent, null)).toBe(agent.summary);
    expect(composeLiveSummary(agent, "fix relay")).toBe(agent.summary);
  });

  it("allows a longer gist when no need line competes with it", () => {
    const long = "A".repeat(60) + ". " + "B".repeat(60) + ". " + "C".repeat(60) + ".";
    const free = composeLiveSummary(agent, long)[1]!;
    const waiting = composeLiveSummary({ ...agent, need: "review" }, long)[1]!;
    expect(free.length).toBeGreaterThan(110);
    expect(waiting.length).toBeLessThanOrEqual(111);
  });
});
