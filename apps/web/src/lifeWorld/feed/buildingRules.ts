import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { BuildingKind } from "../model";

export type BuildingRules = ReadonlyMap<string, BuildingKind>;
export type WorldProject = Pick<
  EnvironmentProject,
  "id" | "environmentId" | "title" | "workspaceRoot"
>;

export function readBuildingRules(): BuildingRules {
  const rules = new Map<string, BuildingKind>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("lifeWorld.buildingRules") ?? "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      for (const [key, value] of Object.entries(saved)) {
        if (value === "workshop" || value === "office" || value === "home") rules.set(key, value);
      }
    }
  } catch {}
  return rules;
}

export function buildingFor(
  projectId: string,
  project: WorldProject | undefined,
  rules: BuildingRules,
): BuildingKind {
  const override = rules.get(projectId) ?? (project && rules.get(project.title));
  if (override) return override;
  if (!project) return "workshop";
  const text = (project.title + " " + project.workspaceRoot.replace(/^\/home\//i, "/")).replace(
    /[-_]/g,
    " ",
  );
  if (/\b(life world|side project|lab|hardware|3d printing|agents|infra)\b/i.test(text))
    return "workshop";
  if (/\b(personal|home|health|family|household)\b/i.test(text)) return "home";
  if (/\b(office|work|business)\b/i.test(text)) return "office";
  return "workshop";
}
