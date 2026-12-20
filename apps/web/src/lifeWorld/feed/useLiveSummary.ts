import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { useQuietThreadProjection } from "~/state/entities";
import type { AgentBrief } from "../brief/types";
import { composeLiveSummary, lastAssistantText } from "./liveSummary";

/** Reads one on-screen thread's loaded detail; mount it only for agents the user sees. */
export function useLiveSummary(agent: AgentBrief): ReadonlyArray<string> {
  const { ref } = agent;
  const scoped =
    ref.environmentId === "demo"
      ? null
      : scopeThreadRef(EnvironmentId.make(ref.environmentId), ThreadId.make(ref.threadId));
  const messages = useQuietThreadProjection(scoped)?.projection.messages;
  return messages ? composeLiveSummary(agent, lastAssistantText(messages)) : agent.summary;
}
