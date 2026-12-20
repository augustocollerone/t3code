import "../../i18n/initializeI18n";
import "@fontsource-variable/inter";
import "../../index.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GTProvider } from "gt-react";
import { buildDemoModel } from "../demo/demoModel";
import type { FocusTarget, WorldModel } from "../model";
import WorldScene from "../scene/WorldScene";

/**
 * Dev harness for the scene without a T3 backend: `life-world-check.html?agents=40&building=office
 * &floor=1&select=demo:office-3&perf=1`. Tab hands input to a pretend chat pane; Escape returns it.
 */
const params = new URLSearchParams(location.search);
const agentCount = Number(params.get("agents") ?? 15);
const building = params.get("building") ?? undefined;
const floor = params.has("floor") ? Number(params.get("floor")) : undefined;
const select = params.get("select");

function initialFocus(model: WorldModel): FocusTarget | null {
  if (!select) return null;
  for (const b of model.buildings) {
    const agent = b.agents.find((a) => a.key === select);
    if (agent) return { kind: "agent", key: agent.key, ref: agent.ref };
  }
  return null;
}

const startModel = buildDemoModel(agentCount);

function Harness() {
  const [model] = useState(startModel);
  const [focus, setFocus] = useState<FocusTarget | null>(() => initialFocus(startModel));
  const [inputActive, setInputActive] = useState(true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window key listener standing in for the chat pane's Escape
  useEffect(() => {
    if (inputActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInputActive(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inputActive]);
  return (
    <div className="relative h-full w-full">
      <WorldScene
        model={model}
        focus={focus}
        onFocus={setFocus}
        inputActive={inputActive}
        onRequestChatInput={() => setInputActive(false)}
        initialView={
          building === undefined
            ? {}
            : { buildingId: building, ...(floor === undefined ? {} : { floor }) }
        }
      />
      <pre
        className="pointer-events-none absolute top-16 right-2 m-0 font-mono text-2xs text-white/60"
        data-testid="lw-focus"
      >
        {JSON.stringify({
          focus: focus && (focus.kind === "group" ? focus.groupId : focus.key),
          inputActive,
        })}
      </pre>
    </div>
  );
}

const root = document.getElementById("life-world-check");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <GTProvider>
        <Harness />
      </GTProvider>
    </StrictMode>,
  );
}
