import { decodeMarkdownString, visitMarkdownLines } from "@t3tools/shared/markdownLinks";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
export const summaryPrefix = /^(?:tl\s*;?\s*dr|summary|resumen)(?:\s*[:：.\-–—]\s*|$)/iu;

function plainLine(line: string): string {
  return decodeMarkdownString(
    line
      .replace(/^\s*(?:>\s*)+/, "")
      .replace(/^\s*(?:#{1,6}\s+|(?:[-+*]|\d+[.)])\s+)(?:\[[ xX]\]\s+)?/, "")
      .replace(/!?(?:\[([^\]]*)\])\((?:[^()\n]|\([^()\n]*\))*\)|\[([^\]]+)\]\[[^\]]*\]/g, "$1$2")
      .replace(/<((?:https?:\/\/|file:\/\/)[^>]+)>/gi, "$1")
      .replace(/<\/?[a-z][^>]*>/gi, "")
      .replace(/\x60+/g, "")
      .replace(/(\*{1,3}|__?|~~)(?=\S)(.+?)(?<=\S)\1/g, "$2")
      .replace(/\s+#+\s*$/, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Readable prose lines of Markdown: no code, tables, rules or link definitions. */
export function proseLines(text: string): string[] {
  const lines: string[] = [];
  visitMarkdownLines(text.replaceAll("\r\n", "\n"), (line, _start, code) => {
    if (code || /^\s*(?:[-_=*]{3,}|\[[^\]]+\]:|\|)/.test(line) || /\S\s*\|\s*\S/.test(line)) {
      return;
    }
    const clean = plainLine(line);
    if (/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(clean)) lines.push(clean);
  });
  return lines;
}

export function summarizeText(text: string, maxLength = 110): string {
  const lines = proseLines(text);
  const first = lines[0];
  const preferred = first && summaryPrefix.test(first) ? first.replace(summaryPrefix, "") : null;
  const prose = preferred ? preferred : (preferred === "" ? lines.slice(1) : lines).join(" ");
  if (prose.length <= maxLength) return prose;

  let excerpt = "";
  for (const { segment } of sentences.segment(prose)) {
    if (excerpt.length + segment.trimEnd().length > maxLength) break;
    excerpt += segment;
    if (excerpt.trimEnd().length >= maxLength) break;
  }
  if (excerpt) return excerpt.trimEnd();

  let end = 0;
  for (const { index, segment } of graphemes.segment(prose)) {
    if (index + segment.length >= maxLength) break;
    end = index + segment.length;
  }
  const prefix = prose.slice(0, end);
  const lastSpace = prefix.lastIndexOf(" ");
  return (lastSpace >= maxLength / 2 ? prefix.slice(0, lastSpace) : prefix).trimEnd() + "…";
}
