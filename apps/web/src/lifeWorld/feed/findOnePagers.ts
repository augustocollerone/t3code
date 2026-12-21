import type { ChatAttachment, OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { fileBasename } from "@t3tools/shared/path";
import { extractMarkdownLinkHrefs } from "@t3tools/shared/markdownLinks";
import type { OnePager } from "../brief/types";
import { pdfTarget } from "./onePagerSource";

const references =
  /\[[^\]\n]*\]\(\s*<?((?:(?!\]\()[^\n]){1,1024}?\.pdf(?:[?#][^\s<>)]*)?)>?\s*\)|`([^`\n]+)`|"([^"\n]+)"|(?<![\p{L}\p{N}])'([^'\n]+)'(?![\p{L}\p{N}])|(?<![^\s([<{=,;])((?:https?:\/\/|file:\/\/|~\/|\/(?!\/))[^\s<>`"']+)/giu;

export function findOnePagers(text: string, at: string): ReadonlyArray<OnePager> {
  const seen = new Set<string>();
  const found: OnePager[] = [];
  const add = (href: string) => {
    const target = pdfTarget(href);
    if (!target) return;
    const key = target.kind === "file" ? target.path : target.url;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ href, name: fileBasename(target.path), at });
  };

  for (const [, link, code, doubleQuoted, singleQuoted, bare] of text.matchAll(references)) {
    const explicit = link ?? code ?? doubleQuoted ?? singleQuoted;
    const href = explicit?.trim() ?? bare?.replace(/[.,:;!?\])}…。，；！？]+$/u, "");
    if (href) add(href);
  }
  for (const href of extractMarkdownLinkHrefs(text)) add(href);
  return found;
}

export const emptyOnePagers: ReadonlyArray<OnePager> = [];
const recentItems = 64;

type Projection = Pick<OrchestrationV2ThreadProjection, "messages" | "visibleTurnItems">;
interface PdfCandidate {
  readonly updatedAt: DateTime.Utc;
  readonly text: string;
  readonly paths?: readonly string[];
  readonly attachments?: readonly ChatAttachment[] | undefined;
  readonly workflowScript?: boolean | undefined;
}

export function collectThreadOnePagers(
  projection: Projection,
  limit: number,
): ReadonlyArray<OnePager> {
  if (limit < 1) return emptyOnePagers;

  const messages = projection.messages.slice(-recentItems);
  const messageIds = new Set(messages.map((message) => message.id));
  const candidates: PdfCandidate[] = [
    ...messages,
    ...projection.visibleTurnItems.slice(-recentItems).flatMap<PdfCandidate>(({ item }) => {
      if (item.type === "assistant_message" || item.type === "user_message") {
        // The corresponding message carries the body. The item can still carry attachments.
        return messageIds.has(item.messageId) ? [{ ...item, text: "" }] : [item];
      }
      if (
        item.type === "file_change" &&
        item.status === "completed" &&
        item.operation !== "delete"
      ) {
        const paths = item.changes
          ? item.changes
              .filter((change) => change.operation !== "delete")
              .map((change) => change.path)
          : [item.fileName];
        return [{ updatedAt: item.updatedAt, text: "", paths }];
      }
      return [];
    }),
  ].sort(
    (left, right) =>
      DateTime.toEpochMillis(right.updatedAt) - DateTime.toEpochMillis(left.updatedAt),
  );

  const seen = new Set<string>();
  const found: OnePager[] = [];
  const add = (onePager: OnePager, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    found.push(onePager);
  };

  for (const candidate of candidates) {
    if (candidate.workflowScript) continue;
    const at = DateTime.formatIso(candidate.updatedAt);
    for (const file of candidate.attachments ?? []) {
      if (
        file.type !== "file" ||
        !(/\.pdf$/i.test(file.name) || file.mimeType === "application/pdf")
      )
        continue;
      const href = `attachment:${file.id}`;
      add(
        { href, name: file.name, at, attachment: { id: file.id, sizeBytes: file.sizeBytes } },
        href,
      );
    }
    for (const href of candidate.paths ?? []) {
      const target = pdfTarget(href);
      if (target?.kind === "file") add({ href, at, name: fileBasename(target.path) }, target.path);
    }
    for (const pdf of findOnePagers(candidate.text, at)) {
      const target = pdfTarget(pdf.href);
      add(pdf, target?.kind === "file" ? target.path : (target?.url ?? pdf.href));
    }
    if (found.length >= limit) return found.slice(0, limit);
  }
  return found.length ? found : emptyOnePagers;
}
