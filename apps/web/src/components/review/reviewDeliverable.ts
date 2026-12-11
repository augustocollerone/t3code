import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** The fence tag the `deliverable` skill tells agents to end finished work with. */
const DELIVERABLE_FENCE = "t3-deliverable";

const Text = Schema.String;

const DeliverableMedia = Schema.Struct({
  type: Schema.Literals(["image", "video", "file"]),
  path: Text,
  caption: Schema.optional(Text),
});

const DeliverableLive = Schema.Struct({
  url: Text,
  label: Schema.optional(Text),
});

const DeliverableOption = Schema.Struct({
  id: Text,
  label: Text,
  detail: Schema.optional(Text),
});

const DeliverableDecision = Schema.Struct({
  id: Text,
  question: Text,
  context: Schema.optional(Text),
  options: Schema.Array(DeliverableOption),
  recommended: Schema.optional(Text),
});

const Deliverable = Schema.Struct({
  title: Schema.optional(Text),
  summary: Schema.optional(Text),
  media: Schema.optional(Schema.Array(DeliverableMedia)),
  live: Schema.optional(Schema.Array(DeliverableLive)),
  decisions: Schema.optional(Schema.Array(DeliverableDecision)),
  next: Schema.optional(Text),
});

export type DeliverableMedia = typeof DeliverableMedia.Type;
export type DeliverableDecision = typeof DeliverableDecision.Type;

export interface ReviewDeliverable {
  readonly title: string | null;
  readonly summary: string | null;
  readonly media: ReadonlyArray<DeliverableMedia>;
  readonly live: ReadonlyArray<typeof DeliverableLive.Type>;
  readonly decisions: ReadonlyArray<DeliverableDecision>;
  readonly next: string | null;
  /** The message without the fenced block, shown as the full message. */
  readonly body: string;
  /** Whether the agent wrote a valid block, rather than the board deriving one. */
  readonly structured: boolean;
}

const decodeDeliverable = Schema.decodeUnknownOption(Schema.fromJsonString(Deliverable));

const FENCE = new RegExp(
  "(^|\\n)(`{3,}|~{3,})[ \\t]*" +
    DELIVERABLE_FENCE +
    "[^\\n]*\\n([\\s\\S]*?)\\n\\2[ \\t]*(?=\\n|$)",
);
const MARKDOWN_MEDIA = /!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
const VIDEO_EXTENSION = /\.(mp4|mov|webm|m4v)$/i;

function firstParagraph(text: string): string | null {
  for (const block of text.split(/\n\s*\n/)) {
    const line = block
      .split("\n")
      .filter((row) => !/^\s*(```|~~~|!\[|#|\|)/.test(row))
      .join(" ")
      .trim();
    if (line.length > 0) return line;
  }
  return null;
}

/** The agent's last message, or null when the user spoke after it. */
export function lastAssistantText(
  projection: Pick<OrchestrationV2ThreadProjection, "messages"> | null,
): string | null {
  if (projection === null) return null;
  for (let index = projection.messages.length - 1; index >= 0; index--) {
    const message = projection.messages[index]!;
    if (message.role === "user") return null;
    if (message.role === "assistant" && message.text.trim() !== "") return message.text;
  }
  return null;
}

/** Reads the agent's `t3-deliverable` block, or derives a deliverable from its last message. */
export function readDeliverable(message: string): ReviewDeliverable {
  const match = FENCE.exec(message);
  const body = match
    ? (message.slice(0, match.index) + message.slice(match.index + match[0].length)).trim()
    : message.trim();
  const parsed = match ? decodeDeliverable(match[3]!) : Option.none();
  if (Option.isSome(parsed)) {
    const value = parsed.value;
    return {
      title: value.title?.trim() || null,
      summary: value.summary?.trim() || firstParagraph(body),
      media: value.media ?? [],
      live: value.live ?? [],
      decisions: value.decisions?.filter((decision) => decision.options.length > 0) ?? [],
      next: value.next?.trim() || null,
      body,
      structured: true,
    };
  }
  const media: DeliverableMedia[] = [];
  for (const [, caption, path] of body.matchAll(MARKDOWN_MEDIA)) {
    media.push({
      type: VIDEO_EXTENSION.test(path!) ? "video" : "image",
      path: path!,
      ...(caption ? { caption } : {}),
    });
  }
  return {
    title: null,
    summary: firstParagraph(body),
    media,
    live: [],
    decisions: [],
    next: null,
    body,
    structured: false,
  };
}

/** Markdown for the media gallery, so the chat renderer resolves paths and plays videos. */
export function mediaMarkdown(media: DeliverableMedia): string {
  const path = /\s/.test(media.path) ? `<${media.path}>` : media.path;
  if (media.type === "file") return `[${media.caption ?? media.path}](${path})`;
  return `![${media.caption ?? ""}](${path})${media.caption ? `\n\n${media.caption}` : ""}`;
}

/** The reply the board sends for the options the user picked. */
export function decisionsReply(
  decisions: ReadonlyArray<DeliverableDecision>,
  picks: ReadonlyMap<string, string>,
  note: string,
): string {
  const lines: string[] = [];
  for (const decision of decisions) {
    const pick = decision.options.find((option) => option.id === picks.get(decision.id));
    if (pick) lines.push(`- ${decision.id} (${decision.question}): ${pick.id}, ${pick.label}`);
  }
  const trimmed = note.trim();
  if (lines.length === 0) return trimmed;
  return [`Decisions:`, ...lines, ...(trimmed ? ["", trimmed] : [])].join("\n");
}
