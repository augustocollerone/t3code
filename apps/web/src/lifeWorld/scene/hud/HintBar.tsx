import { useGT } from "gt-react";
import { ButtonPrompt } from "../input/ButtonPrompt";
import { useInputStatus, useRuntime, useScene } from "../state/context";
import { setHudElement } from "../state/runtime";

export function useInputOwnership(chat: boolean) {
  const gt = useGT();
  return chat ? gt`Chat has input` : gt`World has input`;
}

export function HintBar({ legendOpen }: { legendOpen: boolean }) {
  const gt = useGT();
  const runtime = useRuntime();
  const mode = useScene((s) => s.mode);
  const selectable = useScene((s) => s.target !== null);
  const focused = useScene((s) => s.host.focus !== null);
  const inputActive = useScene((s) => s.host.inputActive);
  const available = useScene((s) => s.buildingId !== null);
  const multiFloor = useScene((s) =>
    s.buildingId ? (s.plans[s.buildingId]?.floors.length ?? 1) > 1 : false,
  );
  const hasRooms = useScene((s) =>
    s.buildingId ? (s.plans[s.buildingId]?.floors[s.floor]?.rooms.length ?? 0) > 0 : false,
  );
  const hasPets = useScene((s) => {
    if (s.target?.kind === "pet") return true;
    if (s.target?.kind !== "agent") return false;
    const key = s.target.key;
    return s.model.buildings.some((b) => b.agents.some((a) => a.key === key && a.pets.length > 0));
  });
  const device = useInputStatus((s) => s.activeDevice);
  const pad = useInputStatus((s) => s.gamepad);
  const ownership = useInputOwnership(!inputActive);
  const padLabel = {
    "dualsense-edge": "DualSense Edge",
    dualsense: "DualSense",
    dualshock4: "DualShock 4",
    gamepad: gt`Gamepad`,
  };
  return (
    <footer
      ref={(el) => setHudElement(runtime, "bottom", el)}
      data-lw="hintbar panel"
      data-inactive={!inputActive || undefined}
    >
      {!inputActive && (
        <div data-lw="input-owner" role="status">
          <strong>{ownership}</strong>
          <ButtonPrompt action="return" label={gt`Return to world`} />
        </div>
      )}
      <div data-lw="prompts">
        {mode === "overview" ? (
          <>
            {available && <ButtonPrompt action="enter" label={gt`Enter building`} />}
            <ButtonPrompt action="pan" label={gt`Pan`} />
          </>
        ) : (
          <>
            {selectable && <ButtonPrompt action="move" label={gt`Select`} />}
            {multiFloor && (
              <span data-lw="mobile-floor-prompt">
                <ButtonPrompt action="floor" label={gt`Change floor`} />
              </span>
            )}
            {hasRooms && <ButtonPrompt action="room" label={gt`Rooms`} />}
            {hasPets && <ButtonPrompt action="pets" label={gt`Sub-agents`} />}
          </>
        )}
        <ButtonPrompt action="orbit" label={gt`Orbit`} />
        <ButtonPrompt action={mode === "overview" ? "zoom" : "zoomInterior"} label={gt`Zoom`} />
        {available && <ButtonPrompt action="cycle" label={gt`Building`} />}
        {(legendOpen || focused || mode === "interior") && (
          <ButtonPrompt
            action="back"
            label={legendOpen ? gt`Close legend` : focused ? gt`Close pane` : gt`Overview`}
          />
        )}
        {focused && inputActive && <ButtonPrompt action="chat" label={gt`Give chat input`} />}
      </div>
      <span data-lw="device mono">
        <span data-lw="dot" data-connected={device === "gamepad" || undefined} aria-hidden />
        {device === "gamepad" && pad ? padLabel[pad] : gt`Keyboard`}
      </span>
    </footer>
  );
}
