import { describe, expect, it } from "vite-plus/test";
import { asksUser, composeLiveSummary, gistLines, lastAssistantText } from "./liveSummary";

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

describe("gistLines", () => {
  const reply = [
    "TLDR: I compared three pilot pricing options and recommend option B, a fixed monthly fee.",
    "I need your decision before I change the billing plan.",
    "One-pager: /Users/me/work/one-pager-pricing-decision.pdf",
  ].join("\n");

  it("keeps two sentences on two lines and never a bare file reference", () => {
    expect(gistLines(reply)).toEqual([
      "I compared three pilot pricing options and recommend option B, a fixed monthly fee.",
      "I need your decision before I change the billing plan.",
    ]);
    expect(gistLines("One-pager: [plan.pdf](/tmp/plan.pdf)\nhttps://example.com/x")).toEqual([]);
  });

  it("packs short sentences together and caps each line", () => {
    expect(gistLines("Done. Tests pass. Ready.")).toEqual(["Done. Tests pass. Ready."]);
    for (const line of gistLines("word ".repeat(80))) expect(line.length).toBeLessThanOrEqual(111);
  });

  it("notices a closing request in English and Spanish", () => {
    expect(asksUser(reply)).toBe(true);
    expect(asksUser("Listo. ¿Lo publico hoy")).toBe(true);
    expect(asksUser("Which option should I take?")).toBe(true);
    expect(asksUser("Necesito tu decisión para seguir.")).toBe(true);
    expect(asksUser("The migration passed.")).toBe(false);
  });
});

describe("composeLiveSummary", () => {
  const agent = {
    title: "Choose pilot pricing",
    need: null,
    status: "idle",
    summary: ["Choose pilot pricing", "Branch: main", "Idle since 5:46 PM"],
  } as const;

  it("shows two gist lines and a finished state when the reply asks for something", () => {
    expect(
      composeLiveSummary(
        agent,
        "TLDR: I recommend option B.\nI need your decision before I change the plan.\nOne-pager: /x/a.pdf",
        "Finished, check its last message",
      ),
    ).toEqual([
      "I recommend option B. I need your decision before I change the plan.",
      "Finished, check its last message",
    ]);
  });

  it("keeps the brief state when the reply asks nothing or the agent has a need", () => {
    expect(composeLiveSummary(agent, "The patch is merged.", "Finished")).toEqual([
      "The patch is merged.",
      "Idle since 5:46 PM",
    ]);
    const waiting = {
      ...agent,
      need: "review",
      summary: ["Choose pilot pricing", "Waiting"],
    } as const;
    expect(composeLiveSummary(waiting, "Should I ship it?", "Finished").at(-1)).toBe("Waiting");
  });

  it("leads with a goal that differs from the title when the reply gives one line", () => {
    const goal = { ...agent, summary: ["Lock pilot pricing before Friday", "Idle"] };
    expect(composeLiveSummary(goal, "Option B is cheapest.")).toEqual([
      "Lock pilot pricing before Friday",
      "Option B is cheapest.",
      "Idle",
    ]);
  });

  it("keeps the brief summary without a usable reply", () => {
    expect(composeLiveSummary(agent, null)).toBe(agent.summary);
    expect(composeLiveSummary(agent, "One-pager: /x/a.pdf")).toBe(agent.summary);
  });
});
