import {
  Color,
  DataTexture,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from "three";
import { DESK_HEIGHT, DESK_REACH } from "../../layout";
import { STATUS_COLOR } from "../status";
import type { Member } from "./CrewMember";

export function createFloorLights(capacity: number) {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const distance = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    data.fill(255 * Math.max(0, 1 - distance) ** 1.5, i * 4, i * 4 + 4);
  }
  const alphaMap = new DataTexture(data, 64, 64);
  alphaMap.minFilter = alphaMap.magFilter = LinearFilter;
  alphaMap.needsUpdate = true;
  const material = new MeshBasicMaterial({
    alphaMap,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material,
    capacity * 2,
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const color = new Color();
  const matrix = new Matrix4();
  const scale = new Vector3();
  return {
    mesh,
    sync(members: Member[]) {
      let i = 0;
      for (const { agent, seat, dim } of members) {
        const [x, y, z] = seat.position;
        mesh.setMatrixAt(i, matrix.makeTranslation(x, y + 0.012, z));
        mesh.setColorAt(i++, color.setScalar(0));
        const offset = seat.roomId ? 0.49 : DESK_REACH + 0.2;
        matrix.makeRotationY(seat.yaw).scale(scale.set(0.95, 1, 0.62));
        matrix.setPosition(
          x + Math.sin(seat.yaw) * offset,
          y + DESK_HEIGHT + 0.034,
          z + Math.cos(seat.yaw) * offset,
        );
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(
          i++,
          color.set(STATUS_COLOR[agent.status]).multiplyScalar(dim ? 0.08 : 0.55),
        );
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      mesh.geometry.dispose();
      material.dispose();
      alphaMap.dispose();
    },
  };
}
