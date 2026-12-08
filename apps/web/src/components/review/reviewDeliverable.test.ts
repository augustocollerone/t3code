import { describe, expect, it } from "vite-plus/test";

import { decisionsReply, readDeliverable } from "./reviewDeliverable";

const block = (json: string) => "Done. Ready for QA.\n\n```t3-deliverable\n" + json + "\n```\n";

describe("readDeliverable", () => {
  it("reads the agent's block and strips it from the message", () => {
    const deliverable = readDeliverable(
      block(
        JSON.stringify({
          title: "Compact sidebar",
          media: [{ type: "image", path: "/tmp/after.png", caption: "After" }],
          decisions: [
            { id: "d1", question: "Filters on top?", options: [{ id: "A", label: "Top" }] },
            { id: "d2", question: "No options", options: [] },
          ],
        }),
      ),
    );
    expect(deliverable.structured).toBe(true);
    expect(deliverable.title).toBe("Compact sidebar");
    expect(deliverable.summary).toBe("Done. Ready for QA.");
    expect(deliverable.media).toHaveLength(1);
    expect(deliverable.decisions.map((decision) => decision.id)).toEqual(["d1"]);
    expect(deliverable.body).toBe("Done. Ready for QA.");
  });

  it("derives media from markdown when the block is missing or invalid", () => {
    const deliverable = readDeliverable(
      block("{ not json") + "\n![Before](/tmp/a.png)\n\n![](/tmp/flow.mp4)",
    );
    expect(deliverable.structured).toBe(false);
    expect(deliverable.media).toEqual([
      { type: "image", path: "/tmp/a.png", caption: "Before" },
      { type: "video", path: "/tmp/flow.mp4" },
    ]);
  });
});

describe("decisionsReply", () => {
  it("lists picked options and keeps the note", () => {
    const { decisions } = readDeliverable(
      block(
        JSON.stringify({
          decisions: [
            {
              id: "d1",
              question: "Where?",
              options: [
                { id: "A", label: "Top" },
                { id: "B", label: "Bottom" },
              ],
            },
          ],
        }),
      ),
    );
    expect(decisionsReply(decisions, new Map([["d1", "B"]]), " ship it ")).toBe(
      "Decisions:\n- d1 (Where?): B, Bottom\n\nship it",
    );
    expect(decisionsReply(decisions, new Map(), " just a note ")).toBe("just a note");
  });
});
