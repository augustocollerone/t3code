import type { SceneRuntime } from "../state/runtime";
import { resetAnalog, setActiveDevice, setGamepad } from "../state/runtime";
import type { SceneStore } from "../state/store";
import { PAD, padCommands, runCommand, type InputActions } from "./bindings";
import { clamp, padName, PadState, selectPad } from "./controls";
import { desktop } from "./desktop";

const pan = (keys: ReadonlySet<string>, plus: readonly string[], minus: readonly string[]) =>
  Number(plus.some((k) => keys.has(k))) - Number(minus.some((k) => keys.has(k)));

/** Per-frame input: polls the gamepad, merges keyboard and mouse, writes `runtime.analog`. */
export function setupInput(
  canvas: HTMLCanvasElement,
  store: SceneStore,
  runtime: SceneRuntime,
  actions: () => InputActions,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const pending = desktop(canvas, store, runtime, signal, actions);
  const view = canvas.ownerDocument.defaultView ?? window;
  const pad = new PadState();
  const input = runtime.analog;
  let index = -1;
  let id = "";
  const noKeys: ReadonlySet<string> = new Set();

  function select(gamepad: Gamepad | null) {
    if (index === (gamepad?.index ?? -1) && id === (gamepad?.id ?? "")) return;
    index = gamepad?.index ?? -1;
    id = gamepad?.id ?? "";
    pad.read(null, 0);
    setGamepad(runtime, gamepad ? padName(id) : null);
  }

  function poll() {
    try {
      return view.navigator.getGamepads ? selectPad(view.navigator.getGamepads()) : null;
    } catch {
      return null;
    }
  }

  view.addEventListener("gamepadconnected", () => select(poll()), { signal });
  view.addEventListener(
    "gamepaddisconnected",
    (e) => {
      if (e.gamepad.index === index) select(null);
    },
    { signal },
  );

  return {
    dispose() {
      controller.abort();
      resetAnalog(input);
    },
    frame() {
      const now = performance.now();
      const gamepad = poll();
      select(gamepad);
      const events = pad.read(gamepad, now);
      const state = store.getState();
      const active = state.host.inputActive;
      if (
        active &&
        (events || pad.left.x || pad.left.y || pad.right.x || pad.right.y || pad.l2 || pad.r2)
      ) {
        setActiveDevice(runtime, "gamepad");
      }
      if (!active && events & (1 << PAD.circle)) {
        setActiveDevice(runtime, "gamepad");
        actions().returnToWorld();
      }
      if (active) {
        for (const command of padCommands(events, pad.stickEvents, state.mode)) {
          runCommand(store.getState(), command, actions());
        }
      }
      const interior = store.getState().mode === "interior";
      const keys = active && !interior ? pending.keys : noKeys;
      const lx = active && !interior ? pad.left.x : 0;
      const ly = active && !interior ? pad.left.y : 0;
      input.panX = clamp(lx + pan(keys, ["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]));
      input.panY = clamp(ly + pan(keys, ["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]));
      const triggers = active && !interior ? pad.r2 - pad.l2 : 0;
      const held = active ? Number(pending.zoomIn.size > 0) - Number(pending.zoomOut.size > 0) : 0;
      input.zoom = clamp(triggers + held);
      input.orbitX = active ? pad.right.x : 0;
      input.orbitY = active ? pad.right.y : 0;
      if (active) {
        input.zoomImpulse += pending.zoom;
        input.orbitImpulseX += pending.x;
        input.orbitImpulseY += pending.y;
      }
      pending.zoom = pending.x = pending.y = 0;
    },
  };
}
