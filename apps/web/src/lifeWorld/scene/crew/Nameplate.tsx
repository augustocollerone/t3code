import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
} from "three";
import type { Camera, Group, WebGLRenderer } from "three";
import type { PlanRoom, Vec3 } from "../../layout";
import type { AgentStatus } from "../../model";
import { ROOM_SIGN_TOP } from "../camera/poses";
import { useRuntime } from "../state/context";
import type { BuildingFx, SceneRuntime } from "../state/runtime";
import type { Member } from "./CrewMember";
import type { PetPlacement, PetOverflow } from "./pet";
import { characterHeadHeight, uiScale } from "./identity";
import { createAtlas, paintTag, paintPet, paintOverflow, SIDE } from "./atlas";
import type { Tile } from "./atlas";
import { layoutTags, tagText, overlaps } from "./tags";
import type { Rect } from "./tags";

interface Props {
  members: Member[];
  rooms: ReadonlyMap<string, PlanRoom>;
  pets: PetPlacement[];
  overflow: PetOverflow[];
  accent: string;
  fx: BuildingFx;
  reduced: boolean;
}

interface Label {
  point: Vec3;
  tile: Tile;
  status?: AgentStatus;
  priority: number;
  dim: boolean;
  radius: number;
}

function createPlates(gl: WebGLRenderer, accent: string, runtime: SceneRuntime) {
  const atlas = createAtlas(gl, accent);
  const capacity = 256;
  const plane = new PlaneGeometry();
  const rect = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const region = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const effect = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  plane.setAttribute("bounds", rect);
  plane.setAttribute("region", region);
  plane.setAttribute("effect", effect);
  const viewport = new Vector2();
  const time = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { atlas: { value: atlas.map }, viewport: { value: viewport }, time },
    vertexShader: `
      attribute vec4 bounds, region;
      attribute vec3 effect;
      uniform vec2 viewport;
      uniform float time;
      varying vec2 sampleAt;
      varying float alpha;
      void main() {
        sampleAt = region.xy + vec2(uv.x,1.-uv.y)*region.zw;
        alpha = effect.x;
        float c=cos(effect.y), s=sin(effect.y);
        vec2 offset = mat2(c,s,-s,c)*(vec2(position.x,-position.y)*bounds.zw);
        if(effect.z==1.) offset *= 1.+.09*sin(time*4.);
        if(effect.z==2.) offset.y += 3.*sin(time*3.8);
        vec2 screen = (bounds.xy+offset)/viewport;
        gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 sampleAt;
      varying float alpha;
      void main(){
        vec4 color=texture2D(atlas,sampleAt);
        if(alpha<.5)color.rgb=mix(color.rgb,vec3(dot(color.rgb,vec3(.21,.72,.07))),.7);
        gl_FragColor=vec4(color.rgb,color.a*alpha);
      }`,
  });
  const mesh = new InstancedMesh(plane, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 110;
  let labels: Label[] = [];
  let signs: PlanRoom[] = [];
  let flags: PetPlacement[] = [];
  let dirty = true;
  function sync({ members, pets, overflow, rooms }: Props) {
    signs = Array.from(rooms.values());
    labels = [];
    let big = 0;
    for (const [i, { agent, seat, selected, focused, dim }] of members.entries()) {
      const full = selected || focused;
      const text = tagText(agent, full);
      const x = full ? big++ * 380 : (i % 4) * 256;
      const y = full ? 320 : Math.floor(i / 4) * 40;
      const tile = atlas.cell(x, y, JSON.stringify([text, focused, selected]), (ctx) =>
        paintTag(ctx, text, full, focused, selected ? accent : "#8cecff"),
      );
      const [px, py, pz] = seat.position;
      // The working and blocked clips lean the helmet forward over the keyboard.
      const reach = focused
        ? 0.12
        : agent.status === "working" || agent.status === "blocked"
          ? 0.24
          : 0;
      labels.push({
        point: [
          px + Math.sin(seat.yaw) * reach,
          py + characterHeadHeight(seat.pose),
          pz + Math.cos(seat.yaw) * reach,
        ],
        tile,
        dim,
        priority: selected ? 4 : focused ? 3 : dim ? 0 : 1,
        radius: full ? 0.42 : 0.36,
        status: agent.status,
      });
    }
    flags = pets.filter((p) => p.needsApproval);
    let mini = 0;
    for (const p of pets) {
      if (!p.selected && !p.focused) continue;
      const tile = atlas.cell(
        mini++ * 260,
        405,
        JSON.stringify([p.title, p.status, p.selected]),
        (ctx) => paintPet(ctx, p.title, p.status, p.selected ? accent : "#8cecff"),
      );
      const [x, y, z] = p.position;
      labels.push({
        point: [x, y + 0.14, z],
        tile,
        dim: false,
        priority: p.selected ? 4 : 3,
        radius: 0.14,
      });
    }
    for (const [i, o] of overflow.entries()) {
      const tile = atlas.cell((i % 16) * 64, 480 + Math.floor(i / 16) * 32, String(o.more), (ctx) =>
        paintOverflow(ctx, o.more),
      );
      labels.push({ point: o.position, tile, dim: o.dim, priority: 2, radius: 0 });
    }
    atlas.finish();
    dirty = true;
  }
  function quad(
    tile: Tile,
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 1,
    angle = 0,
    motion = 0,
  ) {
    const i = mesh.count++;
    rect.setXYZW(i, x, y, w, h);
    region.setXYZW(
      i,
      (tile.x + 0.25) / SIDE,
      (tile.y + 0.25) / SIDE,
      (tile.w - 0.5) / SIDE,
      (tile.h - 0.5) / SIDE,
    );
    effect.setXYZ(i, alpha, angle, motion);
  }
  let panels: Rect[] = [];
  function measurePanels() {
    const root = runtime.hud.root;
    if (!root) return [];
    const origin = root.getBoundingClientRect();
    const elements = root.querySelectorAll(
      '[data-lw~="bhead"],[data-lw~="target-card"],[data-lw~="rail"]',
    );
    return Array.from(elements, (el) => {
      const box = el.getBoundingClientRect();
      return {
        x: Math.floor(box.left - origin.left),
        y: Math.floor(box.top - origin.top),
        w: Math.ceil(box.width) + 1,
        h: Math.ceil(box.height) + 1,
      };
    });
  }
  const previous = new Matrix4();
  const matrix = new Matrix4();
  const v = new Vector4();
  function project(point: Vec3) {
    v.set(point[0], point[1], point[2], 1).applyMatrix4(matrix);
    return {
      x: Math.round(((1 + v.x / v.w) * viewport.x) / 2),
      y: Math.round(((1 - v.y / v.w) * viewport.y) / 2),
    };
  }

  function draw(camera: Camera, width: number, height: number, t: number, cut: number) {
    mesh.visible = cut >= 0.8;
    if (!mesh.visible) return;
    time.value = t;
    mesh.updateWorldMatrix(true, false);
    matrix
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(mesh.matrixWorld);
    if (
      !dirty &&
      viewport.x === width &&
      viewport.y === height &&
      matrix.elements.every((n, i) => Math.abs(n - previous.elements[i]!) < 0.0001)
    )
      return;
    if (dirty || viewport.x !== width || viewport.y !== height) panels = measurePanels();
    previous.copy(matrix);
    dirty = false;
    viewport.set(width, height);
    mesh.count = 0;
    const scale = uiScale(width, height);
    const obstacles: Rect[] = [...panels];
    const bodies: Rect[] = [];
    // RoomSign is a world-sized billboard at the back of each table.
    for (const room of signs) {
      const [cx, cy, cz] = room.center;
      const { x, y } = project([cx, cy + ROOM_SIGN_TOP - 0.37, cz - room.depth / 2 + 0.25]);
      if (v.w <= 0) continue;
      const px = (height * camera.projectionMatrix.elements[5]!) / (2 * v.w);
      const w = Math.ceil(px * (room.size === "S" ? 2 : 2.5) * 1.1);
      const h = Math.ceil(px * (room.size === "S" ? 0.62 : 0.7) * 1.1);
      obstacles.push({ x: x - Math.ceil(w / 2), y: y - Math.ceil(h / 2), w, h });
    }
    const requests = [];
    for (const label of labels) {
      const { x, y } = project(label.point);
      if (v.w <= 0 || x < 0 || x > width || y < 0 || y > height) continue;
      const radius = Math.ceil(
        (label.radius * height * camera.projectionMatrix.elements[5]!) / (2 * v.w),
      );
      const selected = label.priority === 4;
      const icon = Math.round((selected ? 40 : 29) * scale);
      const markerY = y - radius - icon / 2 - 3;
      if (radius) {
        obstacles.push({ x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 });
        if (label.status) {
          const body = { x: x - radius, y: y + radius, w: radius * 2, h: Math.round(radius * 1.7) };
          if (selected) obstacles.push(body);
          else bodies.push(body);
        }
      }
      const s = scale * (label.priority >= 3 ? 1.25 : 1);
      const w = Math.round(label.tile.w * s);
      const h = Math.round(label.tile.h * s);
      const anchor = radius ? markerY - icon / 2 - 4 : y + h / 2;
      requests.push({
        label,
        x: Math.round(x - w / 2),
        y: Math.round(anchor - h),
        w,
        h,
        priority: label.priority,
        cx: x,
        markerX: x,
        cy: y,
        markerY,
        icon,
        radius,
      });
    }
    for (const item of requests.toSorted((a, b) => b.priority - a.priority)) {
      const { cx, cy, label, icon, radius } = item;
      if (!radius || (!label.status && label.priority !== 4)) continue;
      const selected = label.priority === 4;
      const left = Math.ceil(icon * (selected && label.status ? 1.6 : 0.55));
      const w = left + Math.ceil(icon * (selected ? 0.75 : 0.55));
      const top = { x: cx - left, y: item.markerY - icon / 2, w, h: icon };
      const choices = [top];
      if (!selected) {
        for (const side of [-1, 1])
          choices.push({
            ...top,
            x: side < 0 ? cx - radius - w - 3 : cx + radius + 3,
            y: cy - radius,
          });
      }
      const marker = choices.find((box) => !obstacles.some((o) => overlaps(box, o, 1))) ?? top;
      item.markerX = marker.x + left;
      item.markerY = marker.y + icon / 2;
      item.x += item.markerX - cx;
      item.y = Math.round(item.markerY - icon / 2 - 4 - item.h);
      obstacles.push(marker);
    }
    const bounds = {
      x: Math.round(18 * scale),
      y: Math.round(90 * scale),
      w: width - Math.round(36 * scale),
      h: height - Math.round(190 * scale),
    };
    const placed = layoutTags(requests, bounds, obstacles, Math.ceil(5 * scale), bodies);
    for (const { tag, rect: r } of placed) {
      const x = Math.max(r.x + 8, Math.min(r.x + r.w - 8, tag.markerX));
      const y = Math.max(r.y, Math.min(r.y + r.h, tag.markerY));
      const endY =
        y > tag.cy && Math.abs(x - tag.cx) < tag.radius ? tag.cy + tag.radius : tag.markerY;
      const dx = x - tag.markerX,
        dy = y - endY;
      if (tag.radius && Math.hypot(dx, dy) > tag.icon * 0.6)
        quad(
          atlas.line,
          (x + tag.markerX) / 2,
          (y + endY) / 2,
          Math.hypot(dx, dy),
          3 * scale,
          tag.label.dim ? 0.4 : 0.92,
          Math.atan2(dy, dx),
        );
    }
    for (const p of flags) {
      const { x, y } = project(p.position);
      if (v.w > 0)
        quad(
          atlas.flag,
          x + 10 * scale,
          y - (0.22 * height * camera.projectionMatrix.elements[5]!) / (2 * v.w) - 10 * scale,
          18 * scale,
          21 * scale,
          p.dim ? 0.55 : 1,
        );
    }
    for (const { tag, rect: r } of placed.reverse()) {
      const { label, icon, markerY, markerX } = tag;
      if (label.status) {
        quad(
          atlas.icons[label.status],
          markerX - (label.priority === 4 ? icon : 0),
          markerY,
          icon,
          icon,
          label.dim ? 0.62 : 1,
          0,
          label.status === "needs_review" ? 1 : 0,
        );
      }
      if (label.priority === 4)
        quad(atlas.arrow, markerX, markerY, icon * 1.35, icon * 0.75, 1, 0, 2);
      quad(label.tile, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, label.dim ? 0.35 : 1);
    }
    rect.needsUpdate = region.needsUpdate = effect.needsUpdate = true;
  }
  return {
    mesh,
    sync,
    draw,
    dispose() {
      plane.dispose();
      mesh.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}

export function Nameplates(props: Props) {
  const runtime = useRuntime();
  const gl = useThree((s) => s.gl);
  const root = useRef<Group>(null);
  const plates = useRef<ReturnType<typeof createPlates> | null>(null);
  const { accent } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the tag atlas and billboard batch on the WebGL renderer
  useLayoutEffect(() => {
    const layer = createPlates(gl, accent, runtime);
    plates.current = layer;
    root.current!.add(layer.mesh);
    return () => {
      layer.mesh.removeFromParent();
      layer.dispose();
      plates.current = null;
    };
  }, [gl, accent, runtime]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- repaint changed canvas cells after model or cursor updates
  useLayoutEffect(() => plates.current?.sync(props), [props]);
  useFrame(({ camera, size, clock }) =>
    plates.current?.draw(
      camera,
      size.width,
      size.height,
      props.reduced ? 0 : clock.elapsedTime,
      props.fx.cut,
    ),
  );
  return <group ref={root} name="Crew_Tags" />;
}
