export const config = {
  stick: 0.14,
  exponent: 1.35,
  trigger: 0.05,
  delay: 350,
  interval: 110,
  dragThreshold: 6,
  radiansPerPixel: 0.005,
};

export const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export function stick(x: number, y: number, out: { x: number; y: number }) {
  const radius = Math.hypot(x, y);
  const scaled = (Math.min(radius, 1) - config.stick) / (1 - config.stick);
  const gain = scaled > 0 ? scaled ** config.exponent / radius : 0;
  out.x = x * gain;
  out.y = -y * gain;
}

export function trigger(value: number) {
  return Math.max(0, (Math.min(value, 1) - config.trigger) / (1 - config.trigger));
}

export function wheel(delta: number, mode: number, pinch = false) {
  return -delta / (mode === 1 ? 3 : mode === 2 ? 1 : pinch ? 10 : 100);
}

const sony = /dualsense|054c.*(?:0ce6|0df2)/i;
export type PadKind = "dualsense-edge" | "dualsense" | "dualshock4" | "gamepad";

export function padName(id: string): PadKind {
  if (sony.test(id)) return /edge|0df2/i.test(id) ? "dualsense-edge" : "dualsense";
  return /dualshock ?4|054c.*(?:05c4|09cc)/i.test(id) ? "dualshock4" : "gamepad";
}

export function selectPad(pads: readonly (Gamepad | null)[]) {
  let best: Gamepad | null = null;
  let rank = -1;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (!pad?.connected) continue;
    const score = (pad.mapping === "standard" ? 2 : 0) + Number(sony.test(pad.id));
    if (score === 3) return pad;
    if (score > rank) {
      best = pad;
      rank = score;
    }
  }
  return best;
}

/** Standard mapping D-pad bits (12 up, 13 down, 14 left, 15 right). */
export const DPAD_UP = 1 << 12;
export const DPAD_DOWN = 1 << 13;
export const DPAD_LEFT = 1 << 14;
export const DPAD_RIGHT = 1 << 15;
export const DPAD_MASK = DPAD_UP | DPAD_DOWN | DPAD_LEFT | DPAD_RIGHT;

/** Raw radius that starts a left stick flick, and the radius below which it releases. */
export const FLICK = { press: 0.6, release: 0.35 };

/** Press edges plus auto-repeat (delay, then interval) for the D-pad bits of a held mask. */
class Repeater {
  held = 0;
  private next = new Float64Array(16);
  step(down: number, now: number) {
    let events = down & ~this.held;
    this.held = down;
    for (let i = 12; i <= 15; i++) {
      const bit = 1 << i;
      if (events & bit) this.next[i] = now + config.delay;
      else if (down & bit && now >= this.next[i]!) {
        events |= bit;
        // Keep the cadence after a late frame without replaying missed presses.
        this.next[i] = now + config.interval - ((now - this.next[i]!) % config.interval);
      }
    }
    return events;
  }
}

/** One D-pad bit for a raw stick position, with hysteresis on the radius and the axis. */
export function flickDir(x: number, y: number, prev: number) {
  const r = Math.hypot(x, y);
  if (r < (prev ? FLICK.release : FLICK.press)) return 0;
  // Keep the held direction while it is still the larger axis, or close to it.
  const horizontal =
    prev & (DPAD_LEFT | DPAD_RIGHT)
      ? Math.abs(x) * 1.25 >= Math.abs(y)
      : Math.abs(x) > Math.abs(y) * 1.25;
  if (horizontal) return x < 0 ? DPAD_LEFT : DPAD_RIGHT;
  return y < 0 ? DPAD_UP : DPAD_DOWN; // browser Y points down
}

export class PadState {
  left = { x: 0, y: 0 };
  right = { x: 0, y: 0 };
  l2 = 0;
  r2 = 0;
  held = 0;
  /** D-pad style events from left stick flicks (press + repeat), for the last read. */
  stickEvents = 0;
  private buttons = new Repeater();
  private flick = new Repeater();
  // Return a bit per press or repeat. Release clears the edge even on lost mapping.
  read(pad: Gamepad | null, now: number) {
    const standard = pad?.connected && pad.mapping === "standard" ? pad : null;
    const axes = standard?.axes;
    const lx = axes?.[0] ?? 0,
      ly = axes?.[1] ?? 0;
    stick(lx, ly, this.left);
    stick(axes?.[2] ?? 0, axes?.[3] ?? 0, this.right);
    this.l2 = trigger(standard?.buttons[6]?.value ?? 0);
    this.r2 = trigger(standard?.buttons[7]?.value ?? 0);
    let down = 0;
    for (let i = 0; i < Math.min(standard?.buttons.length ?? 0, 32); i++) {
      if (standard?.buttons[i]?.pressed) down |= 1 << i;
    }
    this.held = down;
    this.stickEvents = this.flick.step(flickDir(lx, ly, this.flick.held), now);
    return this.buttons.step(down, now);
  }
}
