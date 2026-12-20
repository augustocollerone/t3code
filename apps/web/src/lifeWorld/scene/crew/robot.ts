import { AnimationMixer, Color, Group, LoopRepeat, type Vector3 } from "three";
import type { AnimationAction, AnimationClip, Mesh, Object3D, SkinnedMesh } from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { SeatPose } from "../../layout";
import { damp, dampAngle } from "../camera/cameraMath";
import {
  ACCESSORIES,
  ACTIVITY_COLOR,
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
import { skinOf } from "./batch";

export interface AgentAsset {
  scene: Object3D;
  animations: AnimationClip[];
}

const blockedEye = new Color("#ff8585");
const reviewEye = new Color(ACTIVITY_COLOR.review);
const levels: [number, number, number, number] = [0, 0, 0, 0];
const weights: ClipWeights = { working: 0, review: 0, blocked: 0, idle: 0, talk: 0 };
const signal = new Color();

/** Hero clones own their bone textures but share their geometry. */
function disposeSkeletons(model: Object3D): void {
  const seen = new Set<unknown>();
  model.traverse((node) => {
    const skeleton = (node as SkinnedMesh).skeleton;
    if (!skeleton || seen.has(skeleton)) return;
    seen.add(skeleton);
    skeleton.dispose();
  });
}

export interface RobotFrame {
  readonly toCamera: Vector3;
  readonly reduced: boolean;
  readonly time: number;
  readonly dt: number;
  readonly activity: Activity;
  /** The host focuses this agent: it turns to the camera. */
  readonly focused: boolean;
}

/**
 * One robot: a skinned clone of the agent GLB with cross-faded activity clips. The waist and head
 * turn to the camera for a review, a block or focus; the eyes blink.
 */
export function createRobot(
  asset: AgentAsset,
  pose: SeatPose,
  yaw: number,
  atTable: boolean,
  look: CharacterLook,
  trim: string | null,
) {
  const height = characterHeadHeight(pose);
  const rig = new Group();
  const model = cloneSkinned(asset.scene);
  model.rotation.y = trim ? yaw : 0;
  const materials = trim ? agentMaterials(trim) : null;
  const skin = skinOf(model);
  model.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || !materials) return;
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

  // The seated clips were authored for a straight keyboard edge. The oval reaches under
  // both elbows, so lift the arms at separate pivots without overwriting the animated bones.
  const pivots = ["UpperArmL", "UpperArmR"].map((name) => {
    const arm = bone(name);
    const pivot = new Group();
    pivot.position.copy(arm.position);
    arm.position.set(0, 0, 0);
    arm.parent!.add(pivot);
    pivot.add(arm);
    return pivot;
  });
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

  rig.add(model);

  const baseDisplay = new Color(look.display);
  const blend = createPose("idle");
  let first = true;
  let facing = 0;
  let aimYaw = 0;
  let aimPitch = 0;

  function animate(f: RobotFrame): void {
    if (first || f.reduced) snapPose(blend, f.activity);
    if (f.reduced) blend.attention = Number(f.focused);
    first = false;
    if (!f.reduced) stepPose(blend, f.activity, f.focused, f.dt);
    clipWeights(blend, weights);
    for (const key of CLIP_STATES) actions[key].setEffectiveWeight(weights[key]);
    mixer.update(f.reduced ? 0 : f.dt);
    if (pose === "sit") {
      // The simplified soles are 16 mm shallower than the hero's. Idle extends both legs.
      model.position.y = (trim ? 0.017 : 0.001) + 0.012 * blend.idle + (atTable ? 0.005 : 0);
      const lift = atTable
        ? blend.working * 0.26 + blend.review * 0.16 + blend.blocked * 0.65
        : blend.working * 0.025;
      for (const pivot of pivots) pivot.rotation.x = -lift - weights.talk * 0.36;
    }
    const t = f.reduced ? 0 : f.time + look.phase;

    const axis = f.toCamera;
    const toCamera = Math.atan2(axis.x, axis.z) - yaw;
    const pitch = Math.atan2(axis.y - height, Math.hypot(axis.x, axis.z));
    const lookUp = Math.max(blend.review, 0.75 * blend.blocked, blend.attention);
    const wrapped = Math.atan2(Math.sin(toCamera), Math.cos(toCamera));
    facing = dampAngle(
      facing,
      lookUp > 0.5 ? Math.max(-0.66, Math.min(0.66, wrapped)) : 0,
      5,
      f.reduced ? 10 : f.dt,
    );
    waist.rotation.y = facing;
    const rest = Math.atan2(Math.sin(toCamera - facing), Math.cos(toCamera - facing));
    aimYaw = damp(aimYaw, Math.max(-0.9, Math.min(0.9, rest)) * lookUp, 7, f.reduced ? 10 : f.dt);
    aimPitch = damp(aimPitch, -Math.min(pitch, 0.6) * lookUp * 0.85, 7, f.reduced ? 10 : f.dt);
    headAim.rotation.set(aimPitch, aimYaw, 0, "YXZ");

    const closed = f.reduced ? 0 : blinkAt(t, phase);
    blink.scale.set(1 + 0.08 * closed, 1 - 0.93 * closed, 1);

    if (!materials) {
      rig.updateMatrixWorld();
      skin.skeleton.update();
      return;
    }
    materials.eye.color
      .copy(baseDisplay)
      .lerp(blockedEye, blend.blocked)
      .lerp(reviewEye, blend.review)
      .multiplyScalar(eyeLevel(blend) * (1 - 0.25 * closed));
    signalLevels(blend, t, levels);
    materials.signal.level.set(levels[0], levels[1], levels[2], levels[3]);
    signal.set(ACTIVITY_COLOR[f.activity]);
    materials.signal.material.color.copy(signal);
    materials.visor.emissive
      .copy(signal)
      .multiplyScalar((blend.review * 0.035 + blend.blocked * 0.07) * levels[3])
      .addScalar(0.004);
    materials.visor.emissiveIntensity = 1;
  }

  return {
    rig,
    skeleton: skin.skeleton,
    accessory: ACCESSORIES.indexOf(look.accessory) + 1,
    animate,
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      disposeSkeletons(model);
      materials?.dispose();
    },
  };
}
