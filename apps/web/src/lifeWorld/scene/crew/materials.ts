/**
 * PBR materials of the agent robot and the desk pet. The GLB materials are replaced by name
 * (`LW_Agent*`), with the same values as assets/blender/agents/robot.py, so every robot can carry
 * its own provider trim, display colour and dimming.
 */
import {
  Color,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector4,
} from "three";
import type { Material } from "three";

export const SHELL = "#cfd6de";
export const FRAME = "#3d4a5c";
export const RUBBER = "#111720";
export const VISOR = "#040912";

/**
 * Unlit signal lights. The vertex colour is a mask: red, green and blue are the three chest
 * segments, black is every other light. `level` (x, y, z = segments, w = the rest) sets them.
 */
export function signalMaterial() {
  const level = new Vector4(1, 1, 1, 1);
  const material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lwLevel = { value: level };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec4 lwLevel;\nvoid main() {")
      .replace(
        "#include <color_fragment>",
        "diffuseColor.rgb *= dot( vColor.rgb, lwLevel.xyz ) + ( 1.0 - min( 1.0, vColor.r + vColor.g + vColor.b ) ) * lwLevel.w;",
      );
  };
  material.customProgramCacheKey = () => "lw-agent-signal";
  return { material, level };
}

export function agentMaterials(trimColor: string) {
  const shell = new MeshPhysicalMaterial({
    color: SHELL,
    roughness: 0.29,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
  });
  const frame = new MeshStandardMaterial({ color: FRAME, roughness: 0.34, metalness: 0.7 });
  const rubber = new MeshStandardMaterial({ color: RUBBER, roughness: 0.76, metalness: 0.02 });
  const trim = new MeshStandardMaterial({ color: trimColor, roughness: 0.3, metalness: 0.85 });
  const visor = new MeshPhysicalMaterial({
    color: VISOR,
    roughness: 0.1,
    metalness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: "#061329",
    emissiveIntensity: 0.12,
  });
  const eye = new MeshBasicMaterial({ toneMapped: false });
  const signal = signalMaterial();
  const byName: Record<string, Material> = {
    LW_AgentShell: shell,
    LW_AgentFrame: frame,
    LW_AgentRubber: rubber,
    LW_AgentTrim: trim,
    LW_AgentVisor: visor,
    LW_AgentEye: eye,
    LW_AgentSignal: signal.material,
  };
  // Lit materials dim together: albedo and reflections.
  const lit = [
    [shell, new Color(SHELL)],
    [frame, new Color(FRAME)],
    [rubber, new Color(RUBBER)],
    [trim, new Color(trimColor)],
    [visor, new Color(VISOR)],
  ] as const;
  function setBrightness(b: number) {
    for (const [m, base] of lit) {
      m.color.copy(base).multiplyScalar(b);
      m.envMapIntensity = b;
    }
  }
  return {
    byName,
    eye,
    visor,
    signal,
    setBrightness,
    dispose: () => Object.values(byName).forEach((m) => m.dispose()),
  };
}
