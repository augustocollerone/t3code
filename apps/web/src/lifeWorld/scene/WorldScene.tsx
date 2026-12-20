import { useGT } from "gt-react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { WorldSceneProps } from "../model";
import { cityLayout } from "./city/cityLayout";
import type { CityLayout } from "./city/cityLayout";
import { CityWorld } from "./city/CityWorld";
import { Hud } from "./hud/Hud";
import { TargetProjector } from "./hud/TargetArrow";
import type { InputActions } from "./input/bindings";
import { InputSystem } from "./input/InputSystem";
import { perfFlag } from "./perf/perf";
import { PerfProbe } from "./perf/PerfProbe";
import { SceneContext, useScene } from "./state/context";
import type { SceneHandles } from "./state/context";
import { createRuntime } from "./state/runtime";
import { createSceneStore } from "./state/store";
import type { InitialView } from "./state/store";
import "./world.css";

const layouts = new Map<string, CityLayout>();

/** One layout per ordered id list, so a status update never rebuilds the ground. */
function layoutFor(ids: ReadonlyArray<string>): CityLayout {
  const key = ids.join("\n");
  let layout = layouts.get(key);
  if (!layout) {
    layout = cityLayout(ids);
    layouts.set(key, layout);
  }
  return layout;
}

/** False while the pane is scrolled away or the document is hidden. */
function usePaneVisible(ref: RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows IntersectionObserver and page visibility to pause the WebGL loop
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let inView = true;
    const update = () => setVisible(inView && document.visibilityState === "visible");
    const io = new IntersectionObserver((entries) => {
      inView = entries.at(-1)?.isIntersecting ?? inView;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref]);
  return visible;
}

const hasSize = (el: HTMLElement | null) => !!el && el.clientWidth > 0 && el.clientHeight > 0;

/**
 * Runs the render loop only while the pane is visible and has a size. R3F keeps its last size when
 * the pane collapses to zero, so the frame callback checks the container and a slow timer brings
 * the loop back once it has a size again.
 */
function LoopControl({ visible }: { visible: boolean }) {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const container = useThree((s) => s.gl.domElement.parentElement);
  const [sized, setSized] = useState(true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- switches the R3F frame loop, which lives outside React
  useEffect(
    () => setFrameloop(visible && sized ? "always" : "never"),
    [setFrameloop, visible, sized],
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- while the loop is paused for a collapsed pane, a timer watches the container size
  useEffect(() => {
    if (sized) return;
    const timer = setInterval(() => {
      if (hasSize(container)) setSized(true);
    }, 250);
    return () => clearInterval(timer);
  }, [sized, container]);
  useFrame(() => {
    if (!hasSize(container)) setSized(false);
  });
  return null;
}

function SceneCanvas({
  visible,
  perf,
  arrow,
  actions,
}: {
  visible: boolean;
  perf: boolean;
  arrow: RefObject<HTMLDivElement | null>;
  actions: InputActions;
}) {
  const model = useScene((s) => s.model);
  const layout = layoutFor(model.buildings.map(({ id }) => id));
  return (
    <Canvas
      data-lw="canvas"
      dpr={[1, 1.5]}
      shadows="percentage"
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 45, 40], fov: 40, near: 0.5, far: 600 }}
    >
      <LoopControl visible={visible} />
      <InputSystem actions={actions} />
      <CityWorld model={model} layout={layout} />
      <TargetProjector layout={layout} arrow={arrow} />
      {perf && <PerfProbe />}
    </Canvas>
  );
}

export interface WorldSceneDevProps {
  /** Dev harness only: start inside this building and floor. Read once on mount. */
  readonly initialView?: InitialView;
  readonly onRequestWorldInput?: () => void;
}

/**
 * The Life World 3D scene. Fills its parent (a resizable pane), owns a scene-local store, and
 * pauses its render loop while the pane is not visible.
 */
export default function WorldScene(props: WorldSceneProps & WorldSceneDevProps) {
  const {
    model,
    focus,
    onFocus,
    inputActive,
    onRequestChatInput,
    onRequestWorldInput,
    initialView,
  } = props;
  const gt = useGT();
  const [legendOpen, setLegendOpen] = useState(false);
  const toggleLegend = () => setLegendOpen((open) => !open);
  const arrow = useRef<HTMLDivElement>(null);
  const [handles] = useState<SceneHandles>(() => ({
    store: createSceneStore(
      model,
      { focus, onFocus, inputActive, onRequestChatInput },
      initialView,
    ),
    runtime: createRuntime(),
  }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the scene store, read by frame callbacks and input listeners outside React, in step with the model prop
  useLayoutEffect(() => handles.store.getState().setModel(model), [handles, model]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the host's focus, callbacks and input ownership to the scene store; a new focus frames its target
  useLayoutEffect(
    () => handles.store.getState().setHost({ focus, onFocus, inputActive, onRequestChatInput }),
    [handles, focus, onFocus, inputActive, onRequestChatInput],
  );
  const root = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves DOM focus to the world when it gains input
  useLayoutEffect(() => {
    if (inputActive) root.current?.focus({ preventScroll: true });
  }, [inputActive]);
  const visible = usePaneVisible(root);
  const [perf] = useState(perfFlag);
  return (
    <div
      ref={root}
      data-lw="root"
      data-input-active={inputActive || undefined}
      tabIndex={0}
      role="region"
      aria-label={gt`Life World scene`}
      onPointerDown={(event) => {
        if (event.target instanceof HTMLCanvasElement)
          event.currentTarget.focus({ preventScroll: true });
      }}
    >
      <SceneContext.Provider value={handles}>
        <SceneCanvas
          visible={visible}
          perf={perf}
          arrow={arrow}
          actions={{ legendOpen, toggleLegend, returnToWorld: () => onRequestWorldInput?.() }}
        />
        <Hud arrow={arrow} legendOpen={legendOpen} onLegend={toggleLegend} />
      </SceneContext.Provider>
    </div>
  );
}
