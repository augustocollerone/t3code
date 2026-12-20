import type { WorldAgent, WorldBuilding, WorldModel, WorldPet } from "../../model";

export interface ModelIndex {
  readonly buildings: ReadonlyMap<string, WorldBuilding>;
  readonly agents: ReadonlyMap<string, { readonly agent: WorldAgent; readonly buildingId: string }>;
  readonly pets: ReadonlyMap<string, { readonly pet: WorldPet; readonly parentKey: string }>;
}

const cache = new WeakMap<WorldModel, ModelIndex>();

export function indexModel(model: WorldModel): ModelIndex {
  const hit = cache.get(model);
  if (hit) return hit;
  const buildings = new Map<string, WorldBuilding>();
  const agents = new Map<string, { agent: WorldAgent; buildingId: string }>();
  const pets = new Map<string, { pet: WorldPet; parentKey: string }>();
  for (const building of model.buildings) {
    buildings.set(building.id, building);
    for (const agent of building.agents) {
      agents.set(agent.key, { agent, buildingId: building.id });
      for (const pet of agent.pets) pets.set(pet.key, { pet, parentKey: agent.key });
    }
  }
  const index = { buildings, agents, pets };
  cache.set(model, index);
  return index;
}
