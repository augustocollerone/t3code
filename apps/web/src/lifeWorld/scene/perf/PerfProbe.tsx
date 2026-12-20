import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { exposePerf, recordRender } from "./perf";

/**
 * Samples the renderer counters. A frame callback runs before that frame renders, so it reads the
 * previous frame's draw calls, which is what the probe reports.
 */
export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the window.__lwPerf probe while mounted
  useEffect(() => exposePerf(), []);
  useFrame(() => recordRender(gl.info));
  return null;
}
