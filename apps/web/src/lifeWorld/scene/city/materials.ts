import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from "three";

const std = (
  color: string,
  roughness: number,
  metalness = 0,
  extra: Partial<MeshStandardMaterial> = {},
) => Object.assign(new MeshStandardMaterial({ color, roughness, metalness }), extra);

/** Materials of the procedural floors stacked on a facade, in the building's accent. */
export function createStackPalette(accent: string) {
  const a = new Color(accent);
  return {
    slab: std("#181d25", 0.9),
    frame: std("#2c3440", 0.42, 0.65),
    glass: std("#0d141c", 0.2, 0.1, {
      emissive: a.clone(),
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.85,
      side: DoubleSide,
    }),
    neon: new MeshBasicMaterial({ color: a.clone(), toneMapped: false }),
  };
}

export type StackPalette = ReturnType<typeof createStackPalette>;

export function disposeStackPalette(p: StackPalette): void {
  for (const m of Object.values(p)) m.dispose();
}
