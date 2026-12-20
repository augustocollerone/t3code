import type { SceneRuntime } from "../state/runtime";
import { setActiveDevice } from "../state/runtime";
import type { SceneStore } from "../state/store";
import { keyAction, NO_REPEAT, runCommand, type InputActions } from "./bindings";
import { config, wheel } from "./controls";

export interface DesktopPending {
  readonly keys: Set<string>;
  readonly zoomIn: Set<string>;
  readonly zoomOut: Set<string>;
  zoom: number;
  x: number;
  y: number;
}

/** The pane is hidden or collapsed: keys belong to the rest of T3. */
function paneVisible(canvas: HTMLCanvasElement): boolean {
  return canvas.isConnected && canvas.clientWidth > 0 && canvas.clientHeight > 0;
}

/**
 * Keyboard and mouse. Keys and the wheel act only while the host gives the scene input; pointer
 * drags orbit on the canvas regardless, like clicks.
 */
export function desktop(
  canvas: HTMLCanvasElement,
  store: SceneStore,
  runtime: SceneRuntime,
  signal: AbortSignal,
  actions: () => InputActions,
): DesktopPending {
  const pending: DesktopPending = {
    keys: new Set(),
    zoomIn: new Set(),
    zoomOut: new Set(),
    zoom: 0,
    x: 0,
    y: 0,
  };
  const touch = () => setActiveDevice(runtime, "keyboard");
  let pointer: number | null = null;
  let x = 0;
  let y = 0;
  let dragging = false;
  const clearKeys = () => {
    pending.keys.clear();
    pending.zoomIn.clear();
    pending.zoomOut.clear();
  };
  const clear = () => {
    clearKeys();
    pointer = null;
    pending.x = pending.y = pending.zoom = 0;
  };
  const root = canvas.closest('[data-lw~="root"]');
  const doc = canvas.ownerDocument;
  const view = doc.defaultView ?? window;
  const unsubscribe = store.subscribe((state, prev) => {
    if (!state.host.inputActive || state.mode !== prev.mode) clearKeys();
  });
  signal.addEventListener("abort", unsubscribe, { once: true });
  view.addEventListener("blur", clear, { signal });
  doc.addEventListener("visibilitychange", clear, { signal });
  const meta = (e: KeyboardEvent) =>
    e.key === "Meta" || e.code === "MetaLeft" || e.code === "MetaRight";
  view.addEventListener(
    "keyup",
    (e) => {
      if (meta(e)) clearKeys();
      pending.keys.delete(e.code);
      pending.zoomIn.delete(e.code);
      pending.zoomOut.delete(e.code);
    },
    { signal },
  );
  view.addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || meta(e)) return clearKeys();
      if (e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      const state = store.getState();
      if (!state.host.inputActive || !paneVisible(canvas)) return clearKeys();
      const withinWorld = e.target instanceof Node && root?.contains(e.target);
      if (e.target !== root && e.target !== canvas && !(withinWorld && e.key === "Escape"))
        return clearKeys();
      if (e.code === "Tab" && (e.shiftKey || !state.host.focus)) return;
      const action = keyAction(e.code, e.key, state.mode);
      if (!action) return;
      touch();
      if (action === "pan") pending.keys.add(e.code);
      else if (action === "zoomIn") pending.zoomIn.add(e.code);
      else if (action === "zoomOut") pending.zoomOut.add(e.code);
      else if (!(e.repeat && NO_REPEAT.has(action))) runCommand(state, action, actions());
      e.preventDefault();
    },
    { signal },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      touch();
      if (!store.getState().host.inputActive) return;
      pending.zoom += wheel(e.deltaY, e.deltaMode, e.ctrlKey);
    },
    { passive: false, signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      touch();
      if (e.button !== 0 && e.button !== 2) return;
      pointer = e.pointerId;
      dragging = false;
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  view.addEventListener(
    "pointermove",
    (e) => {
      if (pointer !== e.pointerId) return;
      if (!(e.buttons & 3)) {
        pointer = null;
        return;
      }
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      if (!dragging && Math.hypot(dx, dy) <= config.dragThreshold) return;
      dragging = true;
      pending.x += dx * config.radiansPerPixel;
      pending.y -= dy * config.radiansPerPixel;
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  // A drag can return to its origin, where R3F measures zero click delta.
  canvas.addEventListener(
    "click",
    (e) => {
      if (dragging && e.detail > 0) e.stopPropagation();
      dragging = false;
    },
    { capture: true, signal },
  );
  const end = (e: PointerEvent) => {
    if (pointer === e.pointerId) pointer = null;
  };
  view.addEventListener("pointerup", end, { signal });
  view.addEventListener("pointercancel", end, { signal });
  return pending;
}
