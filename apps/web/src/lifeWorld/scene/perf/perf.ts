/** `?perf=1` (in the query or the hash route) exposes `window.__lwPerf` for verification. */
export interface PerfSummary {
  frames: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  fps: number;
  calls: number;
  maxCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
}

const frames = new Float32Array(600);
let frameCount = 0;
let calls = 0;
let maxCalls = 0;
let triangles = 0;
let memory = { geometries: 0, textures: 0, programs: 0 };

export function perfFlag(): boolean {
  if (typeof window === "undefined") return false;
  const hash = window.location.hash.split("?")[1] ?? "";
  return [window.location.search, hash].some((q) => new URLSearchParams(q).get("perf") === "1");
}

export function recordFrame(deltaSeconds: number): void {
  frames[frameCount % frames.length] = deltaSeconds * 1000;
  frameCount++;
}

export function recordRender(info: {
  render: { calls: number; triangles: number };
  memory: { geometries: number; textures: number };
  programs: ReadonlyArray<unknown> | null;
}): void {
  calls = info.render.calls;
  maxCalls = Math.max(maxCalls, calls);
  triangles = info.render.triangles;
  memory = { ...info.memory, programs: info.programs?.length ?? 0 };
}

export function perfSummary(): PerfSummary {
  const n = Math.min(frameCount, frames.length);
  const xs = Array.from(frames.slice(0, n)).sort((a, b) => a - b);
  const avg = xs.reduce((s, x) => s + x, 0) / Math.max(n, 1);
  return {
    frames: n,
    avgMs: +avg.toFixed(2),
    p95Ms: +(xs[Math.floor(n * 0.95)] ?? 0).toFixed(2),
    maxMs: +(xs[n - 1] ?? 0).toFixed(2),
    fps: +(1000 / Math.max(avg, 0.001)).toFixed(1),
    calls,
    maxCalls,
    triangles,
    ...memory,
  };
}

export function resetPerf(): void {
  frameCount = 0;
  maxCalls = 0;
}

export function exposePerf(): () => void {
  const target = window as unknown as {
    __lwPerf?: { summary: typeof perfSummary; reset: typeof resetPerf };
  };
  target.__lwPerf = { summary: perfSummary, reset: resetPerf };
  return () => {
    delete target.__lwPerf;
  };
}
