import { Box2, CanvasTexture, LinearFilter, Texture, Vector2 } from "three";
import type { WebGLRenderer } from "three";
import { groupColor } from "../interior/groupColor";
import { COMPANY_STYLE, STATUS_COLOR, STATUS_TAG, STATUSES } from "../status";
import type { AgentStatus } from "../../model";
import type { tagText } from "./tags";

type Context = CanvasRenderingContext2D;
type Text = ReturnType<typeof tagText>;
export type Tile = { x: number; y: number; w: number; h: number };
const font = (size: number) => `700 ${size}px "Inter Variable", system-ui, sans-serif`;
const mono = (size: number) => `bold ${size}px Menlo, monospace`;

function fillPath(ctx: Context, path: Path2D) {
  ctx.fill(path);
}

function dot(ctx: Context, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function panel(ctx: Context, w: number, h: number, border: string, stroke: number) {
  ctx.fillStyle = "#080f1e";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = stroke;
  ctx.strokeRect(stroke / 2, stroke / 2, w - stroke, h - stroke);
}

export function paintTag(ctx: Context, text: Text, full: boolean, focus: boolean, accent: string) {
  const { model, harness, count, company, title, group, status, visitor, approval } = text;
  const h = full ? 68 : 58;
  const vendor = COMPANY_STYLE[company];
  const titleStart = focus ? 62 : 34;
  const modelStart = 13;
  const titleFont = font(full ? 22 : 20);
  const modelFont = font(20);
  ctx.font = modelFont;
  const modelWidth = Math.min(ctx.measureText(model).width, full ? 178 : 148);
  ctx.font = font(18);
  const harnessWidth = Math.min(ctx.measureText(harness).width, 123);
  ctx.font = mono(20);
  const countWidth = count ? ctx.measureText(count).width + 9 : 0;
  const extras = (approval ? 15 : 0) + (visitor ? 22 : 0);
  const fixed = modelStart + countWidth + extras + 42;
  const labelWidth = modelWidth + harnessWidth + fixed;
  ctx.font = titleFont;
  const w = Math.ceil(
    Math.min(
      full ? 360 : 250,
      Math.max(labelWidth, titleStart + ctx.measureText(title).width + 12),
    ),
  );
  panel(ctx, w, h, full ? accent : "#778ba8", full ? 3 : 1);
  if (full) {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 34);
  }
  if (group) {
    ctx.fillStyle = groupColor(group);
    ctx.fillRect(0, 0, 5, h);
  }
  if (full) dot(ctx, 19, 17, 9, "#071225");
  dot(ctx, 19, full ? 17 : 16, 7, STATUS_COLOR[status]);
  if (focus) {
    ctx.fillStyle = "#081526";
    fillPath(ctx, new Path2D("M32 10H52V24H42L36 29V24H32Z"));
    ctx.fillStyle = accent;
    ctx.fillRect(36, 15, 12, 3);
  }
  ctx.fillStyle = full ? "#050a16" : "#ffffff";
  ctx.fillText(title, titleStart, full ? 25 : 23, w - titleStart - 10);
  const baseline = h - 11;
  const available = w - fixed;
  const harnessSize = Math.min(harnessWidth, Math.max(0, available - Math.min(modelWidth, 118)));
  const modelSize = Math.min(modelWidth, available - harnessSize);
  ctx.fillStyle = "#e0ecff";
  ctx.font = modelFont;
  ctx.fillText(model, modelStart, baseline, modelSize);
  const badgeX = modelStart + modelSize + 7;
  ctx.fillStyle = vendor.color;
  ctx.fillRect(badgeX, baseline - 18, 23, 23);
  ctx.fillStyle = vendor.ink;
  ctx.font = "900 18px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(vendor.mark, badgeX + 11.5, baseline, 23);
  ctx.textAlign = "left";
  let x = badgeX + 25;
  if (harnessSize) {
    ctx.font = font(18);
    ctx.fillStyle = "#c0cee8";
    ctx.fillText(harness, x, baseline, harnessSize);
    x += harnessSize;
  }
  if (count) {
    ctx.font = mono(20);
    ctx.fillStyle = "#c9bbff";
    ctx.fillText(count, x + 8, baseline);
    x += countWidth;
  }
  if (approval) dot(ctx, x + 9, baseline - 7, 5, "#ffc33b");
  if (visitor) {
    ctx.translate(w - 28, baseline - 17);
    ctx.fillStyle = "#d3e2fb";
    fillPath(ctx, new Path2D("M0 8L9 0L18 8H16V17H11V11H7V17H2V8Z"));
  }
  return { w, h };
}

