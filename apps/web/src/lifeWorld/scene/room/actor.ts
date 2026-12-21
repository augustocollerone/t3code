import { type AnimationClip, AnimationMixer, Quaternion, SkinnedMesh } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { RoomOccupant } from "../../brief/types";
import { agentMaterials } from "../crew/materials";
import { COMPANY_STYLE, STATUS_COLOR } from "../status";
import { seatedClip } from "./staging";

// Keep the finger travel, but narrow the baked 48° sweep between monitors around the first pose.
function quietTyping(source: AnimationClip) {
  const clip = source.clone();
  for (const { name, values } of clip.tracks) {
    if (!/^(Head|Neck|Spine|Chest)\.quaternion$/.test(name)) continue;
    const rest = new Quaternion().fromArray(values);
    const key = new Quaternion();
    for (let offset = 4; offset < values.length; offset += 4) {
      key.fromArray(values, offset).slerp(rest, 0.78).toArray(values, offset);
    }
  }
  return clip;
}

export function seatedActor(
  asset: GLTF,
  { status, company }: RoomOccupant,
  yaw: number,
  x: number,
  active: boolean,
) {
  const model = clone(asset.scene);
  const materials = agentMaterials(COMPANY_STYLE[company].color);
  model.traverse((part) => {
    if (part.name.startsWith("Acc_")) part.visible = false;
    if (!(part instanceof SkinnedMesh)) return;
    part.frustumCulled = false;
    part.material = materials.byName[part.material.name]!;
  });
  materials.eye.color.set(STATUS_COLOR[status]).multiplyScalar(status === "idle" ? 0.52 : 1);
  materials.signal.material.color.set("#354054");
  materials.signal.level.setScalar(0.45);

  materials.visor.roughness = 0.44;
  materials.visor.clearcoat = 0.14;
  materials.visor.clearcoatRoughness = 0.36;
  const rim = { value: 0 };
  materials.byName.LW_AgentShell!.onBeforeCompile = (shader) => {
    shader.uniforms.roomRim = rim;
    shader.fragmentShader =
      "uniform float roomRim;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `outgoingLight += roomRim * vec3(.48,.76,1.) * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
       #include <opaque_fragment>`,
      );
  };
  const mixer = new AnimationMixer(model);
  const clip = asset.animations.find((item) => item.name === seatedClip(status))!;
  const working = status === "working";
  const action = mixer.clipAction(working ? quietTyping(clip) : clip);
  action.timeScale = 0.45;
  action.time = Math.abs(x) * (x < 0 ? 0.87 : 1.7);
  action.play();
  mixer.update(0);
  const waist = model.getObjectByName("Waist")!;
  const head = model.getObjectByName("HeadAim")!;
  const face = -yaw - Math.atan2(x, 5);
  const review = status === "needs_review";
  if (working) {
    head.rotation.set(-0.32, active ? -0.14 : 0.22, 0, "YXZ");
  } else {
    for (const eye of ["EyeL", "EyeR"]) {
      model
        .getObjectByName(eye)!
        .scale.set(0.95, review ? 0.82 : status === "blocked" ? 0.52 : 0.26, 1);
    }
    waist.rotation.set(status === "idle" ? 0 : 0.22, review ? face * 0.5 : 0, 0, "YXZ");
    head.rotation.set(
      status === "blocked" ? 0.39 : review ? 0.025 : 0.23,
      face * (review ? 0.5 : 0.35) - 0.1,
      0.065,
      "YXZ",
    );
  }
  model.position.y = 0.02;

  return {
    model,
    hover(value: boolean) {
      rim.value = value ? 0.42 : 0;
    },
    update(delta: number) {
      if (working) mixer.update(delta);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      model.traverse((part) => {
        if (part instanceof SkinnedMesh) part.skeleton.dispose();
      });
      materials.dispose();
    },
  };
}
