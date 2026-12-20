import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useRuntime, useSceneApi } from "../state/context";
import { setupInput } from "./system";

/** Mount inside <Canvas> before the world: its frame callback runs before the camera rig's. */
export function InputSystem(): null {
  const canvas = useThree((s) => s.gl.domElement);
  const store = useSceneApi();
  const runtime = useRuntime();
  const system = useRef<ReturnType<typeof setupInput> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the window and canvas input listeners while mounted
  useEffect(() => {
    const instance = setupInput(canvas, store, runtime);
    system.current = instance;
    return () => {
      instance.dispose();
      system.current = null;
    };
  }, [canvas, store, runtime]);
  useFrame(() => system.current?.frame(), -100);
  return null;
}
