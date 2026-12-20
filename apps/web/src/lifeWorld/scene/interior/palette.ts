/**
 * Materials of the interior sets, one palette per building (created once per mounted interior).
 * Lit surfaces are MeshStandard (characters use the same lighting); glow parts (accent strips,
 * LEDs, lamps, screens) are unlit MeshBasic with tone mapping off so the accent hue stays exact.
 */
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from "three";
import type { Material, Plane, Texture } from "three";
import type { BuildingKind } from "../../model";
import type { MatKey } from "./kit";

type Lit = [color: string, roughness: number, metalness?: number];

interface Theme {
  lit: Record<Exclude<MatKey, "accent" | "accentSoft" | "line" | "glow" | "ledA" | "ledB">, Lit>;
  glow: string;
  ledB: string;
}

const THEMES: Record<BuildingKind, Theme> = {
  workshop: {
    lit: {
      floor: ["#1f242b", 0.68, 0.1],
      rug: ["#2c323b", 1],
      wall: ["#2c333d", 0.9],
      panel: ["#3a4350", 0.5, 0.2],
      dark: ["#161a21", 0.44, 0.3],
      metal: ["#7d8794", 0.36, 0.82],
      steel: ["#4a5462", 0.4, 0.7],
      wood: ["#8a6a48", 0.55],
      woodDark: ["#4c3a2a", 0.85],
      fabric: ["#33465a", 0.84],
      fabricAlt: ["#4a3d56", 0.95],
      plant: ["#3a7a58", 0.85],
      pot: ["#454b55", 0.8],
      white: ["#d5dde6", 0.4],
    },
    glow: "#e6f7ff",
    ledB: "#34d399",
  },
  office: {
    lit: {
      floor: ["#151824", 0.55, 0.2],
      rug: ["#1e2232", 1],
      wall: ["#232839", 0.85],
      panel: ["#2a3044", 0.48, 0.2],
      dark: ["#10131c", 0.44, 0.35],
      metal: ["#6a7186", 0.36, 0.82],
      steel: ["#363d52", 0.4, 0.7],
      wood: ["#6a523e", 0.5],
      woodDark: ["#3a2e26", 0.8],
      fabric: ["#2f3450", 0.84],
      fabricAlt: ["#46395f", 0.95],
      plant: ["#3d7d5e", 0.85],
      pot: ["#2a2f40", 0.6, 0.3],
      white: ["#dcdcf0", 0.4],
    },
    glow: "#efeaff",
    ledB: "#22d3ee",
  },
  home: {
    lit: {
      floor: ["#46321f", 0.6, 0.05],
      rug: ["#7a5240", 1],
      wall: ["#3d322b", 0.9],
      panel: ["#54453a", 0.6],
      dark: ["#241e1a", 0.5, 0.1],
      metal: ["#8a8078", 0.36, 0.8],
      steel: ["#9aa0a6", 0.35, 0.65],
      wood: ["#a27a52", 0.52],
      woodDark: ["#5a4030", 0.8],
      fabric: ["#86503c", 0.86],
      fabricAlt: ["#5f7058", 0.95],
      plant: ["#4f8f52", 0.8],
      pot: ["#b07a54", 0.85],
      white: ["#efe4d4", 0.6],
    },
    glow: "#ffd9a0",
    ledB: "#fb7185",
  },
};

export interface InteriorMaterials {
  solid: Record<MatKey, Material>;
  screen: MeshBasicMaterial;
  holo: MeshBasicMaterial;
  /** Base colours of the animated glow materials. */
  ledA: Color;
  ledB: Color;
}

/** Keys that glow (no shadows cast, unlit). */
export const GLOW_KEYS: ReadonlySet<MatKey> = new Set<MatKey>([
  "accent",
  "accentSoft",
  "line",
  "glow",
  "ledA",
  "ledB",
]);

/** `clip`: the building's side planes (./clipping.ts), so an orbit-cut wall takes its cap with it. */
export function createInteriorMaterials(
  id: BuildingKind,
  accent: string,
  atlas: Texture,
  clip: Plane[],
): InteriorMaterials {
  const t = THEMES[id];
  const solid = {} as Record<MatKey, Material>;
  for (const [key, [color, roughness, metalness = 0]] of Object.entries(t.lit) as [MatKey, Lit][]) {
    solid[key] = new MeshStandardMaterial({ color, roughness, metalness, name: `LWI_${key}` });
  }
  const basic = (color: Color | string, name: string) =>
    new MeshBasicMaterial({ color, toneMapped: false, name: `LWI_${name}` });
  const a = new Color(accent);
  solid.accent = basic(a, "accent");
  solid.accentSoft = basic(a.clone().multiplyScalar(0.42), "accentSoft");
  solid.line = basic(a.clone().multiplyScalar(0.16), "line");
  solid.glow = basic(t.glow, "glow");
  const ledA = a.clone();
  const ledB = new Color(t.ledB);
  solid.ledA = basic(ledA.clone(), "ledA");
  solid.ledB = basic(ledB.clone(), "ledB");
  const screen = new MeshBasicMaterial({
    map: atlas,
    vertexColors: true,
    toneMapped: false,
    name: "LWI_screen",
  });
  const holo = new MeshBasicMaterial({
    map: atlas,
    vertexColors: true,
    toneMapped: false,
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    name: "LWI_holo",
  });
  for (const m of [...Object.values(solid), screen, holo]) {
    m.clippingPlanes = clip;
    m.clipShadows = true;
  }
  return { solid, screen, holo, ledA, ledB };
}

export function disposeInteriorMaterials(m: InteriorMaterials): void {
  for (const mat of Object.values(m.solid)) mat.dispose();
  m.screen.dispose();
  m.holo.dispose();
}
