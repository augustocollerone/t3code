import { threadKey } from "@t3tools/client-runtime/state/entities";
import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { BotIcon } from "lucide-react";
import {
  lazy,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import { isCommandPaletteOpen } from "~/commandPaletteBus";
import ChatView from "~/components/ChatView";
import { PoppedOutThreadState } from "~/components/ThreadPopoutHost";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import type { ChatComposerHandle } from "~/components/chat/ChatComposer";
import { ESCAPE_LAYER_SELECTOR } from "~/components/chat/composerFocusRedirect";
import { AttachmentFilePreview } from "~/components/files/AttachmentFilePreview";
import { FileSurfaceLoading } from "~/components/files/fileSurfaceChrome";
import { SidebarInset, useSidebar } from "~/components/ui/sidebar";
import { ComposerHandleContext, type ComposerHandleRef } from "~/composerHandleContext";
import { isContextMenuOpen } from "~/contextMenuFallback";
import { isElectron } from "~/env";
import { useHiddenThreadKeys, useProject, useQuietThreadShell } from "~/state/entities";
import { useEnvironmentShellHasSnapshot } from "~/state/shell";
import { useThreadPopout } from "~/threadPopoutStore";
import { buildThreadRouteParams } from "~/threadRoutes";
import type { AgentBrief, OnePager, WorldBrief } from "../brief/types";
import { buildDemoBrief } from "../demo/demoBrief";
import { resolveOnePager } from "../feed/onePagerSource";
import { useLiveSummary } from "../feed/useLiveSummary";
import { useThreadOnePagers } from "../feed/useThreadOnePagers";
import { useWorldBrief } from "../feed/useWorldBrief";
import type { ThreadRef } from "../model";
import {
  AgentPaneView,
  OnePagerUnavailable,
  type AgentPaneProps,
  type DetailProps,
} from "./AgentPane";
import { mergeOnePagers } from "./calmLogic";
import { CalmWorld, type CalmLocation } from "./CalmWorld";

const PdfViewer = lazy(() => import("~/components/files/PdfViewer"));
const RESTORE_SIDEBAR = "lifeWorld.restoreSidebar";

export interface WorldSearch {
  readonly demo?: number;
  readonly view?: "initiatives";
  readonly initiative?: string;
  readonly agent?: string;
}

function scoped(ref: ThreadRef): ScopedThreadRef {
  return {
    environmentId: EnvironmentId.make(ref.environmentId),
    threadId: ThreadId.make(ref.threadId),
  };
}

/** Escape and page keys stay with any T3 popup, palette or menu that is open. */
function nativeLayerOpen(composer: ComposerHandleRef | null) {
  return (
    composer?.current?.isModelPickerOpen() === true ||
    isCommandPaletteOpen() ||
    isContextMenuOpen() ||
    document.querySelector(ESCAPE_LAYER_SELECTOR) !== null
  );
}

export function WorldPage({ search }: { search: WorldSearch }) {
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
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      {search.demo === undefined ? (
        <LiveWorld search={search} />
      ) : (
        <World key={search.demo} brief={buildDemoBrief(search.demo)} search={search} />
      )}
    </SidebarInset>
  );
}

function LiveWorld({ search }: { search: WorldSearch }) {
  return <World brief={useWorldBrief()} search={search} />;
}

function PageHeader(props: ComponentPropsWithoutRef<"header">) {
  return <WorkspacePageHeader electron={isElectron} {...props} />;
}

function World({ brief, search }: { brief: WorldBrief; search: WorldSearch }) {
  const navigate = useNavigate();
  const composer = useRef<ChatComposerHandle>(null);
  const location: CalmLocation = {
    view: search.view ?? "queue",
    initiative: search.initiative,
    agent: search.agent,
  };
  const onNavigate = (next: CalmLocation, replace: boolean) =>
    void navigate({
      to: "/world",
      replace,
      search: {
        ...(search.demo === undefined ? {} : { demo: search.demo }),
        ...(next.view === "initiatives" ? { view: "initiatives" as const } : {}),
        ...(next.view === "initiatives" && next.initiative ? { initiative: next.initiative } : {}),
        ...(next.agent ? { agent: next.agent } : {}),
      },
    });
  const openThread = (agent: AgentBrief) => {
    if (agent.ref.environmentId === "demo") return;
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scoped(agent.ref)),
    });
  };
  return (
    <ComposerHandleContext value={composer}>
      <CalmWorld
        brief={brief}
        location={location}
        onNavigate={onNavigate}
        Pane={LivePane}
        Detail={LiveDetail}
        onOpenThread={openThread}
        Header={PageHeader}
        keyboardHeld={() => nativeLayerOpen(composer)}
      />
    </ComposerHandleContext>
  );
}

