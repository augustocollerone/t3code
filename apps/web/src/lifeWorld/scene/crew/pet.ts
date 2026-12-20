/**
 * Desk pet: one hovering mini-bot per active sub-agent (assets/blender/agents/pet.py). The GLB
 * carries the hover / bob / blink loop; pets share their lit materials.
 */
import {
  AnimationMixer,
  Color,
  LoopRepeat,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
} from "three";
import type { Material, Mesh } from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { AgentStatus } from "../../model";
import { STATUS_COLOR } from "../status";
import { PET_CLIP } from "./agentModel";
import { FRAME, SHELL, VISOR, signalMaterial } from "./materials";
import { disposeSkeletons } from "./robot";
import type { AgentAsset } from "./robot";

/** Eye colour per sub-agent status. */
export const PET_EYES: Record<AgentStatus, string> = {
  working: "#d6fff4",
  needs_review: "#ffc047",
  idle: "#829ab7",
  blocked: "#ff5a5f",
};
/** Idle pets doze: dim, narrow eyes and a slower loop. */
const PET_LEVEL: Record<AgentStatus, number> = {
  working: 1,
  needs_review: 1,
  idle: 0.55,
  blocked: 1,
};

let lit: Record<string, Material> | undefined;
const trims = new Map<string, MeshStandardMaterial>();

function sharedMaterials() {
  return (lit ??= {
    LW_AgentShell: new MeshPhysicalMaterial({
      color: SHELL,
      roughness: 0.29,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
    }),
    LW_AgentFrame: new MeshStandardMaterial({ color: FRAME, roughness: 0.34, metalness: 0.7 }),
    LW_AgentVisor: new MeshPhysicalMaterial({
      color: VISOR,
      roughness: 0.1,
      metalness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    }),
  });
}

/** One trim material per vendor colour, shared by every pet. */
function trimMaterial(color: string) {
  let material = trims.get(color);
  if (!material) {
    material = new MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.85 });
    trims.set(color, material);
  }
  return material;
}

/** `status`: the sub-agent's status. `trim`: its vendor colour. `offset` in [0, 1) shifts the loop. */
export function createPet(asset: AgentAsset, status: AgentStatus, trim: string, offset: number) {
  const model = cloneSkinned(asset.scene);
  const eyeColor = new Color(PET_EYES[status]);
  const eye = new MeshBasicMaterial({ color: eyeColor, toneMapped: false });
  const signal = signalMaterial();
  const signalColor = new Color(STATUS_COLOR[status]);
  const own: Record<string, Material> = {
    LW_AgentEye: eye,
    LW_AgentSignal: signal.material,
    LW_AgentTrim: trimMaterial(trim),
  };
  model.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const name = (mesh.material as { name: string }).name;
    mesh.material = own[name] ?? sharedMaterials()[name] ?? mesh.material;
  });
  const mixer = new AnimationMixer(model);
  const clip = asset.animations.find((c) => c.name === PET_CLIP);
  if (!clip) throw new Error(`pet model: clip "${PET_CLIP}" is missing`);
  const action = mixer.clipAction(clip);
  action.setLoop(LoopRepeat, Infinity);
  action.time = offset * clip.duration;
  action.timeScale = (status === "idle" ? 0.55 : 0.92) + 0.12 * offset;
  action.play();
  const level = PET_LEVEL[status];
  return {
    model,
    update(dt: number, t: number, brightness: number) {
      mixer.update(dt);
      const flicker = status === "blocked" ? (Math.sin(t * 12) > 0 ? 1 : 0.35) : 1;
      signal.level.w = 0.75 + 0.25 * Math.sin(t * 4);
      signal.material.color.copy(signalColor).multiplyScalar(brightness * level * flicker);
      eye.color.copy(eyeColor).multiplyScalar(brightness * level * flicker);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      disposeSkeletons(model);
      eye.dispose();
      signal.material.dispose();
    },
  };
}
