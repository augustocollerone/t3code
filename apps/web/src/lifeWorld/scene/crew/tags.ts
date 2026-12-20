import type { WorldAgent } from "../../model";

function shorten(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

export function tagText(agent: WorldAgent, full: boolean) {
  const { label, harness, company } = agent.model;
  return {
    title: full ? shorten(agent.title, 26) : "",
    model: shorten(label, full ? 20 : 14),
    harness: harness ? ` · ${shorten(harness, full ? 13 : 6)}` : "",
    count: agent.petCount ? `×${agent.petCount}` : "",
    approval: agent.pets.some((p) => p.needsApproval),
    visitor: !!agent.homeBuildingId,
    status: agent.status,
    group: agent.groupId,
    company,
  };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TagRequest extends Rect {
  priority: number;
}

export function overlaps(a: Rect, b: Rect, gap = 0) {
  return (
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  );
}

/** At each candidate row, slide to the nearest free interval on either side of the anchor. */
function nearest(tag: Rect, bounds: Rect, occupied: Rect[], gap: number) {
  const { w, h } = tag;
  const right = bounds.x + bounds.w - w;
  const bottom = bounds.y + bounds.h - h;
  const x = Math.max(bounds.x, Math.min(right, tag.x));
  const y = Math.max(bounds.y, Math.min(bottom, tag.y));
  let cost = Infinity;
  let best: Rect | undefined;
  const rows = [y];
  for (const r of occupied) rows.push(r.y - h - gap, r.y + r.h + gap);
  for (const top of rows) {
    const dy = (top - y) * (top > y ? 1.35 : 1);
    if (top < bounds.y || top > bottom || dy * dy >= cost) continue;
    for (const direction of [-1, 1]) {
      let left = x;
      while (left >= bounds.x && left <= right) {
        const score = (left - x) ** 2 + dy * dy;
        if (score >= cost) break;
        const rect = { x: left, y: top, w, h };
        const hit = occupied.find((r) => overlaps(rect, r, gap));
        if (!hit) {
          best = rect;
          cost = score;
          break;
        }
        left = direction < 0 ? hit.x - w - gap : hit.x + hit.w + gap;
      }
    }
  }
  return best;
}

export function layoutTags<T extends TagRequest>(
  requests: T[],
  bounds: Rect,
  obstacles: Rect[],
  gap: number,
  bodies: Rect[] = [],
) {
  const occupied = [...obstacles];
  const padded = [...obstacles, ...bodies];
  const placed: { tag: T; rect: Rect }[] = [];
  for (const tag of [...requests].sort(
    (a, b) => b.priority - a.priority || a.y - b.y || a.x - b.x,
  )) {
    const clear = nearest(tag, bounds, padded, gap);
    const rect =
      clear && Math.hypot(clear.x - tag.x, clear.y - tag.y) < tag.w * 1.1
        ? clear
        : nearest(tag, bounds, occupied, gap);
    if (!rect) continue;
    occupied.push(rect);
    padded.push(rect);
    placed.push({ tag, rect });
  }
  return placed;
}