function LiveDetail({ agent, children }: DetailProps) {
  const summary = useLiveSummary(agent);
  const older = useThreadOnePagers(agent.ref.environmentId === "demo" ? null : agent.ref);
  return children({ summary, onePagers: mergeOnePagers(agent.onePagers, older) });
}

function LivePane(props: AgentPaneProps) {
  const composer = use(ComposerHandleContext);
  const renderPdf = (onePager: OnePager) => (
    <LivePdf onePager={onePager} agent={props.agent} onOpenThread={props.onOpenThread} />
  );
  const chat =
    props.agent.ref.environmentId === "demo" ? (
      <DemoChat />
    ) : (
      <LiveThread threadRef={scoped(props.agent.ref)} onOpenFull={props.onOpenThread} />
    );
  return (
    <AgentPaneView
      {...props}
      chat={chat}
      renderPdf={renderPdf}
      holdsEscape={() => nativeLayerOpen(composer)}
    />
  );
}

function DemoChat() {
  const gt = useGT();
  return (
    <div className="m-auto grid max-w-sm justify-items-center gap-3 px-6 text-center">
      <BotIcon className="size-8 text-muted-foreground" aria-hidden />
      <h3 className="text-lg font-semibold">{gt`Demo agent`}</h3>
      <p role="status" className="text-muted-foreground">
        {gt`Demo agents have no chat. Open Life World without demo mode to chat with a live agent.`}
      </p>
    </div>
  );
}

function LivePdf({
  onePager,
  agent,
  onOpenThread,
}: {
  onePager: OnePager;
  agent: AgentBrief;
  onOpenThread: () => void;
}) {
  const demo = agent.ref.environmentId === "demo";
  const shell = useQuietThreadShell(demo ? null : scoped(agent.ref));
  const project = useProject(
    shell ? { environmentId: shell.environmentId, projectId: shell.projectId } : null,
  );
  const source = resolveOnePager(onePager, agent.ref, {
    workspaceRoot: shell?.worktreePath ?? project?.workspaceRoot ?? null,
  });
  switch (source.kind) {
    case "unavailable":
      return (
        <OnePagerUnavailable
          onePager={onePager}
          reason={source.reason}
          onOpenThread={onOpenThread}
        />
      );
    case "demo":
    case "url":
      return (
        <Suspense fallback={<FileSurfaceLoading />}>
          <PdfViewer
            key={source.url}
            src={source.url}
            title={onePager.name}
            positionKey={source.url}
          />
        </Suspense>
      );
    case "attachment":
      return (
        <AttachmentFilePreview
          key={source.attachmentId}
          name={onePager.name}
          mimeType="application/pdf"
          sizeBytes={source.sizeBytes}
          asset={{
            environmentId: EnvironmentId.make(source.environmentId),
            attachmentId: source.attachmentId,
          }}
          threadRef={scoped(agent.ref)}
        />
      );
    case "workspace-file":
      return (
        <AttachmentFilePreview
          key={source.path}
          name={onePager.name}
          mimeType="application/pdf"
          sizeBytes={0}
          asset={{
            environmentId: EnvironmentId.make(source.environmentId),
            resource: {
              _tag: "media-file",
              threadId: ThreadId.make(source.threadId),
              path: source.path,
            },
          }}
          threadRef={scoped(agent.ref)}
        />
      );
  }
}

function LiveThread({
  threadRef,
  onOpenFull,
}: {
  threadRef: ScopedThreadRef;
  onOpenFull: () => void;
}) {
  const gt = useGT();
  const hidden = useHiddenThreadKeys().has(threadKey(threadRef));
  const shell = useQuietThreadShell(hidden ? null : threadRef);
  const snapshotLoaded = useEnvironmentShellHasSnapshot(threadRef.environmentId);
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  const panel = { hostRef: threadRef, openToolDiff: onOpenFull, runShellCommand: onOpenFull };
  if (poppedOut && !hidden) return <PoppedOutThreadState threadRef={threadRef} />;
  if (!shell || shell.deletedAt)
    return (
      <p className="p-4 text-muted-foreground" role="status">
        {snapshotLoaded ? gt`This thread is no longer there.` : gt`Loading the thread…`}
      </p>
    );
  return (
    <BackgroundThreadContext value>
      <ChatView
        environmentId={threadRef.environmentId}
        threadId={threadRef.threadId}
        routeKind="server"
        embedded={panel}
      />
    </BackgroundThreadContext>
  );
}
