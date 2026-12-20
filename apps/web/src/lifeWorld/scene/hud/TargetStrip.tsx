import type { CSSProperties } from "react";
import { T, Var } from "gt-react";
import type { BuildingPlan } from "../../layout";
import { useScene } from "../state/context";
import { indexModel } from "../state/modelIndex";
import { findRoom } from "../state/store";
import { COMPANY_STYLE, STATUS_COLOR } from "../status";
import { useCompanyLabels, useStatusLabels } from "./StatusCounts";

/** The item under the cursor, in one line at the bottom of the interior. */
export function TargetStrip({ plan }: { plan: BuildingPlan }) {
  const labels = useStatusLabels();
  const companies = useCompanyLabels();
  const target = useScene((s) => s.target);
  const model = useScene((s) => s.model);
  if (!target) return null;
  const index = indexModel(model);
  if (target.kind === "room") {
    const room = findRoom(plan, target.roomId);
    if (!room) return null;
    const members = room.memberKeys.length;
    return (
      <section data-lw="strip panel">
        <span data-lw="strip-kind mono">
          <T>Room</T>
        </span>
        <span data-lw="strip-title">{room.name}</span>
        <span data-lw="strip-meta mono">
          <T>
            <Var>{members}</Var> agents
          </T>
        </span>
      </section>
    );
  }
  const entry =
    target.kind === "agent" ? index.agents.get(target.key)?.agent : index.pets.get(target.key)?.pet;
  if (!entry) return null;
  const company =
    target.kind === "agent"
      ? index.agents.get(target.key)?.agent.model.company
      : index.pets.get(target.key)?.pet.company;
  const style = COMPANY_STYLE[company ?? "unknown"];
  const agent = target.kind === "agent" ? index.agents.get(target.key)?.agent : null;
  return (
    <section
      data-lw="strip panel"
      style={{ "--lw-sig": STATUS_COLOR[entry.status] } as CSSProperties}
    >
      <span data-lw="strip-kind mono">
        {target.kind === "pet" ? <T>Sub-agent</T> : <T>Agent</T>}
      </span>
      <span data-lw="strip-status mono">
        <span data-lw="dot" aria-hidden />
        {labels[entry.status]}
      </span>
      <span data-lw="strip-title">{entry.title}</span>
      <span
        data-lw="company"
        style={{ "--lw-co": style.color, "--lw-co-ink": style.ink } as CSSProperties}
      >
        <span data-lw="company-mark">{style.mark}</span>
        {agent ? agent.model.label : companies[company ?? "unknown"]}
      </span>
      {agent?.statusDetail && <span data-lw="strip-meta">{agent.statusDetail}</span>}
    </section>
  );
}
