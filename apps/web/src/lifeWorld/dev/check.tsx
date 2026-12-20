import "../../i18n/initializeI18n";
import "@fontsource-variable/inter";
import "../../index.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GTProvider, setLocale } from "gt-react";
import { SUPPORTED_LOCALES } from "../../i18n/locales";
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
const debug = params.has("debug");
const locale = SUPPORTED_LOCALES.find((option) => params.get("locale") === option);

function initialFocus(model: WorldModel): FocusTarget | null {
  if (!select) return null;
  for (const b of model.buildings) {
    const agent = b.agents.find((a) => a.key === select);
    if (agent) return { kind: "agent", key: agent.key, ref: agent.ref };
  }
  return null;
}

const bigGroup = Number(params.get("bigGroup") ?? 0);

/** `bigGroup=<n>`: the office's first n agents form one group, so n > 14 splits into linked rooms. */
function withBigGroup(model: WorldModel, size: number): WorldModel {
  const buildings = model.buildings.map((b) => {
    if (b.id !== "office") return b;
    const agents = b.agents.map((a, i) => ({ ...a, groupId: i < size ? "office-big" : null }));
    const memberKeys = agents.filter((a) => a.groupId).map((a) => a.key);
    return {
      ...b,
      agents,
      groups: [{ id: "office-big", name: "Release train", icon: null, memberKeys }],
    };
  });
  return { ...model, buildings };
}

const startModel =
  bigGroup > 1 ? withBigGroup(buildDemoModel(agentCount), bigGroup) : buildDemoModel(agentCount);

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
        onRequestWorldInput={() => setInputActive(true)}
        initialView={
          building === undefined
            ? {}
            : { buildingId: building, ...(floor === undefined ? {} : { floor }) }
        }
      />
      <pre
        hidden={!debug}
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

function mountHarness() {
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
}

if (locale) void setLocale(locale).then(mountHarness);
else mountHarness();
