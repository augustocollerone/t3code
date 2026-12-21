import { lazy, Suspense } from "react";
import { RenderErrorBoundary } from "~/components/RenderErrorBoundary";
import { cn } from "~/lib/utils";
import type { BriefingRoomProps, RoomOccupant } from "../brief/types";
import { StatusShape } from "./calmParts";

const BriefingRoom = lazy(() => import("../scene/BriefingRoom"));

let webgl: boolean | undefined;
function canUseWebGL() {
  if (webgl === undefined) {
    try {
      webgl = !!document.createElement("canvas").getContext("webgl2");
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/** The quiet stand-in while three.js loads, or for good without WebGL. */
function StillRoom({ occupants, activeKey }: Pick<BriefingRoomProps, "occupants" | "activeKey">) {
  return (
    <div className="flex size-full items-end justify-center gap-10 border-b border-(--lw-border) bg-(--lw-bg) pb-10">
      {occupants.map((occupant: RoomOccupant) => (
        <span
          key={occupant.key}
          className={cn(
            "flex size-14 items-center justify-center border",
            occupant.key === activeKey ? "border-(--lw-border-strong)" : "border-(--lw-border)",
          )}
        >
          <StatusShape status={occupant.status} className="size-4" />
        </span>
      ))}
    </div>
  );
}

export function RoomBand({ className, ...room }: BriefingRoomProps & { className?: string }) {
  const still = <StillRoom occupants={room.occupants} activeKey={room.activeKey} />;
  return (
    <div aria-hidden className={cn("relative shrink-0 overflow-hidden bg-(--lw-bg)", className)}>
      {canUseWebGL() ? (
        <RenderErrorBoundary fallback={still}>
          <Suspense fallback={still}>
            <BriefingRoom {...room} />
          </Suspense>
        </RenderErrorBoundary>
      ) : (
        still
      )}
    </div>
  );
}
