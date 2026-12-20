import { createStore } from "zustand/vanilla";
import type { StoreApi } from "zustand/vanilla";
import type { SafeArea } from "../camera/framing";
import type { PadKind } from "../input/controls";

/**
 * Continuous input. The input system writes it once per frame before the camera rig reads it.
 * The rig consumes and resets the one-shot impulse fields.
 */
export interface AnalogInput {
  panX: number;
  panY: number;
  orbitX: number;
  orbitY: number;
  zoom: number;
  zoomImpulse: number;
  orbitImpulseX: number;
  orbitImpulseY: number;
}

export type InputDevice = "gamepad" | "keyboard";

export interface InputStatus {
  activeDevice: InputDevice;
  gamepad: PadKind | null;
}

/** One DOM badge the projector moves with a transform; React never renders for camera motion. */
export interface BadgeSlot {
  el: HTMLElement | null;
  width: number;
  height: number;
  x: number;
  y: number;
  visible: boolean;
}

/** Per-building visual state, damped in useFrame. 0..1 each. */
export interface BuildingFx {
  cut: number;
  dim: number;
  sel: number;
  version: number;
}

export interface SceneRuntime {
  readonly analog: AnalogInput;
  readonly input: StoreApi<InputStatus>;
  readonly badges: Map<string, BadgeSlot>;
  readonly badgeBounds: { top: number; bottom: number };
  readonly fx: Map<string, BuildingFx>;
  /** HUD nodes the badge projector measures when the pane size changes. */
  readonly hud: Record<"root" | "top" | "bottom" | "header" | "card" | "rail", HTMLElement | null>;
  observer?: ResizeObserver;
  safeArea?: SafeArea;
  panels: { x: number; y: number; w: number; h: number }[];
  measuredFor: string;
}

export function createRuntime(): SceneRuntime {
  return {
    analog: {
      panX: 0,
      panY: 0,
      orbitX: 0,
      orbitY: 0,
      zoom: 0,
      zoomImpulse: 0,
      orbitImpulseX: 0,
      orbitImpulseY: 0,
    },
    input: createStore<InputStatus>(() => ({ activeDevice: "keyboard", gamepad: null })),
    badges: new Map(),
    badgeBounds: { top: 0, bottom: Number.POSITIVE_INFINITY },
    fx: new Map(),
    hud: { root: null, top: null, bottom: null, header: null, card: null, rail: null },
    panels: [],
    measuredFor: "",
  };
}

export function resetAnalog(a: AnalogInput): void {
  a.panX = a.panY = a.orbitX = a.orbitY = a.zoom = 0;
  a.zoomImpulse = a.orbitImpulseX = a.orbitImpulseY = 0;
}

export function setActiveDevice(runtime: SceneRuntime, device: InputDevice): void {
  if (runtime.input.getState().activeDevice !== device)
    runtime.input.setState({ activeDevice: device });
}

export function setGamepad(runtime: SceneRuntime, pad: PadKind | null): void {
  runtime.input.setState(pad ? { gamepad: pad } : { gamepad: null, activeDevice: "keyboard" });
}

export function buildingFx(runtime: SceneRuntime, id: string): BuildingFx {
  let fx = runtime.fx.get(id);
  if (!fx) {
    fx = { cut: 0, dim: 0, sel: 0, version: 0 };
    runtime.fx.set(id, fx);
  }
  return fx;
}

export function badgeSlot(runtime: SceneRuntime, id: string): BadgeSlot {
  let slot = runtime.badges.get(id);
  if (!slot) {
    slot = { el: null, width: 0, height: 0, x: Number.NaN, y: Number.NaN, visible: true };
    runtime.badges.set(id, slot);
  }
  return slot;
}

export function focusWorld(runtime: SceneRuntime) {
  runtime.hud.root?.parentElement?.focus({ preventScroll: true });
}

export function setHudElement(
  runtime: SceneRuntime,
  name: keyof SceneRuntime["hud"],
  el: HTMLElement | null,
): void {
  const old = runtime.hud[name];
  if (old) runtime.observer?.unobserve(old);
  if (el) {
    // oxlint-disable-next-line t3code/no-raw-resize-observer -- invalidates WebGL bounds only, no React state or T3 dependency
    runtime.observer ??= new ResizeObserver(() => {
      runtime.measuredFor = "";
    });
    runtime.observer.observe(el);
  }
  runtime.hud[name] = el;
  runtime.measuredFor = "";
}

export function measureBadge(slot: BadgeSlot): void {
  if (!slot.el) return;
  slot.width = slot.el.offsetWidth;
  slot.height = slot.el.offsetHeight;
}

/** Bars bound the badges. Runs when the pane size changes, never per frame otherwise. */
export function measureHud(runtime: SceneRuntime, sizeKey: string): void {
  if (runtime.measuredFor === sizeKey) return;
  runtime.measuredFor = sizeKey;
  const { root, top, bottom } = runtime.hud;
  if (root) {
    const box = root.getBoundingClientRect();
    runtime.badgeBounds.top = (top?.getBoundingClientRect().bottom ?? box.top) - box.top + 8;
    runtime.badgeBounds.bottom = (bottom?.getBoundingClientRect().top ?? box.bottom) - box.top - 8;
    measurePanels(runtime, box);
  }
  for (const slot of runtime.badges.values()) measureBadge(slot);
}

function measurePanels(runtime: SceneRuntime, box: DOMRect) {
  const { header, card, rail } = runtime.hud;
  const panels = [header, card, rail].filter((el) => el !== null);
  let top = runtime.badgeBounds.top;
  let bottom = box.height - runtime.badgeBounds.bottom;
  let left = 16;
  let right = 16;
  runtime.panels = Array.from(panels, (el) => {
    const rect = el.getBoundingClientRect();
    const x = Math.floor(rect.left - box.left);
    const y = Math.floor(rect.top - box.top);
    const w = Math.ceil(rect.width) + 1;
    const h = Math.ceil(rect.height) + 1;
    if (el === rail) right = box.width - x + 12;
    else if (x + w < box.width * 0.32) left = Math.max(left, x + w + 12);
    else if (y < box.height / 2) top = Math.max(top, y + h + 8);
    else bottom = Math.max(bottom, box.height - y + 8);
    return { x, y, w, h };
  });
  runtime.safeArea = { top, bottom, left, right };
}

export function registerBadge(runtime: SceneRuntime, id: string, el: HTMLElement): () => void {
  const slot = badgeSlot(runtime, id);
  slot.el = el;
  slot.x = Number.NaN;
  slot.visible = false;
  el.style.visibility = "hidden";
  measureBadge(slot);
  return () => {
    if (slot.el === el) slot.el = null;
  };
}
