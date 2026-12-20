import { useGT } from "gt-react";
import type { CSSProperties } from "react";
import type { WorldAgent, WorldAgentModel } from "../../model";
import { groupColor } from "../interior/groupColor";
import { STATUS_COLOR } from "../status";
import { CompanyBadge } from "./CompanyBadge";
import { StatusSignal, useStatusLabels } from "./StatusCounts";

export function GroupName({ id, name }: { id: string; name: string }) {
  return (
    <span data-lw="group-name" style={{ "--lw-group": groupColor(id) } as CSSProperties}>
      {name}
    </span>
  );
}

export function ModelLine({ model }: { model: WorldAgentModel }) {
  const gt = useGT();
  return (
    <span data-lw="model-line">
      <strong>{model.label}</strong>
      <CompanyBadge company={model.company} named />
      {model.harness && <span data-lw="secondary">{gt`via ${{ harness: model.harness }}`}</span>}
    </span>
  );
}

export function Subagents({ agent, showPets = false }: { agent: WorldAgent; showPets?: boolean }) {
  const gt = useGT();
  const labels = useStatusLabels();
  if (!agent.petCount) return null;
  const unidentified = agent.petCount - agent.pets.length;
  return (
    <div data-lw="subagents">
      <span>
        {gt`Sub-agents`} <strong data-lw="mono">{agent.petCount}</strong>
      </span>
      {showPets && (
        <ul data-lw="pet-chips">
          {agent.pets.map((pet, i) => {
            const status = labels[pet.status];
            const title = pet.title;
            const label = pet.needsApproval
              ? gt`${{ title }} · ${{ status }} · Approval needed`
              : gt`${{ title }} · ${{ status }}`;
            return (
              <li
                key={pet.key}

                aria-label={label}
                data-lw="pet-chip"
                style={{ "--lw-sig": STATUS_COLOR[pet.status] } as CSSProperties}
              >
                <span aria-hidden>{i + 1}</span>
                {pet.needsApproval && (
                  <span data-lw="approval-flag" aria-hidden>
                    ⚑
                  </span>
                )}
              </li>
            );
          })}
          {unidentified > 0 && (
            <li data-lw="pet-extra" aria-label={gt`${{ unidentified }} more sub-agents`}>
              +{unidentified}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function MemberDetails({ agent }: { agent: WorldAgent }) {
  return (
    <span data-lw="member">
      <span data-lw="member-meta">
        <StatusSignal status={agent.status} />
        <CompanyBadge company={agent.model.company} />
        <span data-lw="secondary">{agent.model.label}</span>
      </span>
      <strong>{agent.title}</strong>
    </span>
  );
}
