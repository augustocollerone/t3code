import { AnimationMixer, Color, Group, LoopRepeat, Vector3 } from "three";
import type { AnimationAction, AnimationClip, Camera, Mesh, Object3D, SkinnedMesh } from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { SeatPose } from "../../layout";
import { damp, dampAngle } from "../camera/cameraMath";
import {
  ACCESSORIES,
  CLIP_STATES,
  RUNTIME_BONES,
  blinkAt,
  clipName,
  clipWeights,
  eyeLevel,
  signalLevels,
} from "./agentModel";
import type { Activity, ClipState, ClipWeights } from "./agentModel";
import { characterHeadHeight } from "./identity";
import type { CharacterLook } from "./identity";
import { agentMaterials } from "./materials";
import { createPose, snapPose, stepPose } from "./motion";
import { createStatusFx, signalColor } from "./statusFx";

export interface AgentAsset {
  scene: Object3D;
  animations: AnimationClip[];
}

const blockedEye = new Color("#ff8585");
const levels: [number, number, number, number] = [0, 0, 0, 0];
const weights: ClipWeights = { working: 0, review: 0, blocked: 0, idle: 0, talk: 0 };
const signal = new Color();

/** Every clone owns a skeleton with a bone texture on the GPU. The geometry is shared: keep it. */
export function disposeSkeletons(model: Object3D): void {
  const seen = new Set<unknown>();
  model.traverse((node) => {
    const skeleton = (node as SkinnedMesh).skeleton;
    if (!skeleton || seen.has(skeleton)) return;
    seen.add(skeleton);
    skeleton.dispose();
  });
}

export interface RobotFrame {
  readonly camera: Camera;
  readonly time: number;
  readonly dt: number;
  readonly activity: Activity;
  /** The host focuses this agent: it turns to the camera. */
  readonly focused: boolean;
  /** Another agent is focused: this one dims. */
  readonly dim: boolean;
}

/**
 * One robot: a skinned clone of the agent GLB with cross-faded activity clips. The waist and head
 * turn to the camera for a review, a block or focus; the eyes blink. Lighting cues: ./statusFx.ts.
 */
export function createRobot(
  asset: AgentAsset,
  pose: SeatPose,
  yaw: number,
  look: CharacterLook,
  trim: string,
) {
  const height = characterHeadHeight(pose);
  const rig = new Group();
  const model = cloneSkinned(asset.scene);
  model.rotation.y = yaw;
  const materials = agentMaterials(trim);
  model.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    // Skinned bounds are those of the rest pose. A robot is small: never cull it.
    mesh.frustumCulled = false;
    const name = (mesh.material as { name: string }).name;
    mesh.material = materials.byName[name] ?? mesh.material;
  });
  for (const key of ACCESSORIES) {
    const node = model.getObjectByName(`Acc_${key}`);
    if (node) node.visible = key === look.accessory;
  }
  const bone = (name: string) => {
    const found = model.getObjectByName(name);
    if (!found) throw new Error(`agent model: bone "${name}" is missing`);
    return found;
  };
  const waist = bone(RUNTIME_BONES.waist);
  const headAim = bone(RUNTIME_BONES.headAim);
  const blink = bone(RUNTIME_BONES.blink);
  bone(RUNTIME_BONES.head).scale.x =
    0.97 + 0.06 * Math.min(1, Math.max(0, (look.width - 0.95) / 0.1));

  const mixer = new AnimationMixer(model);
  const phase = look.phase / (Math.PI * 2);
  const actions = {} as Record<ClipState, AnimationAction>;
  for (const state of CLIP_STATES) {
    const name = clipName(state, pose);
    const clip = asset.animations.find((c) => c.name === name);
    if (!clip) throw new Error(`agent model: clip "${name}" is missing`);
    const action = mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Number.POSITIVE_INFINITY);
    // Offset and detune every agent so robots never move in sync.
    action.time = phase * clip.duration;
    action.timeScale = 0.94 + 0.12 * ((phase * 7) % 1);
    action.play();
    actions[state] = action;
  }

  const fx = createStatusFx(pose === "sit", height);
  model.add(fx.local);
  rig.add(model, fx.beacon);

  const baseDisplay = new Color(look.display);
  const axis = new Vector3();
  const blend = createPose("idle");
  let first = true;
  let brightness = 1;
  let facing = 0;
  let aimYaw = 0;
  let aimPitch = 0;

  function animate(f: RobotFrame): void {
    if (first) snapPose(blend, f.activity);
    first = false;
    stepPose(blend, f.activity, f.focused, f.dt);
    clipWeights(blend, weights);
    for (const key of CLIP_STATES) actions[key].setEffectiveWeight(weights[key]);
    mixer.update(f.dt);
    const t = f.time + look.phase;

    rig.getWorldPosition(axis);
    axis.subVectors(f.camera.position, axis);
    const toCamera = Math.atan2(axis.x, axis.z) - yaw;
    const pitch = Math.atan2(axis.y - height, Math.hypot(axis.x, axis.z));
    const lookUp = Math.max(blend.review, 0.75 * blend.blocked, blend.attention);
    const wrapped = Math.atan2(Math.sin(toCamera), Math.cos(toCamera));
    facing = dampAngle(
      facing,
      lookUp > 0.5 ? Math.max(-0.66, Math.min(0.66, wrapped)) : 0,
      5,
      f.dt,
    );
    waist.rotation.y = facing;
    const rest = Math.atan2(Math.sin(toCamera - facing), Math.cos(toCamera - facing));
    aimYaw = damp(aimYaw, Math.max(-0.9, Math.min(0.9, rest)) * lookUp, 7, f.dt);
    aimPitch = damp(aimPitch, -Math.min(pitch, 0.6) * lookUp * 0.85, 7, f.dt);
    headAim.rotation.set(aimPitch, aimYaw, 0, "YXZ");

    const closed = blinkAt(t, phase);
    blink.scale.set(1 + 0.08 * closed, 1 - 0.93 * closed, 1);

    brightness = damp(brightness, f.dim ? 0.45 : 1, 6, f.dt);
    materials.setBrightness(brightness);
    materials.eye.color
      .copy(baseDisplay)
      .lerp(blockedEye, blend.blocked * (1 - 0.5 * blend.attention))
      .multiplyScalar(brightness * eyeLevel(blend) * (1 - 0.25 * closed));
    signalLevels(blend, t, levels);
    materials.signal.level.set(levels[0], levels[1], levels[2], levels[3]);
    signalColor(blend, signal);
    materials.signal.material.color.copy(signal).multiplyScalar(brightness);
    materials.visor.emissive
      .copy(signal)
      .multiplyScalar((blend.review * 0.035 + blend.blocked * 0.07) * levels[3] * brightness)
      .addScalar(0.004);
    materials.visor.emissiveIntensity = 1;
    fx.update(f.camera, blend, t, brightness);
  }

  return {
    rig,
    height,
    animate,
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      disposeSkeletons(model);
      materials.dispose();
      fx.dispose();
    },
  };
}

export type Robot = ReturnType<typeof createRobot>;
