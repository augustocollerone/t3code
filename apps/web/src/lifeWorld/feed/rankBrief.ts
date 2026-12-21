import type { AgentBrief, Initiative, NeedKind, WorldBrief } from "../brief/types";

interface BriefRow {
  readonly agent: AgentBrief;
  readonly initiative: Pick<Initiative, "name" | "source">;
  readonly updatedAt: string;
}

const needRank: Record<NeedKind, number> = {
  approval: 0,
  question: 1,
  blocked: 2,
  review: 3,
};

const agentRank = ({ need, status }: AgentBrief) =>
  need ? needRank[need] : status === "working" ? 4 : 5;

function compareAgents(left: BriefRow, right: BriefRow) {
  const a = left.agent;
  const b = right.agent;
  return (
    agentRank(a) - agentRank(b) ||
    (a.need
      ? Date.parse(a.since) - Date.parse(b.since)
      : Date.parse(right.updatedAt) - Date.parse(left.updatedAt)) ||
    a.key.localeCompare(b.key)
  );
}

export function rankBrief(rows: readonly BriefRow[]): WorldBrief {
  const counts = { waiting: 0, working: 0, idle: 0 };
  const byInitiative = new Map<
    string,
    {
      id: string;
      name: string;
      source: Initiative["source"];
      agentKeys: string[];
      counts: typeof counts;
      hasOnePager: boolean;
      updatedAt: string;
      oldestWait: number;
    }
  >();
  const queue: AgentBrief[] = [];
  for (const { agent, initiative, updatedAt } of rows.toSorted(compareAgents)) {
    queue.push(agent);
    const bucket = agent.need ? "waiting" : agent.status === "working" ? "working" : "idle";
    counts[bucket]++;
    const id = agent.initiativeId;
    const group = byInitiative.get(id) ?? {
      ...initiative,
      id,
      agentKeys: [],
      counts: { waiting: 0, working: 0, idle: 0 },
      hasOnePager: false,
      updatedAt,
      oldestWait: Infinity,
    };
    group.agentKeys.push(agent.key);
    group.counts[bucket]++;
    group.hasOnePager ||= agent.onePagers.length > 0;
    const update = Date.parse(updatedAt);
    const previousUpdate = Date.parse(group.updatedAt);
    if (update > previousUpdate) {
      group.updatedAt = updatedAt;
      group.name = initiative.name;
    }
    if (agent.need) group.oldestWait = Math.min(group.oldestWait, Date.parse(agent.since));
    byInitiative.set(id, group);
  }
  const initiatives = [...byInitiative.values()]
    .sort(
      (a, b) =>
        b.counts.waiting - a.counts.waiting ||
        a.oldestWait - b.oldestWait ||
        Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
        a.id.localeCompare(b.id),
    )
    .map(({ oldestWait: _oldestWait, ...initiative }) => initiative);
  return { queue, initiatives, counts };
}
