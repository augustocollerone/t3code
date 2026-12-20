import type { AgentBrief } from "../brief/types";
import { summarizeText } from "./summarizeText";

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

const same = (left: string, right: string) =>
  left.trim().toLowerCase() === right.trim().toLowerCase();

/** Goal, then the gist of the agent's latest reply, then its state: at most three lines. */
export function composeLiveSummary(
  agent: Pick<AgentBrief, "title" | "need" | "summary">,
  text: string | null,
): ReadonlyArray<string> {
  const gist = text ? summarizeText(text, agent.need ? 110 : 220) : "";
  const goal = agent.summary[0] ?? agent.title;
  if (!gist || same(gist, goal)) return agent.summary;
  const state = agent.summary.length > 1 ? agent.summary.at(-1) : undefined;
  return state && !same(state, gist) ? [goal, gist, state] : [goal, gist];
}
