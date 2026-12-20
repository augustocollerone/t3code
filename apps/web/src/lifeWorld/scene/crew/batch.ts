import {
  Color,
  DataTexture,
  FloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  RGBAFormat,
  SkinnedMesh,
} from "three";
import type { Object3D } from "three";
import { COMPANY_STYLE, STATUS_COLOR } from "../status";
import type { AgentStatus, Company } from "../../model";

export function skinOf(model: Object3D) {
  const skin = model.getObjectByProperty("isSkinnedMesh", true);
  if (!(skin instanceof SkinnedMesh)) throw new Error("Missing skinned Life World mesh");
  return skin;
}

const color = new Color();

export function createBatch(model: Object3D, capacity: number, pet = false) {
  const skin = skinOf(model);
  const geometry = skin.geometry.clone();
  const signal = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const trim = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute("lwSignal", signal);
  geometry.setAttribute("lwTrim", trim);
  const stride = skin.skeleton.bones.length * 16;
  const matrices = new Float32Array(capacity * stride);
  const bones = pet ? null : new DataTexture(matrices, stride / 4, capacity, RGBAFormat, FloatType);
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.06,
  });
  material.customProgramCacheKey = () => (pet ? "lw-pet" : "lw-rig");
  material.onBeforeCompile = (shader) => {
    // _style from life-world-build-lod encodes material role and accessory. Each vertex
    // has one rigid influence, with identity bind matrices. Each instance owns one row.
    shader.vertexShader =
      `
      attribute vec2 _style;
      attribute vec4 lwSignal, lwTrim;
      varying vec3 lwGlow;
    ` +
      shader.vertexShader.replace(
        "#include <color_vertex>",
        `
      #include <color_vertex>
      if (_style.x == 1.) vColor.rgb = lwTrim.rgb;
      if (_style.x >= 2.) vColor.rgb = lwSignal.rgb;
      ${pet ? "if (_style.x == 0. && color.r > .4) vColor.rgb = lwSignal.rgb;" : ""}
      vColor.rgb *= lwSignal.a;
      lwGlow = _style.x >= 2. ? vColor.rgb : vec3(0.);
    `,
      );
    shader.fragmentShader =
      "varying vec3 lwGlow;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += lwGlow;",
      );
    if (!bones) return;
    shader.uniforms.lwBones = { value: bones };
    shader.vertexShader =
      `
      uniform highp sampler2D lwBones;
      attribute vec4 skinIndex;
    ` +
      shader.vertexShader
        .replace(
          "#include <skinbase_vertex>",
          `
      int x = int(skinIndex.x) * 4;
      mat4 bone = mat4(
        texelFetch(lwBones, ivec2(x, gl_InstanceID), 0),
        texelFetch(lwBones, ivec2(x+1, gl_InstanceID), 0),
        texelFetch(lwBones, ivec2(x+2, gl_InstanceID), 0),
        texelFetch(lwBones, ivec2(x+3, gl_InstanceID), 0));
      objectNormal = mat3(bone) * objectNormal;
    `,
        )
        .replace(
          "#include <skinning_vertex>",
          `
      transformed = _style.y == 0. || _style.y == lwTrim.a
        ? (bone * vec4(transformed, 1.)).xyz : vec3(0.);
    `,
        );
  };
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return {
    mesh,
    setStyle(i: number, status: AgentStatus, company: Company, brightness: number, accessory = 0) {
      color.set(STATUS_COLOR[status]);
      signal.setXYZW(i, color.r, color.g, color.b, brightness);
      color.set(COMPANY_STYLE[company].color);
      trim.setXYZW(i, color.r, color.g, color.b, accessory);
    },
    setBones(i: number, values: Float32Array) {
      matrices.set(values, i * stride);
      if (bones) bones.needsUpdate = true;
    },
    commit(count: number) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = signal.needsUpdate = trim.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      material.dispose();
      geometry.dispose();
      bones?.dispose();
    },
  };
}
