import { useAtomValue } from "@effect/atom-react";
import { threadKey } from "@t3tools/client-runtime/state/entities";
import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  ArrowLeftIcon,
  BotIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import ChatView from "~/components/ChatView";
import { sidebarProviderEntriesAtom } from "~/components/Sidebar";
import { PoppedOutThreadState } from "~/components/ThreadPopoutHost";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { ComposerHandleContext, type ComposerHandleRef } from "~/composerHandleContext";
import { useHiddenThreadKeys, useQuietThreadShell } from "~/state/entities";
import { useEnvironmentShellHasSnapshot } from "~/state/shell";
import { useThreadPopout } from "~/threadPopoutStore";
import { buildThreadRouteParams } from "~/threadRoutes";
import { agentModel } from "../feed/company";
import type {
  AgentStatus,
  FocusTarget,
  WorldAgent,
  WorldAgentModel,
  WorldModel,
  WorldPet,
} from "../model";
import { CompanyBadge } from "./CompanyBadge";

function StatusLight({ status }: { status: AgentStatus }) {
  const gt = useGT();
  const states = {
    working: [gt`Working`, "bg-success"],
    needs_review: [gt`Needs review`, "bg-warning"],
    blocked: [gt`Blocked`, "bg-error"],
    idle: [gt`Idle`, "bg-muted-foreground"],
  } as const;
  const [label, color] = states[status];
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <span
          role="img"
          aria-label={label}
          className={`size-3 shrink-0 rounded-full ring-1 ring-foreground/25 2xl:size-4 ${color}`}
        />
      }
    />
  );
}

function ModelLine({ model, count }: { model: WorldAgentModel; count: number }) {
  const gt = useGT();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-sm 2xl:text-lg">
      <CompanyBadge company={model.company} />
      <span className="truncate">{model.label}</span>
      {model.harness && <span className="truncate text-muted-foreground">{model.harness}</span>}
      {count > 0 && (
        <span className="inline-flex items-center gap-1 text-info-foreground">
          <BotIcon className="size-4" />
          <span className="sr-only">{gt`Subagents`}</span>×{count}
        </span>
      )}
    </div>
  );
}

function PaneHeader({
  children,
  close,
  openFull,
}: {
  children: ReactNode;
  close: () => void;
  openFull?: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <header className="flex shrink-0 items-start gap-2 border-b border-info/35 bg-info/5 p-3 2xl:p-4">
      <div className="min-w-0 flex-1 space-y-1.5">{children}</div>
      {openFull && (
        <SharedTooltipTrigger
          label={gt`Open full thread`}
          render={
            <Button
              variant="ghost"
              size="icon-xl"
              aria-label={gt`Open full thread`}
              onClick={openFull}
            >
              <ExternalLinkIcon />
            </Button>
          }
        />
      )}
      <SharedTooltipTrigger
        label={gt`Close`}
        render={
          <Button variant="ghost" size="icon-xl" aria-label={gt`Close`} onClick={close}>
            <XIcon />
          </Button>
        }
      />
    </header>
  );
}

interface PaneProps {
  model: WorldModel;
  target: FocusTarget;
  onFocus: (target: FocusTarget | null) => void;
  composer: ComposerHandleRef;
}

function agentTarget({ key, ref }: WorldAgent): FocusTarget {
  return { kind: "agent", key, ref };
}

