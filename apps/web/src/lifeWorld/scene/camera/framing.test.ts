import { describe, expect, it } from "vite-plus/test";
import { PerspectiveCamera, Vector3 } from "three";
import { INTERIOR } from "../../layout";
import { orbitPosition } from "./cameraMath";
import type { OrbitPose } from "./cameraMath";
import { frameBox, safeNdc } from "./framing";
import { HEAD_HEIGHT, INTERIOR_SAFE, INTERIOR_VIEW, interiorBox, interiorPose } from "./poses";

const slot = { x: 16, z: -7, row: 0 };
const pose = (): OrbitPose => ({ tx: 0, ty: 0, tz: 0, yaw: 0, pitch: 0, dist: 0 });

function project(p: OrbitPose, width: number, height: number, points: Vector3[]) {
  const camera = new PerspectiveCamera(40, width / height, 0.5, 600);
  const at = orbitPosition(p, { x: 0, y: 0, z: 0 });
  camera.position.set(at.x, at.y, at.z);
  camera.lookAt(p.tx, p.ty, p.tz);
  camera.updateMatrixWorld();
  return points.map((v) => v.clone().project(camera));
}

describe("interior framing", () => {
  it.each([0.9, 1.15, 1.78, 2.4])(
    "keeps the whole floor and head height inside the safe area at aspect %s",
    (aspect) => {
      const height = 1000;
      const width = Math.round(height * aspect);
      const view = { width, height, fov: 40 };
      const floor = 1;
      const box = interiorBox(slot, [0.3, 0.75], floor, null);
      expect(box.maxX - box.minX).toBeGreaterThanOrEqual(INTERIOR.maxX - INTERIOR.minX);
      expect(box.maxY - box.minY).toBeCloseTo(HEAD_HEIGHT);
      const p = interiorPose(slot, "office", [0.3, 0.75], floor, null, 0, 0, view, pose());
      expect(p.pitch).toBeGreaterThan(0.87);
      expect(p.pitch).toBeLessThan(1.02);
      const corners: Vector3[] = [];
      for (const x of [box.minX, box.maxX])
        for (const y of [box.minY, box.maxY])
          for (const z of [box.minZ, box.maxZ]) corners.push(new Vector3(x, y, z));
      const ndc = project(p, width, height, corners);
      const [xLo, xHi, yLo, yHi] = safeNdc(view, INTERIOR_SAFE);
      for (const v of ndc) {
        expect(v.x).toBeGreaterThanOrEqual(xLo - 1e-3);
        expect(v.x).toBeLessThanOrEqual(xHi + 1e-3);
        expect(v.y).toBeGreaterThanOrEqual(yLo - 1e-3);
        expect(v.y).toBeLessThanOrEqual(yHi + 1e-3);
      }
      // Tight: the floor fills the safe area along at least one axis.
      const spanX = Math.max(...ndc.map((v) => v.x)) - Math.min(...ndc.map((v) => v.x));
      const spanY = Math.max(...ndc.map((v) => v.y)) - Math.min(...ndc.map((v) => v.y));
      expect(Math.max(spanX / (xHi - xLo), spanY / (yHi - yLo))).toBeGreaterThan(0.98);
    },
  );

  it("needs more distance in a narrow pane", () => {
    const box = interiorBox(slot, [0, 0], 0, null);
    const { yaw, pitch } = INTERIOR_VIEW.home;
    const wide = frameBox(
      box,
      yaw,
      pitch,
      { width: 1920, height: 1080, fov: 40 },
      INTERIOR_SAFE,
      pose(),
    );
    const narrow = frameBox(
      box,
      yaw,
      pitch,
      { width: 900, height: 1000, fov: 40 },
      INTERIOR_SAFE,
      pose(),
    );
    expect(narrow.dist).toBeGreaterThan(wide.dist);
  });

  it("keeps a focus box on the floor near the walls", () => {
    const box = interiorBox(slot, [0, 0], 0, { x: 99, z: -99, halfW: 2, halfD: 1.5 });
    expect(box.maxX).toBeCloseTo(slot.x + INTERIOR.maxX + 0.15);
    expect(box.minZ).toBeCloseTo(slot.z + INTERIOR.minZ - 0.15);
  });
});
