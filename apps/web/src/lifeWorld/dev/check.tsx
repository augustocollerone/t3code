import "../../i18n/initializeI18n";
import "@fontsource-variable/inter";
import "../../index.css";
import { GTProvider, setLocale, useGT } from "gt-react";
import { MessageSquareIcon } from "lucide-react";
import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { SUPPORTED_LOCALES } from "../../i18n/locales";
import type { WorldBrief } from "../brief/types";
import { buildDemoBrief } from "../demo/demoBrief";
import { resolveOnePager } from "../feed/onePagerSource";
import { AgentPaneView, OnePagerUnavailable, type AgentPaneProps } from "../host/AgentPane";
import { CalmWorld, type CalmLocation } from "../host/CalmWorld";

const PdfViewer = lazy(() => import("../../components/files/PdfViewer"));

/**
 * Calm Life World without a T3 backend:
 * `life-world-check.html?agents=16&view=initiatives&initiative=billing&agent=<key>&tab=pdf&locale=es
 * &theme=light&seen=1000`.
 */
const params = new URLSearchParams(location.search);
document.documentElement.classList.toggle("dark", params.get("theme") !== "light");
const agentCount = Number(params.get("agents") ?? 16);
const locale = SUPPORTED_LOCALES.find((option) => params.get("locale") === option);

function readLocation(): CalmLocation {
  const search = new URLSearchParams(window.location.search);
  return {
    view: search.get("view") === "initiatives" ? "initiatives" : "queue",
    initiative: search.get("initiative") ?? undefined,
    agent: search.get("agent") ?? undefined,
  };
}

function writeLocation(next: CalmLocation, replace: boolean) {
  const search = new URLSearchParams(window.location.search);
  for (const key of ["view", "initiative", "agent"] as const) search.delete(key);
  if (next.view === "initiatives") search.set("view", "initiatives");
  if (next.view === "initiatives" && next.initiative) search.set("initiative", next.initiative);
  if (next.agent) search.set("agent", next.agent);
  const url = `${window.location.pathname}?${search}`;
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
}

function PlaceholderChat() {
  const gt = useGT();
  return (
    <div className="m-auto grid max-w-sm justify-items-center gap-3 px-6 text-center text-muted-foreground">
      <MessageSquareIcon className="size-8" aria-hidden />
      <p role="status">{gt`The native chat appears here.`}</p>
    </div>
  );
}

function DemoPane(props: AgentPaneProps) {
  return (
    <AgentPaneView
      {...props}
      chat={<PlaceholderChat />}
      renderPdf={(onePager) => {
        const source = resolveOnePager(onePager, props.agent.ref);
        if (source.kind !== "demo")
          return (
            <OnePagerUnavailable
              onePager={onePager}
              reason={source.kind === "unavailable" ? source.reason : "unsupported"}
              onOpenThread={props.onOpenThread}
            />
          );
        return (
          <Suspense fallback={null}>
            <PdfViewer src={source.url} title={onePager.name} />
          </Suspense>
        );
      }}
    />
  );
}

const extraNames = ["Garden irrigation", "Tax filing 2026", "Home network", "Reading list"];

/** `extra=<n>` adds n small initiatives that reuse demo agents, to show "+N more". */
function withExtraInitiatives(brief: WorldBrief, extra: number): WorldBrief {
  const added = extraNames.slice(0, extra).map((name, index) => {
    const agents = brief.queue.slice(-1 - index, brief.queue.length - index);
    return {
      id: `project:demo:extra-${index}`,
      name,
      source: "project" as const,
      agentKeys: agents.map((agent) => agent.key),
      counts: { waiting: 0, working: 0, idle: agents.length },
      hasOnePager: false,
      updatedAt: agents[0]?.since ?? new Date(0).toISOString(),
    };
  });
  return { ...brief, initiatives: [...brief.initiatives, ...added] };
}

/** `seen=<ms>`: review agents turn idle after a delay, the way T3 marks a shown thread seen. */
function markReviewsSeen(brief: WorldBrief): WorldBrief {
  return {
    ...brief,
    queue: brief.queue.map((agent) =>
      agent.need === "review" ? { ...agent, need: null, status: "idle" as const } : agent,
    ),
  };
}

function Harness() {
  const [brief, setBrief] = useState(() =>
    withExtraInitiatives(buildDemoBrief(agentCount), Number(params.get("extra") ?? 0)),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- stands in for the live feed changing under the page
  useEffect(() => {
    const delay = params.get("seen");
    if (delay === null) return;
    const timer = setTimeout(() => setBrief(markReviewsSeen), Number(delay));
    return () => clearTimeout(timer);
  }, []);
  const [where, setWhere] = useState(readLocation);
  return (
    <CalmWorld
      brief={brief}
      location={where}
      onNavigate={(next, replace) => {
        writeLocation(next, replace);
        setWhere(next);
      }}
      Pane={DemoPane}
      onOpenThread={() => {}}
      initialTab={params.get("tab") === "pdf" ? "pdf" : undefined}
    />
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
