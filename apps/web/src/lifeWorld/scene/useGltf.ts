import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Suspends until the GLB loads; r3f caches it per URL. The models are not Draco or meshopt compressed. */
export function useGltf(url: string) {
  return useLoader(GLTFLoader, url);
}

export function preloadGltf(url: string): void {
  useLoader.preload(GLTFLoader, url);
}
