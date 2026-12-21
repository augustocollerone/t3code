import { expect, it } from "vite-plus/test";
import { buildDemoBrief } from "./demoBrief";

it("builds a deterministic queue with five uneven initiatives, every state and both demo PDFs", () => {
  const brief = buildDemoBrief(20);
  expect(brief).toEqual(buildDemoBrief(20));
  expect(brief.queue).toHaveLength(20);
  expect(new Set(brief.queue.map((agent) => agent.key)).size).toBe(20);
  expect(new Set(brief.queue.map((agent) => agent.need))).toEqual(
    new Set(["approval", "question", "blocked", "review", null]),
  );
  expect(brief.queue.every((agent) => agent.ref.environmentId === "demo")).toBe(true);
  expect(brief.queue.flatMap((agent) => agent.onePagers)).toHaveLength(2);
  expect(brief.initiatives.map((initiative) => initiative.agentKeys.length).sort()).toEqual([
    2, 3, 3, 6, 6,
  ]);
  expect(brief.counts.waiting + brief.counts.working + brief.counts.idle).toBe(20);
  expect(buildDemoBrief(0).queue).toEqual([]);
});
