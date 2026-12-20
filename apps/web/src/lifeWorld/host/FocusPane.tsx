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
import type { FocusTarget, WorldAgent, WorldAgentModel, WorldModel, WorldPet } from "../model";
import { CompanyBadge } from "../scene/hud/CompanyBadge";
import { StatusCounts, StatusSignal } from "../scene/hud/StatusCounts";
import { GroupName, MemberDetails, ModelLine, Subagents } from "../scene/hud/TargetDetails";
import { statusCounts } from "../scene/status";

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
    <header
      data-lw="pane-plate"
      className="flex shrink-0 items-start gap-2 border-b border-border p-3 2xl:p-4 2xl:text-lg"
    >
      <div className="min-w-0 flex-1 space-y-1.5 wrap-anywhere">{children}</div>
      {openFull && (
        <SharedTooltipTrigger
          label={gt`Open full thread`}
          render={
            <Button
              variant="media-action"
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
          <Button variant="media-action" size="icon-xl" aria-label={gt`Close`} onClick={close}>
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
    const building = model.buildings.find(({ id }) => id === target.buildingId);
    const room = building?.groups.find(({ id }) => id === target.groupId);
    const members = building?.agents.filter((agent) => room?.memberKeys.includes(agent.key)) ?? [];
    return (
      <>
        <PaneHeader close={close}>
          <h2 className="flex items-center gap-2 text-lg font-semibold 2xl:text-2xl">
            <UsersIcon className="size-5 shrink-0" />
            {room ? <GroupName id={room.id} name={room.name} /> : gt`Meeting room`}
          </h2>
          {room && (
            <div className="flex flex-wrap items-center gap-x-4" data-lw="pane-summary">
              <span>
                {gt`Members`} <strong data-lw="mono">{members.length}</strong>
              </span>
              <StatusCounts counts={statusCounts(members)} compact />
            </div>
          )}
        </PaneHeader>
        <div role="group" aria-label={gt`Room members`} className="min-h-0 flex-1 overflow-y-auto">
          {room ? (
            members.map((agent) => (
              <button
                key={agent.key}
                type="button"
                data-room-member=""
                data-lw="pane-member pane-plate"
                onClick={() => onFocus(agentTarget(agent))}
                className="flex w-full items-center gap-3 border-b px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info 2xl:py-5"
              >
                <div className="min-w-0 flex-1 wrap-anywhere text-base 2xl:text-lg">
                  <MemberDetails agent={agent} />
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
  const group = rooms.find((room) => room.id === parent?.groupId);
  const breadcrumb =
    target.kind === "pet" && parent ? (
      <Button size="lg" variant="media-action" onClick={() => onFocus(agentTarget(parent))}>
        <ArrowLeftIcon />
        <span className="max-w-48 truncate">{parent.title}</span>
      </Button>
    ) : null;
  const header = (petModel?: WorldAgentModel) => (
    <>
      {breadcrumb}
      {selected && <StatusSignal status={selected.status} named />}
      <h2 className="text-lg font-semibold 2xl:text-2xl">{selected?.title ?? gt`Thread`}</h2>
      {selected && <SelectionModel selected={selected} petModel={petModel} />}
      {group && <GroupName id={group.id} name={group.name} />}
    </>
  );
  if (target.ref.environmentId === "demo") {
    return (
      <>
        <PaneHeader close={close}>{header()}</PaneHeader>
        <div className="m-auto grid max-w-sm justify-items-center gap-3 px-6 text-center">
          <BotIcon className="size-8 text-muted-foreground" aria-hidden />
          <h3 className="text-lg font-semibold">{gt`Demo agent`}</h3>
          <p role="status" className="text-muted-foreground">
            {gt`Demo agents have no chat. Open Life World without demo mode to chat with a live agent.`}
          </p>
        </div>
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
  if ("model" in selected)
    return (
      <>
        <ModelLine model={selected.model} />
        <Subagents agent={selected} />
      </>
    );
  return petModel ? (
    <ModelLine model={petModel} />
  ) : (
    <CompanyBadge company={selected.company} named />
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
