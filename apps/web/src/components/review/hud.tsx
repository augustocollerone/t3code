import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import { Kbd } from "../ui/kbd";

/** `desk` is the dense Home; `sofa` is the review board read from across a room. */
export type HudScale = "desk" | "sofa";

/** Sofa-distance type scale; the extra step is for a native 4K viewport. */
export const SOFA_TITLE = "font-semibold text-4xl leading-tight 2xl:text-5xl min-[2400px]:text-6xl";
export const SOFA_BODY = "text-xl leading-relaxed 2xl:text-2xl min-[2400px]:text-3xl";
export const SOFA_META = "text-lg 2xl:text-xl min-[2400px]:text-2xl";

export function hudBodyClass(scale: HudScale) {
  return scale === "sofa" ? SOFA_BODY : "text-sm";
}

export function hudMetaClass(scale: HudScale) {
  return scale === "sofa" ? SOFA_META : "text-xs";
}

/** Section header: a mono label, then its count. */
export function HudLabel(props: {
  readonly children: ReactNode;
  readonly count?: number;
  readonly className?: string;
}) {
  return (
    <h2
      className={cn(
        "flex items-center gap-2 font-mono text-2xs text-muted-foreground uppercase tracking-wide",
        props.className,
      )}
    >
      {props.children}
      {props.count === undefined ? null : <span className="tabular-nums">{props.count}</span>}
    </h2>
  );
}

/**
 * A flat hairline button: a choice chip or a small action. `hint` is the key that triggers it,
 * shown only where the key acts.
 */
export function HudButton(props: {
  readonly children: ReactNode;
  readonly scale?: HudScale;
  /** `primary` outlines in the accent; `solid` fills with it and is for the one send action. */
  readonly tone?: "default" | "primary" | "solid";
  readonly selected?: boolean | undefined;
  readonly hint?: string | undefined;
  readonly disabled?: boolean;
  readonly type?: "button" | "submit";
  readonly description?: string | undefined;
  readonly label?: string | undefined;
  readonly onClick?: () => void;
}) {
  const scale = props.scale ?? "desk";
  const tone = props.tone ?? "default";
  return (
    <button
      type={props.type ?? "button"}
      disabled={props.disabled}
      aria-pressed={props.selected}
      aria-label={props.label}
      aria-description={props.description}
      aria-keyshortcuts={props.hint}
      onClick={props.onClick}
      className={cn(
        "inline-flex max-w-full items-center rounded-sm border text-start focus-visible:outline-2 focus-visible:outline-hud-accent focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        scale === "sofa"
          ? "min-h-11 gap-2 px-4 py-1.5 text-base 2xl:min-h-14 2xl:px-6 2xl:text-xl"
          : "min-h-7 gap-1.5 px-2 py-0.5 text-xs",
        tone === "solid"
          ? "border-hud-accent bg-hud-accent font-medium text-hud-accent-foreground focus-visible:outline-hud-accent-foreground"
          : props.selected
            ? "border-hud-accent bg-hud-accent/10 text-foreground"
            : tone === "primary"
              ? "border-hud-accent bg-background text-hud-accent not-disabled:hover:bg-hud-accent/10"
              : "border-hud-rule bg-background text-foreground not-disabled:hover:bg-accent",
      )}
    >
      {props.hint === undefined || tone === "solid" ? null : (
        <Kbd variant={scale === "sofa" ? "tv" : "default"} aria-hidden>
          <span className="font-mono">{props.hint}</span>
        </Kbd>
      )}
      {props.selected ? <CheckIcon aria-hidden className="size-3.5 shrink-0" /> : null}
      <span className="min-w-0 wrap-anywhere">{props.children}</span>
    </button>
  );
}
