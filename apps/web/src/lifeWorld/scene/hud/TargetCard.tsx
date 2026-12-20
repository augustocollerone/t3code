import { useGT } from "gt-react";
import type { CSSProperties, ReactNode } from "react";
import type { BuildingPlan } from "../../layout";
import { ButtonPrompt } from "../input/ButtonPrompt";
import { groupColor } from "../interior/groupColor";
import { focusWorld, setHudElement } from "../state/runtime";
import { useRuntime, useScene, useSceneApi } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { findRoom } from "../state/store";
import { STATUS_COLOR, statusCounts } from "../status";
import { CompanyBadge } from "./CompanyBadge";
import { StatusCounts, StatusSignal } from "./StatusCounts";
import { GroupName, Subagents } from "./TargetDetails";

function Card({
  kind,
  title,
  accent,
  children,
  room = false,
}: {
  kind: ReactNode;
  title: string;
  accent: string;
  children: ReactNode;
  room?: boolean;
}) {
  const gt = useGT();
  const runtime = useRuntime();
  const store = useSceneApi();
  return (
    <section
      ref={(el) => setHudElement(runtime, "card", el)}
      data-lw="target-card panel"
      aria-label={title}
      style={{ "--lw-card-accent": accent } as CSSProperties}
    >
      <div data-lw="target-content">
        <div data-lw="target-kind">{kind}</div>
        <h2 data-lw="target-title" data-room={room || undefined}>
          {title}
        </h2>
        {children}
      </div>
      <button
        type="button"
        data-lw="target-action"
        onClick={() => {
          focusWorld(runtime);
          store.getState().confirm();
        }}
      >
        <ButtonPrompt action="confirm" label={room ? gt`Open room` : gt`Open chat`} />
      </button>
    </section>
  );
}

export function TargetCard({ plan }: { plan: BuildingPlan }) {
  const gt = useGT();
  const runtime = useRuntime();
  const target = useScene((s) => s.target);
  const model = useScene((s) => s.model);
  const focus = useScene((s) => s.host.focus);
  if (!target)
    return (
      <div
        ref={(el) => setHudElement(runtime, "card", el)}
        data-lw="empty panel"
        role="status"
      >{gt`No active threads found.`}</div>
    );
  if (
    target.kind === "room"
      ? focus?.kind === "group" && target.groupId === focus.groupId
      : focus && focus.kind !== "group" && focus.key === target.key
  )
    return null;
  const index = indexModel(model);
  if (target.kind === "room") {
    const room = findRoom(plan, target.roomId);
    if (!room) return null;
    const members = room.memberKeys.flatMap((key) => index.agents.get(key)?.agent ?? []);
    const count = members.length;
    const sizes = { S: gt`Small`, M: gt`Medium`, L: gt`Large` };
    return (
      <Card
        key={room.id}
        kind={gt`Meeting room`}
        title={room.name}
        accent={groupColor(room.groupId)}
        room
      >
        <div data-lw="room-summary">
          <span data-lw="secondary">{sizes[room.size]}</span>
          <span>
            {gt`Members`} <strong data-lw="mono">{count}</strong>
          </span>
          <StatusCounts counts={statusCounts(members)} compact />
        </div>
      </Card>
    );
  }
  if (target.kind === "pet") {
    const pet = index.pets.get(target.key)?.pet;
    const parent = index.agents.get(target.parentKey)?.agent;
    if (!pet || !parent) return null;
    return (
      <Card
        key={pet.key}
        kind={
          <>
            {gt`Sub-agent`} <StatusSignal status={pet.status} named />
          </>
        }
        title={pet.title}
        accent={STATUS_COLOR[pet.status]}
      >
        <div data-lw="target-meta">
          <CompanyBadge company={pet.company} named />
          <span data-lw="secondary">{gt`Parent · ${{ title: parent.title }}`}</span>
        </div>
        {pet.needsApproval && <span data-lw="approval-flag">{gt`Approval needed`}</span>}
      </Card>
    );
  }
  const entry = index.agents.get(target.key);
  if (!entry) return null;
  const { agent } = entry;
  const group = index.buildings
    .get(entry.buildingId)
    ?.groups.find(({ id }) => id === agent.groupId);
  const home = agent.homeBuildingId ? index.buildings.get(agent.homeBuildingId) : null;
  return (
    <Card
      key={agent.key}
      kind={
        <>
          {gt`Agent`} <StatusSignal status={agent.status} named />
        </>
      }
      title={agent.title}
      accent={STATUS_COLOR[agent.status]}
    >
      <Subagents agent={agent} showPets />
      {(group || agent.projectName || home) && (
        <div data-lw="target-meta">
          {group && <GroupName id={group.id} name={group.name} />}
          {agent.projectName && (
            <span data-lw="secondary">{gt`Project · ${{ name: agent.projectName }}`}</span>
          )}
          {home && <span data-lw="secondary">⌂ {gt`Home · ${{ name: home.title }}`}</span>}
        </div>
      )}
      {agent.statusDetail && <div data-lw="target-detail">{agent.statusDetail}</div>}
    </Card>
  );
}