export function FocusPane({ model, target, onFocus, composer }: PaneProps) {
  const gt = useGT();
  const close = () => onFocus(null);
  const agents = model.buildings.flatMap((building) => building.agents);
  const rooms = model.buildings.flatMap((building) => building.groups);
  if (target.kind === "group") {
    const room = rooms.find((group) => group.id === target.groupId);
    return (
      <>
        <PaneHeader close={close}>
          <h2 className="flex items-center gap-2 text-lg font-semibold 2xl:text-2xl">
            <UsersIcon className="size-5 shrink-0" />
            <span className="truncate">{room?.name ?? gt`Meeting room`}</span>
          </h2>
        </PaneHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {room ? (
            agents
              .filter((agent) => agent.groupId === room.id)
              .map((agent) => (
                <button
                  key={agent.key}
                  type="button"
                  data-room-member=""
                  onClick={() => onFocus(agentTarget(agent))}
                  className="flex w-full items-center gap-3 border-b px-4 py-3 text-left hover:bg-info/10 focus-visible:bg-info/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info 2xl:py-5"
                >
                  <StatusLight status={agent.status} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate text-base font-medium 2xl:text-xl">{agent.title}</div>
                    <ModelLine model={agent.model} count={agent.petCount} />
                  </div>
                  <ChevronRightIcon className="size-5 text-muted-foreground" />
                </button>
              ))
          ) : (
            <p role="status" className="p-4">{gt`This meeting has ended.`}</p>
          )}
        </div>
      </>
    );
  }
  const parent = agents.find(
    (agent) => agent.key === (target.kind === "pet" ? target.parentKey : target.key),
  );
  const selected =
    target.kind === "pet" ? parent?.pets.find((pet) => pet.key === target.key) : parent;
  const groupName = rooms.find((room) => room.id === parent?.groupId)?.name;
  const breadcrumb =
    target.kind === "pet" && parent ? (
      <Button size="sm" variant="ghost-muted" onClick={() => onFocus(agentTarget(parent))}>
        <ArrowLeftIcon />
        <span className="max-w-48 truncate">{parent.title}</span>
      </Button>
    ) : null;
  const header = (petModel?: WorldAgentModel) => (
    <>
      {breadcrumb}
      <h2 className="flex items-center gap-2 text-lg font-semibold 2xl:text-2xl">
        {selected && <StatusLight status={selected.status} />}
        <span className="truncate">{selected?.title ?? gt`Thread`}</span>
      </h2>
      {selected && <SelectionModel selected={selected} petModel={petModel} />}
      {groupName && (
        <p className="truncate text-sm text-muted-foreground 2xl:text-base">{groupName}</p>
      )}
    </>
  );
  if (target.ref.environmentId === "demo") {
    return (
      <>
        <PaneHeader close={close}>{header()}</PaneHeader>
        <p role="status" className="m-auto flex items-center gap-2 text-lg text-muted-foreground">
          <BotIcon />
          {gt`Demo agent`}
        </p>
      </>
    );
  }
  const threadRef = {
    environmentId: EnvironmentId.make(target.ref.environmentId),
    threadId: ThreadId.make(target.ref.threadId),
  };
  return (
    <LiveThread
      key={target.key}
      threadRef={threadRef}
      pet={target.kind === "pet"}
      header={header}
      close={close}
      composer={composer}
    />
  );
}

function SelectionModel({
  selected,
  petModel,
}: {
  selected: WorldAgent | WorldPet;
  petModel: WorldAgentModel | undefined;
}) {
  if ("model" in selected) return <ModelLine model={selected.model} count={selected.petCount} />;
  return petModel ? (
    <ModelLine model={petModel} count={0} />
  ) : (
    <CompanyBadge company={selected.company} />
  );
}

function LiveThread({
  threadRef,
  pet,
  header,
  close,
  composer,
}: {
  threadRef: ScopedThreadRef;
  pet: boolean;
  header: (petModel?: WorldAgentModel) => ReactNode;
  close: () => void;
  composer: ComposerHandleRef;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const hidden = useHiddenThreadKeys().has(threadKey(threadRef));
  const shell = useQuietThreadShell(hidden ? null : threadRef);
  const snapshotLoaded = useEnvironmentShellHasSnapshot(threadRef.environmentId);
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  const providers = useAtomValue(sidebarProviderEntriesAtom);
  const petModel =
    pet && shell
      ? agentModel(
          shell.modelSelection.model,
          providers
            .get(threadRef.environmentId)
            ?.get(shell.runtime?.providerInstanceId ?? shell.modelSelection.instanceId),
        )
      : undefined;
  const openFull = () =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  const panel = { hostRef: threadRef, openToolDiff: openFull, runShellCommand: openFull };
  return (
    <>
      <PaneHeader close={close} openFull={hidden ? undefined : openFull}>
        {header(petModel)}
      </PaneHeader>
      {poppedOut && !hidden ? (
        <PoppedOutThreadState threadRef={threadRef} />
      ) : !shell || shell.deletedAt ? (
        <p className="p-4 text-muted-foreground" role="status">
          {snapshotLoaded ? gt`This thread is no longer there.` : gt`Loading the thread…`}
        </p>
      ) : (
        <BackgroundThreadContext value>
          <ComposerHandleContext value={composer}>
            <ChatView
              environmentId={threadRef.environmentId}
              threadId={threadRef.threadId}
              routeKind="server"
              embedded={panel}
            />
          </ComposerHandleContext>
        </BackgroundThreadContext>
      )}
    </>
  );
}
