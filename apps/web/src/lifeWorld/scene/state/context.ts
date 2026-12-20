import { createContext, useContext, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import type { InputStatus, SceneRuntime } from "./runtime";
import type { SceneState, SceneStore } from "./store";

export interface SceneHandles {
  readonly store: SceneStore;
  readonly runtime: SceneRuntime;
}

export const SceneContext = createContext<SceneHandles | null>(null);

function useHandles(): SceneHandles {
  const handles = useContext(SceneContext);
  if (!handles) throw new Error("Life World scene hooks need a <WorldScene> ancestor");
  return handles;
}

export function useScene<T>(selector: (state: SceneState) => T): T {
  return useStore(useHandles().store, selector);
}

export function useSceneApi(): SceneStore {
  return useHandles().store;
}

export function useRuntime(): SceneRuntime {
  return useHandles().runtime;
}

export function useInputStatus<T>(selector: (state: InputStatus) => T): T {
  return useStore(useHandles().runtime.input, selector);
}

function mediaQuery() {
  return window.matchMedia("(prefers-reduced-motion: reduce)");
}
function subscribeMotion(update: () => void) {
  const query = mediaQuery();
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
function prefersReducedMotion() {
  return mediaQuery().matches;
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion);
}
