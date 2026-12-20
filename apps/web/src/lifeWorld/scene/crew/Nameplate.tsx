import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { CanvasTexture, LinearFilter, MathUtils, SRGBColorSpace } from "three";
import type { Camera, Sprite } from "three";
import type { WorldAgent } from "../../model";
import type { BuildingFx } from "../state/runtime";
import { COMPANY_STYLE, STATUS_COLOR, STATUS_TAG } from "../status";
import { uiScale } from "./identity";

const HEIGHT = 60;
const TITLE = "700 18px Inter Variable, Inter, system-ui, sans-serif";
const LABEL = "700 14px Inter Variable, Inter, system-ui, sans-serif";
const MONO = "700 15px ui-monospace, SFMono-Regular, Menlo, monospace";

function shorten(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

export interface TagContent {
  readonly title: string;
  readonly status: WorldAgent["status"];
  readonly company: WorldAgent["model"]["company"];
  readonly model: string;
  readonly pets: number;
}

export function modelLine(agent: WorldAgent): string {
  return agent.model.harness ? `${agent.model.label} · ${agent.model.harness}` : agent.model.label;
}

/** Two canvas textures per tag, quiet and selected, so a cursor hop only swaps maps. */
function drawTag(content: TagContent, accent: string) {
  const measure = document.createElement("canvas").getContext("2d")!;
  const company = COMPANY_STYLE[content.company];
  const title = shorten(content.title, 26);
  const status = STATUS_TAG[content.status];
  const signal = STATUS_COLOR[content.status];
  measure.font = TITLE;
  const titleWidth = 30 + measure.measureText(title).width;
  measure.font = LABEL;
  const statusWidth = 24 + measure.measureText(status).width;
  measure.font = MONO;
  const chipWidth = content.pets ? 33 + measure.measureText(`×${content.pets}`).width : 0;
  const modelWidth = Math.min(190, measure.measureText(content.model).width);
  const width = 24 + Math.ceil(Math.max(titleWidth + chipWidth, statusWidth + modelWidth + 16));

  function paint(selected: boolean): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = HEIGHT * 2;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(2, 2);
    ctx.fillStyle = selected ? "#172437" : "#060c17";
    ctx.fillRect(0, 0, width, HEIGHT);
    ctx.strokeStyle = selected ? accent : "#62738d";
    ctx.lineWidth = selected ? 2.5 : 1;
    const inset = ctx.lineWidth / 2;
    ctx.strokeRect(inset, inset, width - 2 * inset, HEIGHT - 2 * inset);
    ctx.fillStyle = signal;
    ctx.fillRect(2, 2, 3, HEIGHT - 4);
    ctx.fillStyle = company.color;
    ctx.fillRect(12, 7, 23, 23);
    ctx.fillStyle = company.ink;
    ctx.font = "900 17px Inter Variable, Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(company.mark, 23.5, 25);
    ctx.textAlign = "left";
    ctx.fillStyle = selected ? "#ffffff" : "#dfe8f5";
    ctx.font = TITLE;
    ctx.fillText(title, 42, 25);
    if (content.pets) {
      const x = width - 5 - chipWidth;
      ctx.fillStyle = selected ? accent : "#bfcee2";
      ctx.fillRect(x, 13, 14, 11);
      ctx.fillRect(x + 6, 10, 2, 4);
      ctx.font = MONO;
      ctx.fillText(`×${content.pets}`, x + 18, 24);
      ctx.fillStyle = "#101927";
      ctx.fillRect(x + 3, 16, 2, 5);
      ctx.fillRect(x + 9, 16, 2, 5);
    }
    ctx.fillStyle = signal;
    ctx.beginPath();
    ctx.arc(17, 44, 4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.font = LABEL;
    ctx.fillText(status, 27, 49);
    ctx.fillStyle = selected ? "#ffffff" : "#d1ddec";
    ctx.font = MONO;
    ctx.fillText(content.model, width - modelWidth - 11, 49, modelWidth);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = LinearFilter;
    return map;
  }

  return { quiet: paint(false), active: paint(true), width };
}

interface TagState {
  emphasis: number;
}

function stepTag(
  sprite: Sprite | null,
  state: TagState,
  fx: BuildingFx,
  selected: boolean,
  width: number,
  camera: Camera,
  viewWidth: number,
  viewHeight: number,
  dt: number,
): void {
  if (!sprite) return;
  sprite.visible = fx.cut >= 0.8;
  if (!sprite.visible) return;
  state.emphasis = MathUtils.damp(state.emphasis, selected ? 1 : 0, 24, dt);
  sprite.material.opacity = 0.9 + 0.1 * state.emphasis;
  // Perspective attenuation is off: a camera-space unit spans half the viewport times P[1,1].
  const scale = uiScale(viewWidth, viewHeight) * (1 + 0.2 * state.emphasis);
  const unit = (2 * scale) / (viewHeight * camera.projectionMatrix.elements[5]!);
  sprite.scale.set(width * unit, HEIGHT * unit, 1);
}

/** Screen-sized agent tag: company, title, sub-agent count, status and model. */
export function Nameplate({
  title,
  status,
  company,
  model,
  pets,
  selected,
  accent,
  y,
  fx,
}: TagContent & {
  selected: boolean;
  accent: string;
  y: number;
  fx: BuildingFx;
}) {
  const sprite = useRef<Sprite>(null);
  const { quiet, active, width } = drawTag({ title, status, company, model, pets }, accent);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees the tag's canvas textures on the GPU
  useEffect(
    () => () => {
      quiet.dispose();
      active.dispose();
    },
    [quiet, active],
  );
  const state = useRef<TagState>({ emphasis: selected ? 1 : 0 });
  useFrame(({ camera, size }, delta) =>
    stepTag(
      sprite.current,
      state.current,
      fx,
      selected,
      width,
      camera,
      size.width,
      size.height,
      delta,
    ),
  );
  return (
    <sprite
      ref={sprite}
      position={[0, y, 0]}
      center={[0.5, 0]}
      renderOrder={selected ? 101 : 100}
      frustumCulled={false}
    >
      <spriteMaterial
        map={selected ? active : quiet}
        toneMapped={false}
        sizeAttenuation={false}
        depthTest={false}
        depthWrite={false}
        transparent
      />
    </sprite>
  );
}
