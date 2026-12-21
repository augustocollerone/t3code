import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { RoomOccupant } from "../../brief/types";
import { STATUS_COLOR } from "../status";
import { seatPositions, seatSpacing } from "./staging";

export function furniture(people: ReadonlyArray<RoomOccupant>) {
  const room = new Group();
  const solids: BufferGeometry[] = [];
  const lights: BufferGeometry[] = [];
  function box(
    color: string | Color,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    radius = 0,
    turn = 0,
  ) {
    const geometry = radius
      ? new RoundedBoxGeometry(w, h, d, 1, radius)
      : new BoxGeometry(w, h, d).toNonIndexed();
    geometry.rotateY(turn).translate(x, y, z);
    const colors = new Float32Array(geometry.getAttribute("position").count * 3);
    const tint = new Color(color);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    (typeof color === "string" ? solids : lights).push(geometry);
  }

  const solo = people.length === 1;
  const width = solo ? 2.05 : people.length * seatSpacing;
  box(new Color("#0e121b"), 0, -0.04, 0, 18, 0.08, 12);
  box("#2b3441", 0, 0.742, 0.9, width, 0.076, 0.83, 0.024);
  box("#151c29", 0, 0.673, 0.9, width - 0.045, 0.065, 0.77, 0.014);
  box("#485669", 0, 0.704, 0.9, width - 0.026, 0.009, 0.795);
  box("#111824", 0, 0.414, 1.147, width - 0.22, 0.48, 0.044, 0.014);
  for (const side of [-1, 1]) {
    box("#202837", side * (width / 2 - 0.12), 0.32, 0.9, 0.065, 0.64, 0.65, 0.018);
  }

  seatPositions(people.length).forEach((x, index) => {
    const status = people[index]!.status;
    const accent = new Color(STATUS_COLOR[status]);
    const frame = "#283447";
    box(frame, x, 0.445, 0, 0.61, 0.09, 0.51, 0.043);
    box(frame, x, 0.818, -0.24, 0.67, 0.83, 0.13, 0.065);
    box("#141c28", x, 0.84, -0.17, 0.61, 0.72, 0.06, 0.03);
    box(frame, x, 0.21, 0, 0.08, 0.42, 0.08);
    box(frame, x, 0.035, 0, 0.55, 0.07, 0.42, 0.03);
    box("#0f1722", x, 0.793, 0.663, 0.5, 0.026, 0.196, 0.01);
    for (let row = 0; row < 4; row++) {
      box("#46576b", x, 0.81, 0.597 + row * 0.043, 0.46, 0.012, 0.034, 0.005);
    }
    const mx = x + (solo ? 0.205 : 0.452 - x * 0.076);
    const w = solo ? 0.73 : 0.45;
    const turn = solo ? 0.21 : 0.68;
    const y = solo ? 1.08 : 0.991;
    const z = solo ? 1.072 : 1.0;
    box("#121b29", mx, 0.792, z, 0.33, 0.024, 0.235, 0.012, turn);
    box("#48586c", mx, 0.92, z, 0.063, 0.25, 0.052, 0.012, turn);
    box("#425167", mx, y, z, w, w * 0.57, 0.05, 0.022, turn);
    box(
      "#323e50",
      mx + 0.015 * Math.sin(turn),
      y,
      z + 0.015 * Math.cos(turn),
      w - 0.018,
      w * 0.57 - 0.018,
      0.041,
      0.018,
      turn,
    );
    if (status === "working") {
      box(
        accent.clone().multiplyScalar(0.55),
        mx - 0.026 * Math.sin(turn),
        y,
        z - 0.026 * Math.cos(turn),
        w - 0.012,
        w * 0.57 - 0.012,
        0.008,
        0,
        turn,
      );
    }
    const line = accent
      .clone()
      .multiplyScalar(status === "idle" ? 0.23 : status === "blocked" ? 0.5 : 0.9);
    box(
      line,
      mx + 0.037 * Math.sin(turn),
      y,
      z + 0.037 * Math.cos(turn),
      w * 0.3,
      0.012,
      0.005,
      0,
      turn,
    );
    const glow = new PointLight(
      accent,
      status === "working" ? 0.26 : status === "needs_review" ? 0.095 : 0.006,
      1.1,
    );
    glow.position.set(mx - 0.13, 0.969, z - 0.147);
    room.add(glow);
  });

  const surfaces = [
    new Mesh(
      mergeGeometries(solids),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.22 }),
    ),
    new Mesh(
      mergeGeometries(lights),
      new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    ),
  ];
  room.add(...surfaces);
  return {
    room,
    dispose() {
      for (const mesh of surfaces) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
