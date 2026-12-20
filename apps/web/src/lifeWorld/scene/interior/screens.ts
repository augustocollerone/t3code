/**
 * Screen content atlas: one canvas texture per building with 8 square cells (layout and order in
 * ./kit.ts SCREEN_KINDS). Drawn once, deterministic, in the building accent. Backgrounds are near
 * black so the same atlas works for opaque screens and additive holograms.
 */
import { CanvasTexture, SRGBColorSpace } from "three";
import { ATLAS_COLS, ATLAS_ROWS, SCREEN_KINDS } from "./kit";
import type { ScreenKind } from "./kit";

const CELL = 256;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

interface Ink {
  accent: string;
  soft: string;
  dim: string;
  text: string;
  ok: string;
  warn: string;
  bad: string;
}

function header(c: Ctx, ink: Ink, label: string, r: () => number) {
  c.fillStyle = ink.dim;
  c.fillRect(0, 0, CELL, 22);
  c.fillStyle = ink.accent;
  c.fillRect(0, 21, CELL, 2);
  c.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  c.fillStyle = ink.text;
  c.fillText(label, 8, 15);
  c.fillStyle = ink.accent;
  c.fillText(
    Math.floor(r() * 0xffff)
      .toString(16)
      .padStart(4, "0"),
    CELL - 44,
    15,
  );
}

