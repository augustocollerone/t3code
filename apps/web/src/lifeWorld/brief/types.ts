/**
 * The calm Life World contract. `feed/` builds a WorldBrief from T3's client state; the queue,
 * the initiative view and the briefing room read it and never import T3 modules.
 */
import type { AgentStatus, Company, ThreadRef, WorldAgentModel } from "../model";

/** Why an agent waits on the user. Null when it does not. */
export type NeedKind = "approval" | "question" | "review" | "blocked";

/** A one-pager PDF an agent pointed the user to. */
export interface OnePager {
  /** The authored link or path, or an attachment identifier for a stored file. */
  readonly href: string;
  /** File name for display, e.g. "pricing-decision.pdf". */
  readonly name: string;
  /** ISO 8601 time of the message that carried it. */
  readonly at: string;
  /** Metadata used by the native T3 attachment preview. */
  readonly attachment?: { readonly id: string; readonly sizeBytes: number };
}

export interface AgentBrief {
  /** Stable across updates: scoped thread key. */
  readonly key: string;
  readonly ref: ThreadRef;
  readonly title: string;
  readonly status: AgentStatus;
  readonly need: NeedKind | null;
  /** Two or three short readable lines: what it does, and what it needs from the user. */
  readonly summary: ReadonlyArray<string>;
  readonly model: WorldAgentModel;
  readonly subAgentCount: number;
  readonly initiativeId: string;
  readonly branch: string | null;
  /** ISO 8601. When the agent started waiting on the user, or its last update. */
  readonly since: string;
  /** Newest first. Found in the thread's latest visible message. */
  readonly onePagers: ReadonlyArray<OnePager>;
}

export interface BriefCounts {
  /** Agents with a `need`. */
  readonly waiting: number;
  readonly working: number;
  readonly idle: number;
}

export interface Initiative {
  readonly id: string;
  readonly name: string;
  /** A T3 thread group when the threads share one, else the T3 project. */
  readonly source: "group" | "project";
  /** In queue order. */
  readonly agentKeys: ReadonlyArray<string>;
  readonly counts: BriefCounts;
  readonly hasOnePager: boolean;
  /** ISO 8601 of the most recent agent update. */
  readonly updatedAt: string;
}

export interface WorldBrief {
  /** Every agent, ordered: those that need the user first (longest wait first), then working, then idle. */
  readonly queue: ReadonlyArray<AgentBrief>;
  /** Ranked: initiatives that need the user first, then most recently active. */
  readonly initiatives: ReadonlyArray<Initiative>;
  readonly counts: BriefCounts;
}

/** One robot in the ambient briefing room. */
export interface RoomOccupant {
  readonly key: string;
  readonly status: AgentStatus;
  readonly company: Company;
}

export interface BriefingRoomProps {
  /** One to three occupants. The room never shows more. */
  readonly occupants: ReadonlyArray<RoomOccupant>;
  /** The occupant the user looks at; it faces the camera. Null in a group view. */
  readonly activeKey: string | null;
  /** Called on a click on a robot. */
  readonly onPick?: (key: string) => void;
}
