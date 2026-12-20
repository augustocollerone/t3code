// oxlint-disable t3code/no-untranslated-copy -- synthetic demo data for screenshots, never used by the live feed
import type { NeedKind, WorldBrief } from "../brief/types";
import { rankBrief } from "../feed/rankBrief";
import type { AgentStatus, WorldAgentModel } from "../model";

interface DemoTask {
  readonly title: string;
  readonly update: string;
  readonly state: string;
  readonly need?: NeedKind;
  readonly working?: true;
  readonly branch?: string;
  readonly subAgents?: number;
  readonly pdf?: string;
}

const models: ReadonlyArray<WorldAgentModel> = [
  { slug: "claude-fable-5-2", label: "Fable 5.2", company: "anthropic", harness: null },
  { slug: "claude-opus-5-5", label: "Opus 5.5", company: "anthropic", harness: null },
  { slug: "claude-sonnet-5-5", label: "Sonnet 5.5", company: "anthropic", harness: null },
  { slug: "gpt-6.3-astra", label: "GPT-6.3 Astra", company: "openai", harness: null },
  { slug: "gpt-6.2-sol", label: "GPT-6.2 Sol", company: "openai", harness: null },
  { slug: "grok-5-build", label: "Grok 5 Build", company: "xai", harness: null },
  { slug: "gemini-4-pro", label: "Gemini 4 Pro", company: "google", harness: "Antigravity" },
  { slug: "claude-opus-5-5", label: "Opus 5.5", company: "anthropic", harness: "Cursor" },
  { slug: "local-llm", label: "Local LLM", company: "unknown", harness: null },
];

const initiatives = [
  { id: "billing", name: "Cobuilders billing", source: "group" },
  { id: "world", name: "Life World", source: "group" },
  { id: "fleet", name: "Box fleet", source: "project" },
  { id: "admin", name: "Personal admin", source: "project" },
  { id: "t3", name: "T3 fork upkeep", source: "project" },
] as const;

