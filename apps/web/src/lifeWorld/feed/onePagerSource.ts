import { resolveAssetUrl } from "@t3tools/client-runtime/state/assets";
import { parseMarkdownFileLink, safeDecodeURIComponent } from "@t3tools/shared/markdownLinks";
import { resolveMarkdownLinkPath } from "@t3tools/shared/fileLinks";
import type { OnePager } from "../brief/types";
import type { ThreadRef } from "../model";

export type OnePagerSource =
  | { kind: "workspace-file"; environmentId: string; threadId: string; path: string }
  | { kind: "attachment"; environmentId: string; attachmentId: string; sizeBytes: number }
  | { kind: "url"; url: string }
  | { kind: "demo"; url: string }
  | { kind: "unavailable"; reason: "outside-workspace" | "unsupported" };

const demoPdf = /^\/life-world\/demo\/[a-z\d-]+\.pdf$/i;
const assetPath = /^\/api\/assets\/[\w-]+\.[\w-]+\/([^/?#]+)(?:[?#].*)?$/;
const isPdf = /\.pdf$/i;

export function pdfTarget(href: string) {
  const assetFile = assetPath.exec(href)?.[1];
  if (assetFile) {
    const path = safeDecodeURIComponent(assetFile);
    return isPdf.test(path) ? ({ kind: "asset", url: href, path } as const) : null;
  }
  if (/^https?:\/\//i.test(href)) {
    const url = URL.parse(href);
    const path = url && safeDecodeURIComponent(url.pathname);
    if (url && !url.username && !url.password && path && isPdf.test(path)) {
      return { kind: "url", url: url.href, path } as const;
    }
    return null;
  }
  if (!/^file:\/\//i.test(href) && /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) {
    return null;
  }
  const path = parseMarkdownFileLink(href)?.path;
  if (!path || !isPdf.test(path) || /[\\\p{Cc}]/u.test(path) || /^[a-z]:|^\/\//i.test(path)) {
    return null;
  }
  if (/^file:/i.test(href) && !path.startsWith("/")) return null;
  return { kind: "file", path } as const;
}

export function resolveOnePager(
  onePager: OnePager,
  ref: ThreadRef,
  context?: {
    readonly workspaceRoot?: string | null | undefined;
    readonly httpBaseUrl?: string | null | undefined;
  },
): OnePagerSource {
  const { href, attachment } = onePager;
  if (ref.environmentId === "demo") {
    return demoPdf.test(href)
      ? { kind: "demo", url: href }
      : { kind: "unavailable", reason: "unsupported" };
  }
  if (attachment) {
    return {
      kind: "attachment",
      environmentId: ref.environmentId,
      attachmentId: attachment.id,
      sizeBytes: attachment.sizeBytes,
    };
  }
  const target = pdfTarget(href);
  if (!target) return { kind: "unavailable", reason: "unsupported" };
  if (target.kind === "url") return { kind: "url", url: target.url };
  if (target.kind === "asset") {
    const url = context?.httpBaseUrl && resolveAssetUrl(context.httpBaseUrl, target.url);
    return url ? { kind: "url", url } : { kind: "unavailable", reason: "unsupported" };
  }
  const { path } = target;
  if (path.startsWith("/") || path.startsWith("~/")) {
    return { kind: "workspace-file", ...ref, path };
  }
  const root = context?.workspaceRoot;
  return root
    ? { kind: "workspace-file", ...ref, path: resolveMarkdownLinkPath(path, root) }
    : { kind: "unavailable", reason: "outside-workspace" };
}
