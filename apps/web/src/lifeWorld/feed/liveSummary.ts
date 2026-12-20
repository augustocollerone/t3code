import type { AgentBrief } from "../brief/types";
import { proseLines, summarizeText, summaryPrefix } from "./summarizeText";

interface MessageLike {
  readonly role: "user" | "assistant" | "system";
  readonly text: string;
  readonly workflowScript?: boolean | undefined;
  readonly streaming?: boolean | undefined;
}

/**
 * The newest finished assistant prose. Replies after the last user message come first; when that
 * turn has no text yet, the answer to the turn before it stands in.
 */
export function lastAssistantText(messages: ReadonlyArray<MessageLike>): string | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (
      message.role === "assistant" &&
      !message.streaming &&
      !message.workflowScript &&
      message.text.trim()
    ) {
      return message.text;
    }
  }
  return null;
}

const label = String.raw`(?:[^\s:]{1,24}(?: [^\s:]{1,24}){0,2}:\s*)?`;
/** "One-pager: /x/plan.pdf", a bare URL or a file name: the chip and the PDF tab cover these. */
const referenceOnly = new RegExp(
  String.raw`^${label}(?:(?:file:\/\/|~\/|\/|https?:\/\/)\S*|\S+\.pdf)$`,
  "iu",
);
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

function readableLines(text: string): string[] {
  const lines = proseLines(text).filter((line) => !referenceOnly.test(line));
  const first = lines[0];
  if (first && summaryPrefix.test(first)) {
    const rest = first.replace(summaryPrefix, "");
    if (rest) lines[0] = rest;
    else lines.shift();
  }
  return lines;
}

/** Up to `max` lines of whole sentences, each at most `maxLength` characters. */
export function gistLines(text: string, max = 2, maxLength = 110): ReadonlyArray<string> {
  const out: string[] = [];
  let line = "";
  const fit = (sentence: string) =>
    sentence.length > maxLength ? summarizeText(sentence, maxLength) : sentence;
  for (const { segment } of sentences.segment(readableLines(text).join(" "))) {
    const sentence = segment.trim();
    if (!sentence) continue;
    if (!line) line = fit(sentence);
    else if (line.length + 1 + sentence.length <= maxLength) line += ` ${sentence}`;
    else {
      out.push(line);
      if (out.length === max) return out;
      line = fit(sentence);
    }
  }
  if (line) out.push(line);
  return out;
}

const request =
  /\b(?:I need your (?:decision|approval|input|answer)|please (?:confirm|decide|review|choose|approve)|let me know|can you confirm|should I)\b|necesito tu (?:decisi[oó]n|aprobaci[oó]n|respuesta|confirmaci[oó]n)|conf[ií]rm(?:a|ame|alo)\b|av[ií]same|decime\b/iu;

/** True when the reply ends by asking the user for something. */
export function asksUser(text: string): boolean {
  const last = readableLines(text).at(-1) ?? "";
  return /[?？]\s*$/u.test(last) || last.includes("¿") || request.test(last);
}

const same = (left: string, right: string) =>
  left.trim().toLowerCase() === right.trim().toLowerCase();

/**
 * Up to two gist lines of the agent's latest reply, then its state: three lines at most. The goal
 * leads only when it adds to the title and the reply gives a single line.
 */
export function composeLiveSummary(
  agent: Pick<AgentBrief, "title" | "need" | "status" | "summary">,
  text: string | null,
  finishedLabel?: string,
): ReadonlyArray<string> {
  const gists = text ? gistLines(text).filter((line) => !same(line, agent.title)) : [];
  if (gists.length === 0) return agent.summary;
  const goal = agent.summary[0] ?? agent.title;
  const asked = !agent.need && agent.status !== "working" && text !== null && asksUser(text);
  const state = asked && finishedLabel ? finishedLabel : agent.summary.slice(1).at(-1);
  const lines =
    gists.length < 2 && !same(goal, agent.title) && !gists.some((line) => same(line, goal))
      ? [goal, ...gists]
      : [...gists];
  if (state && !lines.some((line) => same(line, state))) lines.push(state);
  return lines;
}