export function paintPet(ctx: Context, title: string, status: AgentStatus, border: string) {
  ctx.font = font(19);
  const w = Math.min(255, Math.max(150, Math.ceil(ctx.measureText(title).width) + 30));
  panel(ctx, w, 56, border, 2);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, 12, 24, w - 24);
  ctx.font = mono(16);
  ctx.fillStyle = STATUS_COLOR[status];
  ctx.fillText(STATUS_TAG[status], 12, 45);
  return { w, h: 56 };
}

export function paintOverflow(ctx: Context, more: number) {
  ctx.font = mono(18);
  const w = Math.min(60, Math.ceil(ctx.measureText(`+${more}`).width) + 12);
  panel(ctx, w, 26, "#b8cbf7", 1.5);
  ctx.fillStyle = "#fff";
  ctx.fillText(`+${more}`, 6, 19, w - 12);
  return { w, h: 26 };
}

const glyphs = {
  working: "M5 9H11L18 18L11 27H5L12 18ZM17 9H23L30 18L23 27H17L24 18Z",
  idle: "M10 9H16V27H10ZM20 9H26V27H20Z",
  blocked: "M10 13L13 10L18 15L23 10L26 13L21 18L26 23L23 26L18 21L13 26L10 23L15 18Z",
  needs_review: "M15 7H21L20 21H16ZM15 24H21V29H15Z",
};

function paintGlyph(ctx: Context, status: AgentStatus) {
  const color = STATUS_COLOR[status];
  const dark = "#050b18";
  const solid = status !== "idle";
  const path = new Path2D(status === "blocked" ? "M11 1H25L35 11V25L25 35H11L1 25V11Z" : "");
  if (status === "working") path.roundRect(1, 3, 34, 30, 5);
  if (status === "needs_review" || status === "idle") path.arc(18, 18, 16, 0, Math.PI * 2);
  ctx.strokeStyle = solid ? dark : color;
  ctx.lineWidth = 2;
  ctx.fillStyle = solid ? color : dark;
  fillPath(ctx, path);
  ctx.stroke(path);
  ctx.fillStyle = solid ? dark : color;
  fillPath(ctx, new Path2D(glyphs[status]));
  return { w: 36, h: 36 };
}

export const SIDE = 1024;

export function createAtlas(gl: WebGLRenderer, accent: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  const map = new CanvasTexture(canvas);
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  map.flipY = false;
  // One CPU view of the same canvas lets Three upload just the dirty rectangle.
  const source = new Texture(canvas);
  const tiles = new Map<number, { stamp: string; tile: Tile }>();
  let ready = false;
  function cell(
    x: number,
    y: number,
    stamp: string,
    paint: (ctx: Context) => { w: number; h: number },
  ) {
    const index = y * SIDE + x;
    const old = tiles.get(index);
    if (old?.stamp === stamp) return old.tile;
    ctx.save();
    ctx.translate(x, y);
    if (old) ctx.clearRect(0, 0, old.tile.w, old.tile.h);
    const tile = { x, y, ...paint(ctx) };
    ctx.restore();
    tiles.set(index, { stamp, tile });
    if (ready) {
      const origin = new Vector2(2 * x, 2 * y);
      const end = new Vector2(2 * (x + tile.w), 2 * (y + tile.h));
      gl.copyTextureToTexture(source, map, new Box2(origin, end), origin);
    }
    return tile;
  }
  const icons = Object.fromEntries(
    STATUSES.map((s, i) => [s, cell(i * 40, 960, s, (c) => paintGlyph(c, s))]),
  ) as Record<AgentStatus, Tile>;
  const arrow = cell(170, 960, accent, (c) => {
    const path = new Path2D("M6 7L28 19L50 7");
    for (const [color, width] of [
      ["#080d1b", 15],
      [accent, 11],
      ["white", 5],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(path);
    }
    return { w: 56, h: 30 };
  });
  const flag = cell(236, 960, "flag", (c) => {
    c.fillStyle = "#ffbf2a";
    c.strokeStyle = "#391e00";
    c.lineWidth = 1.5;
    const path = new Path2D("M2 29V2H24L19 9L24 16H6V29Z");
    fillPath(c, path);
    c.stroke(path);
    return { w: 26, h: 30 };
  });
  const line = cell(270, 960, "line", (c) => {
    c.fillStyle = "#060b16";
    c.fillRect(0, 0, 4, 6);
    c.fillStyle = "#c9e2ff";
    c.fillRect(0, 1.5, 4, 3);
    return { w: 4, h: 6 };
  });
  return {
    map,
    cell,
    icons,
    arrow,
    flag,
    line,
    finish() {
      ready = true;
    },
    dispose() {
      map.dispose();
      source.dispose();
    },
  };
}
