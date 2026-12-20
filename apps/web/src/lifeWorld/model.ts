/**
 * The contract between T3 Code and the Life World scene. `feed/` builds a WorldModel from T3's
 * client state; `scene/` and `layout/` read it and never import T3 modules, so the 3D code keeps
 * working when T3 internals move.
 */

export type AgentStatus = "working" | "needs_review" | "blocked" | "idle";

export type Company = "anthropic" | "openai" | "xai" | "google" | "unknown";

export type BuildingKind = "workshop" | "office" | "home";

export interface ThreadRef {
  readonly environmentId: string;
  readonly threadId: string;
}

export interface WorldAgentModel {
  /** Raw model slug, e.g. "claude-opus-5-5". Null when the thread has none yet. */
  readonly slug: string | null;
  /** Short display label, e.g. "Opus 5.5". */
  readonly label: string;
  readonly company: Company;
  /** The harness that runs the model, when it is not the company's own (e.g. Cursor running Claude). */
  readonly harness: string | null;
}

/** A running sub-agent, drawn as a desk pet next to its parent. */
export interface WorldPet {
  /** Stable across updates: scoped thread key of the child thread. */
  readonly key: string;
  readonly ref: ThreadRef;
  readonly title: string;
  readonly status: AgentStatus;
  readonly company: Company;
  readonly needsApproval: boolean;
}

export interface WorldAgent {
  /** Stable across updates: scoped thread key. Seats are sticky by this key. */
  readonly key: string;
  readonly ref: ThreadRef;
  readonly title: string;
  readonly status: AgentStatus;
  /** One short line on why the status is what it is, e.g. "Waiting for approval". */
  readonly statusDetail: string | null;
  readonly model: WorldAgentModel;
  readonly projectName: string | null;
  /** Group this agent sits with, when its group has a meeting room. */
  readonly groupId: string | null;
  /** Identified running sub-agents. May be shorter than `petCount`. */
  readonly pets: ReadonlyArray<WorldPet>;
  /** Total running sub-agents. */
  readonly petCount: number;
  /** Set when the agent attends a meeting room outside its own building. */
  readonly homeBuildingId: string | null;
  /** ISO 8601. */
  readonly updatedAt: string;
}

export interface WorldGroup {
  readonly id: string;
  readonly name: string;
  readonly icon: string | null;
  /** Keys of the member agents seated in this building's room. Always two or more. */
  readonly memberKeys: ReadonlyArray<string>;
}

export interface WorldBuilding {
  /** Open string id. Stable across updates. */
  readonly id: string;
  /** Picks the exterior model and the interior theme. */
  readonly kind: BuildingKind;
  readonly title: string;
  readonly agents: ReadonlyArray<WorldAgent>;
  readonly groups: ReadonlyArray<WorldGroup>;
}

export interface WorldModel {
  readonly buildings: ReadonlyArray<WorldBuilding>;
  /** False when T3's thread groups setting is off, so no meeting room can appear. */
  readonly groupsEnabled: boolean;
}

/** What the user picked in the scene. The host opens the matching native T3 surface. */
export type FocusTarget =
  | { readonly kind: "agent"; readonly key: string; readonly ref: ThreadRef }
  | {
      readonly kind: "pet";
      readonly key: string;
      readonly ref: ThreadRef;
      readonly parentKey: string;
    }
  | { readonly kind: "group"; readonly buildingId: string; readonly groupId: string };

export interface WorldSceneProps {
  readonly model: WorldModel;
  /** The current focus, owned by the host so the chat pane and the scene agree. */
  readonly focus: FocusTarget | null;
  /** The user confirmed a target (Enter, cross button, click). Null clears it. */
  readonly onFocus: (target: FocusTarget | null) => void;
  /** False while the keyboard and gamepad belong to the chat pane. */
  readonly inputActive: boolean;
  /** The user asked to move input to the chat pane (e.g. right bumper or Tab). */
  readonly onRequestChatInput: () => void;
}
