import { useGT } from "gt-react";
import { ArrowRightIcon, Building2Icon, GripVerticalIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

import { isCommandPaletteOpen } from "~/commandPaletteBus";
import { RenderErrorBoundary } from "~/components/RenderErrorBoundary";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import type { ChatComposerHandle } from "~/components/chat/ChatComposer";
import { ESCAPE_LAYER_SELECTOR } from "~/components/chat/composerFocusRedirect";
import { Button } from "~/components/ui/button";
import { Kbd } from "~/components/ui/kbd";
import { SidebarInset, useSidebar } from "~/components/ui/sidebar";
import { isContextMenuOpen } from "~/contextMenuFallback";
import { isElectron } from "~/env";
import { useResizeDrag } from "~/hooks/useResizeDrag";
import { buildDemoModel } from "../demo/demoModel";
import { useWorldModel } from "../feed/useWorldModel";
import type { FocusTarget, WorldModel } from "../model";
import { FocusPane } from "./FocusPane";
import { useInputOwnership } from "../scene/hud/HintBar";

const WorldScene = lazy(() => import("../scene/WorldScene"));
const WIDTH_KEY = "lifeWorld.chatWidth";
const RESTORE_SIDEBAR = "lifeWorld.restoreSidebar";
const MIN_WIDTH = 420;

function readWidth() {
  try {
    const width = Number(localStorage.getItem(WIDTH_KEY));
    if (Number.isFinite(width) && width >= MIN_WIDTH) return width;
  } catch {}
  return "38%";
}

function ResizablePane({ children }: { children: ReactNode }) {
  const gt = useGT();
  const [width, setWidth] = useState(readWidth);
  const commit = (value: number) => {
    setWidth(value);
    try {
      localStorage.setItem(WIDTH_KEY, String(value));
    } catch {}
  };
  const { ref: handleRef, ...resize } = useResizeDrag<HTMLButtonElement>((event) => {
    const pane = event.currentTarget.parentElement;
    if (!pane?.parentElement) return null;
    return {
      width: pane.getBoundingClientRect().width,
      edge: "left",
      bounds: { min: MIN_WIDTH, max: pane.parentElement.clientWidth * 0.72 },
      resize(next) {
        pane.style.width = `${next}px`;
        return next;
      },
      finish: commit,
    };
  });
  return (
    <div
      className="relative flex min-h-0 min-w-[min(420px,100%)] max-w-[72%] shrink-0 flex-col border-l border-border bg-background max-sm:h-[55%] max-sm:min-w-full max-sm:border-t max-sm:border-l-0"
      style={{ width }}
    >
      <button
        type="button"
        aria-label={gt`Resize chat pane`}
        className="absolute inset-y-0 -left-1.5 z-10 flex w-3 touch-none cursor-col-resize items-center justify-center text-info-foreground hover:bg-info/25 focus-visible:bg-info/30 max-sm:hidden"
        ref={handleRef}
        onPointerDown={resize.onPointerDown}
        onPointerMove={resize.onPointerMove}
        onPointerUp={resize.onPointerUp}
        onPointerCancel={resize.onPointerCancel}
        onLostPointerCapture={resize.onLostPointerCapture}
        onDoubleClick={() => {
          setWidth("38%");
          try {
            localStorage.removeItem(WIDTH_KEY);
          } catch {}
        }}
        onKeyDown={(event) => {
          const pane = event.currentTarget.parentElement;
          if (!pane?.parentElement || (event.key !== "ArrowLeft" && event.key !== "ArrowRight"))
            return;
          event.preventDefault();
          const next = pane.clientWidth + (event.key === "ArrowLeft" ? 32 : -32);
          commit(Math.max(MIN_WIDTH, Math.min(next, pane.parentElement.clientWidth * 0.72)));
        }}
      >
        <GripVerticalIcon className="shrink-0 bg-background" />
      </button>
      {children}
    </div>
  );
}

export function WorldPage({ demo }: { demo: number | undefined }) {
  const { open, isMobile, setOpen } = useSidebar();
  const [restore] = useState(() => {
    if (open && !isMobile) return true;
    try {
      return sessionStorage.getItem(RESTORE_SIDEBAR) === "1";
    } catch {
      return false;
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- temporarily collapse the app sidebar for the full visit
  useEffect(() => {
    if (!restore) return;
    try {
      sessionStorage.setItem(RESTORE_SIDEBAR, "1");
    } catch {}
    setOpen(false);
    return () => {
      setOpen(true);
      try {
        sessionStorage.removeItem(RESTORE_SIDEBAR);
      } catch {}
    };
  }, [restore, setOpen]);
  return demo === undefined ? (
    <LiveWorld />
  ) : (
    <World key={demo} model={buildDemoModel(demo)} connected />
  );
}

function LiveWorld() {
  const { model, connected } = useWorldModel();
  return <World model={model} connected={connected} />;
}

function World({ model, connected }: { model: WorldModel; connected: boolean }) {
  const gt = useGT();
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [chatActive, setChatActive] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLElement>(null);
  const composer = useRef<ChatComposerHandle>(null);
  const activateWorld = () => {
    setChatActive(false);
    const world = scene.current?.querySelector<HTMLElement>('[data-lw~="root"]');
    world?.focus({ preventScroll: true });
  };
  const activateChat = () => {
    if (!pane.current) return;
    setChatActive(true);
    const member = pane.current.querySelector<HTMLElement>("[data-room-member]");
    (member ?? pane.current).focus({ preventScroll: true });
    composer.current?.focusAtEnd();
  };
  const select = (target: FocusTarget | null) => {
    setFocus(target);
    if (!target) activateWorld();
    else if (chatActive) pane.current?.focus({ preventScroll: true });
  };
  const empty = model.buildings.every((building) => !building.agents.length);
  const hint = !connected
    ? gt`No connected environment`
    : empty
      ? gt`No active threads found.`
      : !model.groupsEnabled
        ? gt`Enable Thread groups in Labs to use meeting rooms.`
        : null;
  const worldLabel = gt`Life World`;
  const ownership = useInputOwnership(chatActive);
  const paneLabel = focus?.kind === "group" ? gt`Meeting room` : gt`Chat`;
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <WorkspacePageHeader electron={isElectron} className="gap-2 border-b border-border">
        <Building2Icon className="size-5 shrink-0 text-info-foreground" />
        <h1 className="shrink-0 font-semibold tracking-tight 2xl:text-lg">{worldLabel}</h1>
        {hint && (
          <span role="status" className="truncate text-sm text-muted-foreground 2xl:text-base">
            {hint}
          </span>
        )}
        {focus && (
          <div className="ms-auto">
            <Button size="lg" variant="outline" onClick={chatActive ? activateWorld : activateChat}>
              <span className={chatActive ? "text-warning-foreground" : "text-info-foreground"}>
                {ownership}
              </span>
              <Kbd variant="tv">{chatActive ? "Esc" : "Tab"}</Kbd>
              <ArrowRightIcon />
              <span>{chatActive ? gt`Return to world` : gt`Give chat input`}</span>
            </Button>
          </div>
        )}
      </WorkspacePageHeader>
      <div className="relative flex min-h-0 min-w-0 flex-1 max-sm:flex-col">
        <div
          ref={scene}
          className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-black text-white outline-none"
          onPointerDownCapture={() => {
            if (chatActive) activateWorld();
          }}
        >
          <RenderErrorBoundary
            fallback={<p role="alert" className="p-6">{gt`Could not load Life World.`}</p>}
          >
            <Suspense fallback={<p role="status" className="p-6">{gt`Loading…`}</p>}>
              <WorldScene
                model={model}
                focus={focus}
                onFocus={select}
                inputActive={!chatActive}
                onRequestChatInput={activateChat}
                onRequestWorldInput={activateWorld}
              />
            </Suspense>
          </RenderErrorBoundary>
        </div>
        {focus && (
          <ResizablePane>
            <aside
              ref={pane}
              tabIndex={-1}
              data-side-chat-pane=""
              data-lw="theme"
              aria-label={paneLabel}
              className="relative flex min-h-0 flex-1 flex-col overflow-hidden outline-none"
              data-input-active={chatActive || undefined}
              onFocusCapture={() => setChatActive(true)}
              onPointerDownCapture={() => setChatActive(true)}
              onClick={(event) => {
                const doc = event.currentTarget.ownerDocument;
                if (doc.activeElement === doc.body && doc.getSelection()?.isCollapsed)
                  activateChat();
              }}
              onKeyDown={(event) => {
                if (
                  event.key !== "Escape" ||
                  event.defaultPrevented ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229 ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey ||
                  composer.current?.isModelPickerOpen() ||
                  isCommandPaletteOpen() ||
                  isContextMenuOpen() ||
                  event.currentTarget.ownerDocument.querySelector(ESCAPE_LAYER_SELECTOR)
                )
                  return;
                event.preventDefault();
                event.stopPropagation();
                activateWorld();
              }}
            >
              <FocusPane model={model} target={focus} composer={composer} onFocus={select} />
            </aside>
          </ResizablePane>
        )}
      </div>
    </SidebarInset>
  );
}
