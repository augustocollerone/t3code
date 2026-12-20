import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Color, Mesh } from "three";
import type { Material, Object3D, WebGLRenderer } from "three";
import { damp } from "../camera/cameraMath";
import { NO_CLIP, updateClip } from "../interior/clipping";
import type { BuildingClip } from "../interior/clipping";
import { isLegacyInterior, legacyInteriorLevel } from "../interior/cutaway";
import { useReducedMotion } from "../state/context";
import type { BuildingFx } from "../state/runtime";
import type { SceneMode } from "../state/store";
import { classifyNode } from "./nodes";

export interface FxGoals {
  cut: number;
  dim: number;
  sel: number;
}

export function fxGoals(
  mode: SceneMode,
  selected: string | null,
  id: string,
  out: FxGoals,
): FxGoals {
  const isSel = selected === id;
  out.cut = mode === "interior" && isSel ? 1 : 0;
  out.dim = mode === "interior" && !isSel ? 1 : 0;
  out.sel = isSel ? 1 : 0;
  return out;
}

/** Damps fx towards goals. Returns true when anything moved this frame. */
export function stepFx(fx: BuildingFx, goals: FxGoals, dt: number, lambda = 4.6): boolean {
  const before = fx.cut + fx.dim * 10 + fx.sel * 100;
  const snap = (v: number, g: number) => (Math.abs(v - g) < 1e-3 ? g : v);
  fx.cut = snap(damp(fx.cut, goals.cut, lambda, dt), goals.cut);
  fx.dim = snap(damp(fx.dim, goals.dim, lambda, dt), goals.dim);
  fx.sel = snap(damp(fx.sel, goals.sel, lambda * 1.5, dt), goals.sel);
  const moved = before !== fx.cut + fx.dim * 10 + fx.sel * 100;
  if (moved) fx.version++;
  return moved;
}

/** Neon brightness: 0.78 idle, 1 selected, 0.3 when another building is open. */
export function neonLevel(dim: number, sel: number): number {
  return Math.min(1, (0.78 + 0.22 * sel) * (1 - 0.7 * dim));
}

/** GLB materials are named `LW_<key>`: only `LW_Neon` takes the accent. */
export function isNeonMaterial(m: Material, neonRole: boolean): boolean {
  if (m.name.startsWith("LW_")) return m.name === "LW_Neon";
  return neonRole;
}

/** Garden nodes outside the walls keep their full height in the interior view. */
export function isUnclipped(name: string): boolean {
  return name.startsWith("Shell_Garden");
}

type FxMaterial = Material & { color?: Color; emissive?: Color; emissiveIntensity?: number };

interface MatEntry {
  mat: FxMaterial;
  baseColor: Color | null;
  baseEmissive: number;
  baseOpacity: number;
  neon: boolean;
  cutaway: boolean;
}

interface FxTargets {
  entries: MatEntry[];
  cutawayMeshes: Mesh[];
  interiorNodes: Object3D[];
  seen: number;
  lastCut: number;
}

