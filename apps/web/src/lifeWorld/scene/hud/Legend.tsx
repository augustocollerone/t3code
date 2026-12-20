import { useGT } from "gt-react";
import { ButtonPrompt } from "../input/ButtonPrompt";
import { useScene } from "../state/context";
import { STATUSES } from "../status";
import { StatusSignal } from "./StatusCounts";

export function Legend({ id }: { id: string }) {
  const gt = useGT();
  const overview = useScene((s) => s.mode === "overview");
  const focused = useScene((s) => s.host.focus !== null);
  const descriptions = {
    working: gt`An agent is running.`,
    needs_review: gt`The agent needs your review or approval.`,
    blocked: gt`The agent stopped and needs help.`,
    idle: gt`The agent is waiting for work.`,
  };
  return (
    <aside data-lw="legend panel" id={id} aria-label={gt`Status legend`}>
      <h2>{gt`Status legend`}</h2>
      <dl data-lw="legend-statuses">
        {STATUSES.map((status) => (
          <div key={status}>
            <dt>
              <StatusSignal status={status} named />
            </dt>
            <dd>{descriptions[status]}</dd>
          </div>
        ))}
      </dl>
      <p data-lw="selection-cue">
        <span aria-hidden>⌄</span>
        {gt`A ring, beam and chevron mark the selected agent. An outline marks the selected room.`}
      </p>
      <div data-lw="legend-controls" aria-label={gt`Shortcuts`}>
        <ButtonPrompt
          action={overview ? "enter" : "confirm"}
          label={overview ? gt`Enter building` : gt`Open selection`}
          all
        />
        <ButtonPrompt action="back" label={gt`Close legend`} all />
        <ButtonPrompt action="cycle" label={gt`Building`} overview={overview} all />
        <ButtonPrompt action={overview ? "zoom" : "zoomInterior"} label={gt`Zoom`} all />
        {!overview && <ButtonPrompt action="floor" label={gt`Change floor`} all />}
        {focused && <ButtonPrompt action="chat" label={gt`Give chat input`} all />}
      </div>
    </aside>
  );
}
