import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useRuntime, useSceneApi } from "../state/context";
import type { InputActions } from "./bindings";
import { setupInput } from "./system";

/** Mount inside <Canvas> before the world: its frame callback runs before the camera rig's. */
export function InputSystem({ actions }: { actions: InputActions }): null {
  const canvas = useThree((s) => s.gl.domElement);
  const store = useSceneApi();
  const runtime = useRuntime();
  const latest = useRef(actions);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- gives native listeners the latest React actions without reconnecting them
  useLayoutEffect(() => {
    latest.current = actions;
  }, [actions]);
  const system = useRef<ReturnType<typeof setupInput> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the window and canvas input listeners while mounted
  useEffect(() => {
    const instance = setupInput(canvas, store, runtime, () => latest.current);
    system.current = instance;
    return () => {
      instance.dispose();
      system.current = null;
    };
  }, [canvas, store, runtime]);
  useFrame(() => system.current?.frame(), -100);
  return null;
}
