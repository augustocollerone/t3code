import { useGT } from "gt-react";
import { ButtonPrompt } from "../input/ButtonPrompt";
import type { PadKind } from "../input/controls";
import { useInputStatus, useRuntime, useScene } from "../state/context";
import { setHudElement } from "../state/runtime";

/** Bottom bar: the prompts for the current view and device, and the input owner. */
export function HintBar() {
  const gt = useGT();
  const runtime = useRuntime();
  const mode = useScene((s) => s.mode);
  const focused = useScene((s) => s.host.focus !== null);
  const inputActive = useScene((s) => s.host.inputActive);
  const multiFloor = useScene((s) =>
    s.buildingId ? (s.plans[s.buildingId]?.floors.length ?? 1) > 1 : false,
  );
  const hasRooms = useScene((s) =>
    s.buildingId ? (s.plans[s.buildingId]?.floors[s.floor]?.rooms.length ?? 0) > 0 : false,
  );
  const pad = useInputStatus((s) => s.gamepad);
  const padLabel: Record<PadKind, string> = {
    "dualsense-edge": gt`DualSense Edge`,
    dualsense: gt`DualSense`,
    dualshock4: gt`DualShock 4`,
    gamepad: gt`Gamepad`,
  };
  return (
    <footer
      ref={(el) => setHudElement(runtime, "bottom", el)}
      data-lw="hintbar panel"
      data-inactive={!inputActive || undefined}
    >
      <span data-lw="prompts">
        {mode === "overview" ? (
          <>
            <ButtonPrompt action="enter" label={gt`Enter`} />
            <ButtonPrompt action="cycle" label={gt`Building`} />
            <ButtonPrompt action="pan" label={gt`Pan`} />
            <ButtonPrompt action="orbit" label={gt`Orbit`} />
            <ButtonPrompt action="zoom" label={gt`Zoom`} />
          </>
        ) : (
          <>
            <ButtonPrompt action="move" label={gt`Select`} />
            <ButtonPrompt action="confirm" label={gt`Open`} />
            {multiFloor && <ButtonPrompt action="floor" label={gt`Floor`} />}
            {hasRooms && <ButtonPrompt action="room" label={gt`Room`} />}
            <ButtonPrompt action="pets" label={gt`Sub-agents`} />
            <ButtonPrompt action="back" label={focused ? gt`Close` : gt`Overview`} />
            <ButtonPrompt action="cycle" label={gt`Building`} />
          </>
        )}
        <ButtonPrompt action="chat" label={gt`Chat`} />
      </span>
      <span data-lw="device mono" data-connected={pad !== null || undefined}>
        <span data-lw="dot" aria-hidden />
        {pad ? padLabel[pad] : gt`Keyboard`}
        {!inputActive && <span data-lw="device-off">{gt`Input in chat`}</span>}
      </span>
    </footer>
  );
}
