#!/usr/bin/env node
// NODE_PATH=<directory containing @gltf-transform/{core,functions} 4.5> node scripts/life-world-build-lod.mjs
import * as NodeModule from "node:module";
import * as NodeURL from "node:url";
import { Color } from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const require = NodeModule.createRequire(import.meta.url);
const { NodeIO } = require("@gltf-transform/core");
const {
  dedup,
  joinPrimitives,
  prune,
  simplifyPrimitive,
  weld,
} = require("@gltf-transform/functions");
const io = new NodeIO();
const file = (name) =>
  NodeURL.fileURLToPath(new URL(`../public/life-world/models/${name}.glb`, import.meta.url));
const parts = {
  Shell: ["#cfd6de", 0, 0.135, 0.066],
  Rubber: ["#111720", 0, 0.069],
  Frame: ["#3d4a5c", 0, 0.065, 0.044],
  Visor: ["#040912", 0, 0.24, 0.14],
  Trim: ["#8795b0", 1, 0.09, 0.036],
  Eye: ["#ffffff", 2, 0.26, 0.19],
  Signal: ["#34d399", 3, 0.102, 0.05],
};

async function build(name) {
  const doc = await io.read(file(name));
  const root = doc.getRoot();
  const body = root.listMeshes().find((mesh) => !mesh.getName().startsWith("Acc_"));
  const material = doc.createMaterial("LW_Joined").setRoughnessFactor(0.35);
  const primitives = [];
  await doc.transform(weld());
  for (const mesh of root.listMeshes()) {
    const accessory = ["Acc_radio", "Acc_cap", "Acc_fins"].indexOf(mesh.getName()) + 1;
    for (const prim of mesh.listPrimitives()) {
      const part = prim.getMaterial().getName().replace("LW_Agent", "");
      const [hex, role, robotRatio, petRatio] = parts[part];
      const ratio = name === "pet" ? petRatio : accessory ? 0.055 : robotRatio;
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: 0.12 });
      const count = prim.getAttribute("POSITION").getCount();
      const colors = new Float32Array(count * 3);
      const style = new Float32Array(count * 2);
      const color = new Color(hex);
      for (let i = 0; i < count; i++) {
        if (prim.getAttribute("WEIGHTS_0").getElement(i, [])[0] !== 1)
          throw new Error("Expected rigid bone weights");
        color.toArray(colors, i * 3);
        style.set([role, accessory], i * 2);
      }
      const attribute = (type, data) =>
        doc.createAccessor().setBuffer(root.listBuffers()[0]).setType(type).setArray(data);
      prim.setAttribute("COLOR_0", attribute("VEC3", colors));
      prim.setAttribute("_STYLE", attribute("VEC2", style));
      prim.setMaterial(material);
      primitives.push(prim);
      console.log(mesh.getName(), part, prim.getIndices().getCount() / 3);
    }
  }
  // These skinned meshes have the same origin and skeleton. join() skips skinned nodes.
  const merged = joinPrimitives(primitives);
  for (const prim of primitives) prim.dispose();
  for (const node of root.listNodes()) {
    if (node.getMesh() && node.getMesh() !== body) node.dispose();
  }
  body.addPrimitive(merged);
  await doc.transform(prune({ keepAttributes: true }), dedup());
  await io.write(file(`${name}-lod1`), doc);
  console.log(
    name,
    merged.getIndices().getCount() / 3,
    "triangles,",
    root.listAnimations().length,
    "clips",
  );
}

await MeshoptSimplifier.ready;
await build("agent");
await build("pet");
