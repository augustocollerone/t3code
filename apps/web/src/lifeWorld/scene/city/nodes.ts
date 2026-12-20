import type { Object3D } from "three";

/** Node roles of the building GLBs: Shell_*, Cutaway_*, Interior_*, Neon_*. */
export type NodeRole = "shell" | "cutaway" | "interior" | "neon" | "other";

export function roleFromName(name: string): NodeRole | null {
  if (name.startsWith("Cutaway_")) return "cutaway";
  if (name.startsWith("Neon_")) return "neon";
  if (name.startsWith("Interior_")) return "interior";
  if (name.startsWith("Shell_")) return "shell";
  return null;
}

/** A mesh takes the role of its nearest named ancestor; any Cutaway_* ancestor marks it. */
export function classifyNode(
  obj: Object3D,
  root: Object3D,
): { role: NodeRole; inCutaway: boolean } {
  let role: NodeRole | null = null;
  let inCutaway = false;
  let o: Object3D | null = obj;
  while (o) {
    const r = roleFromName(o.name);
    if (r && !role) role = r;
    if (r === "cutaway") inCutaway = true;
    if (o === root) break;
    o = o.parent;
  }
  return { role: role ?? "other", inCutaway };
}