const tasks: ReadonlyArray<{ initiative: number } & DemoTask> = [
  {
    initiative: 0,
    title: "Choose a pricing rule for the billing pilot",
    update:
      "Four of five pilot teams asked for predictable invoices. The one-pager compares three options.",
    state: "Needs your approval to lock pilot pricing.",
    need: "approval",
    branch: "billing/pricing-pilot",
    pdf: "one-pager-pricing-decision.pdf",
  },
  {
    initiative: 1,
    title: "Verify the CEO Queue on the TV",
    update:
      "Queue navigation works with the remote. The final pass checks focus inside native chat.",
    state: "Working · 2 sub-agents",
    working: true,
    subAgents: 2,
    branch: "t3/life-world-frontend",
  },
  {
    initiative: 2,
    title: "Migrate the box inventory",
    update:
      "The dry run found two records missing an owner. A nightly rehearsal is ready once they are assigned.",
    state: "Blocked until both owner records are confirmed.",
    need: "blocked",
    pdf: "one-pager-blocked-migration.pdf",
  },
  {
    initiative: 3,
    title: "Organizar las facturas de diciembre",
    update: "Hay tres facturas de la misma compra. Separé las dos que tienen el número de orden.",
    state: "Pregunta cuál de las facturas se debe archivar.",
    need: "question",
  },
  {
    initiative: 4,
    title: "Review the relay reconnect fix",
    update:
      "The replay passes on three connection modes. The patch keeps subscriptions alive after wake.",
    state: "Finished and waiting for your review.",
    need: "review",
    branch: "fix/relay-reconnect",
  },
  {
    initiative: 1,
    title: "Tune PDF reading at TV distance",
    update: "The first page fits the pane. The next pass checks text size when chat is expanded.",
    state: "Working",
    working: true,
    branch: "lifeworld/pdf-reading",
  },
  {
    initiative: 0,
    title: "Reconcile pilot invoices with the export",
    update:
      "The totals match for active customers. Two cancelled subscriptions remain in the audit.",
    state: "Working · 3 sub-agents",
    working: true,
    subAgents: 3,
  },
  {
    initiative: 0,
    title: "Check failed invoice reminders",
    update:
      "The retry log shows one bounced address. The other reminders reached their recipients.",
    state: "Idle since 08:42",
  },
  {
    initiative: 1,
    title: "Quiet the briefing room at rest",
    update: "The selected agent turns once. Reduced-motion mode keeps the same camera angle.",
    state: "Working",
    working: true,
    branch: "lifeworld/briefing-room",
  },
  {
    initiative: 4,
    title: "Check sidebar thread grouping",
    update:
      "The last pass checked a group that spans two projects and reconnects across two hosts.",
    state: "Idle since 08:51",
  },
  {
    initiative: 2,
    title: "Comprobar los backups del servidor",
    update:
      "Las copias de anoche están completas. Estoy verificando una restauración en un directorio temporal.",
    state: "Trabajando",
    working: true,
  },
  {
    initiative: 0,
    title: "Draft renewal notes for pilot customers",
    update: "The draft explains the invoice date and where to find past receipts.",
    state: "Finished and waiting for your review.",
    need: "review",
  },
  {
    initiative: 1,
    title: "Test the queue with a keyboard",
    update: "Next, Previous and Skip work. Focus returns to the card after closing the PDF.",
    state: "Idle since 09:05",
  },
  {
    initiative: 3,
    title: "Sort the receipts for the accountant",
    update: "The export has 28 receipts. Four still need a category.",
    state: "Asked which category to use for equipment repairs.",
    need: "question",
  },
  {
    initiative: 0,
    title: "Check the billing export on a staging copy",
    update: "The schema matches the pilot data. The batch job is ready for a dry run.",
    state: "Needs your approval to run the batch job.",
    need: "approval",
  },
  {
    initiative: 4,
    title: "Audit the bundle loading path",
    update: "The briefing room now loads after the queue renders. Mobile layouts are next.",
    state: "Working",
    working: true,
  },
  {
    initiative: 1,
    title: "Check shared labels in Spanish",
    update: "Los textos de espera ya entran en una línea. Falta revisar las tarjetas más angostas.",
    state: "Trabajando",
    working: true,
  },
  {
    initiative: 0,
    title: "Compare payment provider export formats",
    update: "Both exports contain every pilot invoice. One omits the original subscription ID.",
    state: "Idle since 09:22",
  },
  {
    initiative: 1,
    title: "Trace stale agent badges after reconnect",
    update: "The badge uses cached project names while the shell reconnects.",
    state: "Working · 1 sub-agent",
    working: true,
    subAgents: 1,
  },
  {
    initiative: 2,
    title: "Check restart order on the spare box",
    update: "The worker and desktop agent start correctly after the network comes up.",
    state: "Idle since 09:30",
  },
];

function demoStatus(task: DemoTask): AgentStatus {
  if (task.need === "blocked") return "blocked";
  if (task.need) return "needs_review";
  return task.working ? "working" : "idle";
}

export function buildDemoBrief(agentCount: number): WorldBrief {
  const count = Number.isFinite(agentCount) ? Math.max(0, Math.floor(agentCount)) : 0;
  return rankBrief(
    Array.from({ length: count }, (_, index) => {
      const task = tasks[index % tasks.length]!;
      const initiative = initiatives[task.initiative]!;
      const threadId = `${initiative.id}-${index + 1}`;
      const updatedAt = new Date(Date.UTC(2026, 11, 20, 9, index)).toISOString();
      const since = task.need
        ? new Date(Date.UTC(2026, 11, 20, 8, index)).toISOString()
        : updatedAt;
      return {
        initiative,
        updatedAt,
        agent: {
          key: `demo:${threadId}`,
          ref: { environmentId: "demo", threadId },
          title: task.title,
          summary: [task.title, task.update, task.state],
          need: task.need ?? null,
          status: demoStatus(task),
          branch: task.branch ?? null,
          model: models[index % models.length]!,
          initiativeId: `${initiative.source}:demo:${initiative.id}`,
          subAgentCount: task.subAgents ?? 0,
          since,
          onePagers: task.pdf
            ? [{ href: `/life-world/demo/${task.pdf}`, name: task.pdf, at: updatedAt }]
            : [],
        },
      };
    }),
  );
}
