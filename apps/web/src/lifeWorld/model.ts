/**
 * Shared Life World vocabulary. `brief/types.ts` builds the calm contract on these types; `scene/`
 * reads them and never imports T3 modules, so the 3D room keeps working when T3 internals move.
 */

export type AgentStatus = "working" | "needs_review" | "blocked" | "idle";

export type Company = "anthropic" | "openai" | "xai" | "google" | "unknown";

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
