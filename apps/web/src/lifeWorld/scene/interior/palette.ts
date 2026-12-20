/**
 * Interior themes and the five shared bucket materials (./kit.ts) of a mounted interior. Lit
 * buckets are MeshStandard (characters use the same lighting); glow is unlit MeshBasic with tone
 * mapping off so accent hues stay exact; glass is a faint see-through tint. All use vertex colours.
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
import type { Bucket, KitPalette, MatKey, Swatch } from "./kit";

type Lit = [color: string, roughness: number, metalness?: number];
type GlowKey = "accent" | "accentSoft" | "line" | "glow" | "ledA" | "ledB" | "window" | "glass";

interface Theme {
  lit: Record<Exclude<MatKey, GlowKey>, Lit>;
  glow: string;
  ledB: string;
  /** Lit window panes of the procedural storeys. */
  window: string;
  glass: string;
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
    window: "#1c4652",
    glass: "#9fdcf0",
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
    window: "#2c2756",
    glass: "#b9b0f5",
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
    window: "#5c3d16",
    glass: "#ffe2bd",
  },
};

/** Lit colours map to a bucket by finish: rough stays matte, metallic goes metal, the rest satin. */
function bucketOf([, roughness, metalness = 0]: Lit): Bucket {
  if (metalness >= 0.6) return "metal";
  return roughness >= 0.8 ? "matte" : "satin";
}

/** Theme colours of one building kind as kit swatches (no GPU resources). */
export function themePalette(kind: BuildingKind, accent: string): KitPalette {
  const t = THEMES[kind];
  const out = {} as Record<MatKey, Swatch>;
  for (const [key, lit] of Object.entries(t.lit) as [Exclude<MatKey, GlowKey>, Lit][]) {
    out[key] = { bucket: bucketOf(lit), color: new Color(lit[0]) };
  }
  const a = new Color(accent);
  const glow = (color: Color) => ({ bucket: "glow" as const, color });
  out.accent = glow(a.clone());
  out.accentSoft = glow(a.clone().multiplyScalar(0.42));
  out.line = glow(a.clone().multiplyScalar(0.16));
  out.glow = glow(new Color(t.glow));
  out.ledA = glow(a.clone());
  out.ledB = glow(new Color(t.ledB));
  out.window = glow(new Color(t.window));
  out.glass = { bucket: "glass", color: new Color(t.glass) };
  return out;
}

export interface InteriorMaterials {
  buckets: Record<Bucket, Material>;
  screen: MeshBasicMaterial;
  holo: MeshBasicMaterial;
}

/** The five shared materials every kit set draws with (vertex colours). */
export function createBucketMaterials(): Record<Bucket, Material> {
  const std = (roughness: number, metalness: number, name: string) =>
    new MeshStandardMaterial({ vertexColors: true, roughness, metalness, name: `LWI_${name}` });
  return {
    matte: std(0.88, 0, "matte"),
    satin: std(0.55, 0.15, "satin"),
    metal: std(0.38, 0.78, "metal"),
    glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: "LWI_glow" }),
    glass: new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      name: "LWI_glass",
    }),
  };
}

/** `clip`: the building's side planes (./clipping.ts), so an orbit-cut wall takes its cap with it. */
export function createInteriorMaterials(atlas: Texture, clip: Plane[]): InteriorMaterials {
  const buckets = createBucketMaterials();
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
  for (const m of [...Object.values(buckets), screen, holo]) {
    m.clippingPlanes = clip;
    m.clipShadows = true;
  }
  return { buckets, screen, holo };
}

export function disposeInteriorMaterials(m: InteriorMaterials): void {
  for (const mat of Object.values(m.buckets)) mat.dispose();
  m.screen.dispose();
  m.holo.dispose();
}