const DRAW: Record<ScreenKind, (c: Ctx, ink: Ink, r: () => number) => void> = {
  code(c, ink, r) {
    header(c, ink, "main.ts", r);
    for (let i = 0; i < 15; i++) {
      const y = 36 + i * 14.5;
      c.fillStyle = ink.dim;
      c.fillRect(6, y, 14, 6);
      let x = 28 + Math.floor(r() * 3) * 14;
      const n = 1 + Math.floor(r() * 4);
      for (let j = 0; j < n && x < CELL - 20; j++) {
        const w = 14 + r() * 56;
        c.fillStyle = [ink.accent, ink.text, ink.soft, ink.warn][
          Math.floor(r() * (j === 0 ? 2 : 4))
        ]!;
        c.fillRect(x, y, Math.min(w, CELL - 12 - x), 6);
        x += w + 8;
      }
    }
    c.fillStyle = ink.accent;
    c.fillRect(28, 36 + 9 * 14.5 - 3, 3, 12);
  },
  bars(c, ink, r) {
    header(c, ink, "LOAD", r);
    for (let i = 0; i < 12; i++) {
      const h = 30 + r() * 170;
      c.fillStyle = i === 7 ? ink.warn : i % 3 === 0 ? ink.text : ink.accent;
      c.fillRect(12 + i * 20, CELL - 14 - h, 13, h);
    }
    c.fillStyle = ink.dim;
    c.fillRect(8, CELL - 12, CELL - 16, 2);
  },
  graph(c, ink, r) {
    header(c, ink, "p95 ms", r);
    c.strokeStyle = ink.dim;
    c.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      c.beginPath();
      c.moveTo(8, 30 + i * 36);
      c.lineTo(CELL - 8, 30 + i * 36);
      c.stroke();
    }
    for (const [col, base] of [
      [ink.accent, 150],
      [ink.text, 190],
    ] as [string, number][]) {
      c.strokeStyle = col;
      c.lineWidth = 3;
      c.beginPath();
      let y = base;
      for (let x = 8; x <= CELL - 8; x += 12) {
        y = Math.min(CELL - 20, Math.max(40, y + (r() - 0.55) * 34));
        if (x === 8) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
  },
  log(c, ink, r) {
    header(c, ink, "agent.log", r);
    for (let i = 0; i < 13; i++) {
      const y = 34 + i * 17;
      const st = r();
      c.fillStyle = st > 0.86 ? ink.bad : st > 0.68 ? ink.warn : ink.ok;
      c.beginPath();
      c.arc(14, y + 4, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = ink.soft;
      c.fillRect(26, y, 36, 7);
      c.fillStyle = ink.text;
      c.fillRect(70, y, 40 + r() * 140, 7);
    }
  },
  map(c, ink, r) {
    c.strokeStyle = ink.dim;
    c.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      c.beginPath();
      c.moveTo(i * 32, 0);
      c.lineTo(i * 32, CELL);
      c.moveTo(0, i * 32);
      c.lineTo(CELL, i * 32);
      c.stroke();
    }
    const pts = Array.from({ length: 11 }, () => [20 + r() * 216, 20 + r() * 216] as const);
    c.strokeStyle = ink.accent;
    c.lineWidth = 2;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[Math.floor(r() * i)]!;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    }
    for (const [i, p] of pts.entries()) {
      c.fillStyle = i === 3 ? ink.warn : i % 4 === 0 ? ink.text : ink.accent;
      c.fillRect(p[0] - 5, p[1] - 5, 10, 10);
    }
  },
  radial(c, ink, r) {
    header(c, ink, "STATUS", r);
    const cx = CELL / 2;
    const cy = 140;
    c.lineWidth = 12;
    for (const [i, rad] of [92, 70, 48].entries()) {
      c.strokeStyle = ink.dim;
      c.beginPath();
      c.arc(cx, cy, rad, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = [ink.accent, ink.text, ink.ok][i]!;
      c.beginPath();
      c.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (0.35 + r() * 0.55));
      c.stroke();
    }
    c.fillStyle = ink.text;
    c.font = "700 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    c.textAlign = "center";
    c.fillText(String(60 + Math.floor(r() * 39)), cx, cy + 11);
    c.textAlign = "left";
  },
  cad(c, ink, r) {
    c.strokeStyle = ink.dim;
    c.lineWidth = 1;
    for (let i = 0; i <= 16; i++) {
      c.beginPath();
      c.moveTo(i * 16, 0);
      c.lineTo(i * 16, CELL);
      c.moveTo(0, i * 16);
      c.lineTo(CELL, i * 16);
      c.stroke();
    }
    c.strokeStyle = ink.accent;
    c.lineWidth = 3;
    const iso = (x: number, y: number, z: number): [number, number] => [
      128 + (x - y) * 0.87,
      150 + (x + y) * 0.5 - z,
    ];
    const s = 60 + r() * 10;
    const h = 56;
    const corners = [
      [-s, -s],
      [s, -s],
      [s, s],
      [-s, s],
    ] as const;
    for (const z of [0, h]) {
      c.beginPath();
      corners.forEach(([x, y], i) => {
        const [px, py] = iso(x, y, z);
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.closePath();
      c.stroke();
    }
    for (const [x, y] of corners) {
      const [ax, ay] = iso(x, y, 0);
      const [bx, by] = iso(x, y, h);
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
    }
    c.strokeStyle = ink.text;
    c.lineWidth = 2;
    const [hx, hy] = iso(0, 0, h);
    c.beginPath();
    c.ellipse(hx, hy, 34, 19, 0, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = ink.warn;
    c.fillRect(12, CELL - 26, 70, 8);
  },
  feed(c, ink, r) {
    const g = c.createLinearGradient(0, 0, 0, CELL);
    g.addColorStop(0, ink.dim);
    g.addColorStop(1, "#000000");
    c.fillStyle = g;
    c.fillRect(0, 0, CELL, CELL);
    c.fillStyle = ink.soft;
    c.fillRect(70, 150, 116, 60);
    c.fillStyle = ink.accent;
    c.fillRect(96, 108 + r() * 10, 64, 42);
    c.strokeStyle = ink.text;
    c.lineWidth = 2;
    c.strokeRect(40, 60, 176, 160);
    c.beginPath();
    c.moveTo(128, 120);
    c.lineTo(128, 160);
    c.moveTo(108, 140);
    c.lineTo(148, 140);
    c.stroke();
    c.fillStyle = ink.bad;
    c.beginPath();
    c.arc(22, 22, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ink.text;
    c.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    c.fillText("CAM 02  LIVE", 36, 27);
  },
};

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Builds the atlas texture for a building accent. Browser only (needs a canvas). */
export function createScreenAtlas(accent: string, seed: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * ATLAS_COLS;
  canvas.height = CELL * ATLAS_ROWS;
  const c = canvas.getContext("2d")!;
  const ink: Ink = {
    accent,
    soft: hexA(accent, 0.45),
    dim: hexA(accent, 0.16),
    text: "#e8eef6",
    ok: "#34d399",
    warn: "#fbbf24",
    bad: "#f87171",
  };
  const r = rng(seed);
  SCREEN_KINDS.forEach((kind, i) => {
    c.save();
    c.translate((i % ATLAS_COLS) * CELL, Math.floor(i / ATLAS_COLS) * CELL);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    c.fillStyle = "#04070b";
    c.fillRect(0, 0, CELL, CELL);
    c.fillStyle = hexA(accent, 0.07);
    c.fillRect(0, 0, CELL, CELL);
    DRAW[kind](c, ink, r);
    c.strokeStyle = hexA(accent, 0.7);
    c.lineWidth = 3;
    c.strokeRect(1.5, 1.5, CELL - 3, CELL - 3);
    c.restore();
  });
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