function prepareModel(root: Object3D, accent: string, clip: BuildingClip): FxTargets {
  const accentColor = new Color(accent);
  const clones = new Map<string, MatEntry>();
  const entries: MatEntry[] = [];
  const cutawayMeshes: Mesh[] = [];
  const interiorNodes: Object3D[] = [];
  const spec = clip.spec;

  const prepare = (
    m: Material,
    neonRole: boolean,
    cutaway: boolean,
    clipped: boolean,
  ): Material => {
    const neon = isNeonMaterial(m, neonRole);
    const key = `${m.uuid}|${+neon}|${+cutaway}|${+clipped}`;
    const hit = clones.get(key);
    if (hit) return hit.mat;
    const c = m.clone() as FxMaterial;
    if (neon) {
      if (c.emissive) {
        c.emissive.copy(accentColor);
        c.emissiveIntensity = 1;
        c.toneMapped = false;
      } else c.color?.copy(accentColor);
    }
    if (cutaway) c.transparent = true;
    if (clipped) {
      c.clippingPlanes = [clip.top, clip.left, clip.right];
      c.clipShadows = true;
    }
    const entry: MatEntry = {
      mat: c,
      baseColor: c.color ? c.color.clone() : null,
      baseEmissive: c.emissiveIntensity ?? 0,
      baseOpacity: c.opacity,
      neon,
      cutaway,
    };
    clones.set(key, entry);
    entries.push(entry);
    return c;
  };

  root.traverse((o) => {
    const parentLegacy = o.parent && o.parent !== root && isLegacyInterior(o.parent.name, spec);
    if (isLegacyInterior(o.name, spec) && !parentLegacy) interiorNodes.push(o);
    if (!(o instanceof Mesh)) return;
    const { role, inCutaway } = classifyNode(o, root);
    const neonRole = role === "neon";
    const clipped = !isUnclipped(o.name) && !(o.parent && isUnclipped(o.parent.name));
    o.material = Array.isArray(o.material)
      ? o.material.map((m: Material) => prepare(m, neonRole, inCutaway, clipped))
      : prepare(o.material as Material, neonRole, inCutaway, clipped);
    const first = (Array.isArray(o.material) ? o.material[0] : o.material) as Material;
    const glowing = isNeonMaterial(first, neonRole);
    const seeThrough = first.opacity < 1 || first.name === "LW_Glass";
    o.castShadow = !glowing && !seeThrough;
    o.receiveShadow = !glowing;
    if (inCutaway) cutawayMeshes.push(o);
  });
  return { entries, cutawayMeshes, interiorNodes, seen: -1, lastCut: -1 };
}

function releaseModel(t: FxTargets): void {
  for (const e of t.entries) e.mat.dispose();
  for (const n of t.interiorNodes) {
    n.scale.y = 1;
    n.visible = true;
  }
}

function applyFx(
  t: FxTargets,
  fx: BuildingFx,
  clip: BuildingClip,
  gl: WebGLRenderer,
  camX: number,
  dt: number,
): void {
  const clipActive = fx.cut > 0 || clip.top.constant !== NO_CLIP || clip.l > 0 || clip.r > 0;
  if (clipActive && updateClip(clip, fx.cut, camX, dt)) gl.shadowMap.needsUpdate = true;
  if (t.seen === fx.version) return;
  t.seen = fx.version;
  const dimK = 1 - 0.62 * fx.dim;
  const open = fx.cut;
  for (const e of t.entries) {
    const m = e.mat;
    if (e.neon) m.emissiveIntensity = e.baseEmissive * neonLevel(fx.dim, fx.sel);
    else if (e.baseColor && m.color) {
      m.color.copy(e.baseColor).multiplyScalar(dimK);
      if (m.emissive) m.emissiveIntensity = e.baseEmissive * dimK;
    }
    if (e.cutaway) {
      m.opacity = e.baseOpacity * (1 - open);
      m.depthWrite = open < 0.05;
    }
  }
  if (t.lastCut === open) return;
  t.lastCut = open;
  for (const mesh of t.cutawayMeshes) {
    mesh.visible = open < 0.985;
    mesh.castShadow = open < 0.5 && (mesh.material as Material).opacity >= 0.99;
  }
  const level = legacyInteriorLevel(open);
  for (const n of t.interiorNodes) {
    n.scale.y = Math.max(level, 1e-3);
    n.visible = level > 1e-3;
  }
  gl.shadowMap.needsUpdate = true;
}

export function requestShadowUpdate(gl: WebGLRenderer): void {
  gl.shadowMap.needsUpdate = true;
}

/** Prepares the model under `rootRef` (cloned materials, accent neon, shadows) and applies `fx`. */
export function useModelFx(
  root: Object3D,
  accent: string,
  fx: BuildingFx,
  clip: BuildingClip,
): void {
  const targets = useRef<FxTargets | null>(null);
  const reduced = useReducedMotion();
  const gl = useThree((s) => s.gl);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clones and owns the GLB materials while mounted
  useLayoutEffect(() => {
    const prepared = prepareModel(root, accent, clip);
    targets.current = prepared;
    requestShadowUpdate(gl);
    return () => {
      releaseModel(prepared);
      targets.current = null;
    };
  }, [root, accent, gl, clip]);

  useFrame((state, delta) => {
    if (targets.current)
      applyFx(
        targets.current,
        fx,
        clip,
        gl,
        state.camera.position.x,
        reduced ? 2 : Math.min(delta, 0.1),
      );
  });
}
