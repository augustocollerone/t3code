import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { useThreadProjection } from "~/state/entities";
import type { OnePager } from "../brief/types";
import type { ThreadRef } from "../model";
import { collectThreadOnePagers, emptyOnePagers } from "./findOnePagers";

export function useThreadOnePagers(ref: ThreadRef | null, limit = 8): ReadonlyArray<OnePager> {
  const scoped =
    ref && ref.environmentId !== "demo"
      ? scopeThreadRef(EnvironmentId.make(ref.environmentId), ThreadId.make(ref.threadId))
      : null;
  const projection = useThreadProjection(scoped)?.projection;
  return projection ? collectThreadOnePagers(projection, limit) : emptyOnePagers;
}
