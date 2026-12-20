#!/usr/bin/env node
// Headless screenshots of the Life World dev harness (life-world-check.html).
// Usage: node scripts/life-world-screenshots.mjs <outDir> [name ...]
// Needs the dev server on BASE (default http://127.0.0.1:5761). CHROME overrides the browser binary.
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:5761";
const [outDir = "/tmp/life-world-phase3/shots/stage1", ...only] = process.argv.slice(2);
const page = (query) => `/life-world-check.html?${query}`;

/** name -> { path, settle ms, keys pressed after settling, frames for a film strip, perf }. */
const SHOTS = {
  "overview-15": { path: page("agents=15&perf=1"), settle: 4000, perf: true },
  "overview-40": { path: page("agents=40&perf=1"), settle: 4000, perf: true },
  "overview-60": { path: page("agents=60"), settle: 4000 },
  "interior-office-15": {
    path: page("agents=15&building=office&perf=1"),
    settle: 5000,
    perf: true,
  },
  "interior-office-40": {
    path: page("agents=40&building=office&perf=1"),
    settle: 5000,
    perf: true,
  },
  "interior-office-40-f2": { path: page("agents=40&building=office&floor=1"), settle: 5000 },
  "interior-workshop-15": { path: page("agents=15&building=workshop"), settle: 5000 },
  "interior-home-15": { path: page("agents=15&building=home"), settle: 5000 },
  "room-office-40": { path: page("agents=40&building=office"), settle: 5000, keys: ["KeyG"] },
  "select-office-15": {
    path: page("agents=15&building=office"),
    settle: 5000,
    keys: ["ArrowRight", "ArrowDown"],
  },
  "focus-agent": { path: page("agents=15&select=demo:office-2"), settle: 5500 },
  "pets-office-15": { path: page("agents=15&building=office"), settle: 5000, keys: ["KeyP"] },
  "strip-office-15": { path: page("agents=15&building=office"), settle: 5000, frames: 4 },
  "pane-narrow": {
    path: page("agents=40&building=office"),
    settle: 5000,
    viewport: { width: 900, height: 900 },
  },
};

const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-webgl"],
});
await NodeFSP.mkdir(outDir, { recursive: true });
for (const [name, shot] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  const tab = await browser.newPage({ viewport: shot.viewport ?? { width: 1920, height: 1080 } });
  tab.on("pageerror", (e) => console.error(`[${name}] pageerror`, e.message));
  tab.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      console.error(`[${name}] ${m.type()}`, m.text());
  });
  await tab.goto(BASE + shot.path, { waitUntil: "load" });
  await tab.waitForTimeout(shot.settle);
  for (const key of shot.keys ?? []) {
    await tab.keyboard.press(key);
    await tab.waitForTimeout(900);
  }
  if (shot.perf) {
    await tab.evaluate(() => window.__lwPerf?.reset());
    await tab.waitForTimeout(3000);
    const summary = await tab.evaluate(() => window.__lwPerf?.summary());
    console.log(`[${name}] perf`, JSON.stringify(summary));
  }
  const frames = shot.frames ?? 1;
  for (let i = 0; i < frames; i++) {
    const file = NodePath.join(outDir, frames > 1 ? `${name}-${i + 1}.jpg` : `${name}.jpg`);
    await tab.screenshot({ path: file, type: "jpeg", quality: 86 });
    console.log(file);
    if (frames > 1) await tab.waitForTimeout(450);
  }
  await tab.close();
}
await browser.close();
