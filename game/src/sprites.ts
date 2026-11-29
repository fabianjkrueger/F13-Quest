/**
 * Client loader for F13 sprites: fetches the normalized SVG from the server,
 * crops it to its visible content, sizes it for its slot and returns an
 * object URL. SVG markup is only ever used as an <img> source.
 */
import { SLOTS, SPRITE_TIMEOUT_MS, WEAPON_GRIP_Y, WEAPON_ROTATE_RATIO } from "./config";
import { cropSvg, fitBox, readViewBox, type Box } from "./normalize";

export type Slot = keyof typeof SLOTS;

export interface LoadedSprite {
  word: string;
  url: string;
  w: number;
  h: number;
  /** Grip point (weapons only), in screen px inside the sprite. */
  grip?: { x: number; y: number };
  ms: number;
  bytes: number;
  cached: boolean;
}

export class SpriteUnavailable extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

interface SpriteResponse {
  word: string;
  svg: string;
  ms: number;
  bytes: number;
  cached: boolean;
}

const memo = new Map<string, Promise<LoadedSprite>>();

function svgUrl(svg: string) {
  return URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Bounding box of the non-transparent pixels, in the SVG's viewBox units. */
async function contentBox(svg: string): Promise<Box> {
  const vb = readViewBox(svg)!;
  const N = 256;
  const scale = N / Math.max(vb.w, vb.h);
  const cw = Math.max(1, Math.round(vb.w * scale));
  const ch = Math.max(1, Math.round(vb.h * scale));
  const url = svgUrl(svg);
  try {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch).data;
    let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        if (data[(y * cw + x) * 4 + 3]! < 16) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    if (x1 < 0) throw new SpriteUnavailable("SVG has no visible content", "empty");
    const pad = 1;
    x0 = Math.max(0, x0 - pad);
    y0 = Math.max(0, y0 - pad);
    x1 = Math.min(cw - 1, x1 + pad);
    y1 = Math.min(ch - 1, y1 + pad);
    return { x: vb.x + x0 / scale, y: vb.y + y0 / scale, w: (x1 - x0 + 1) / scale, h: (y1 - y0 + 1) / scale };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fetchSprite(word: string, cachedOnly: boolean): Promise<SpriteResponse> {
  const q = new URLSearchParams({ word });
  if (cachedOnly) q.set("cachedOnly", "1");
  let res: Response;
  try {
    res = await fetch(`/api/sprite?${q}`, { signal: AbortSignal.timeout(SPRITE_TIMEOUT_MS) });
  } catch (err) {
    throw new SpriteUnavailable(err instanceof Error ? err.message : "request failed", "network");
  }
  const body = (await res.json().catch(() => null)) as (SpriteResponse & { error?: { code: string; message: string } }) | null;
  if (!res.ok || !body?.svg) {
    throw new SpriteUnavailable(body?.error?.message ?? `HTTP ${res.status}`, body?.error?.code ?? `http_${res.status}`);
  }
  return body;
}

async function build(word: string, slot: Slot, cachedOnly: boolean): Promise<LoadedSprite> {
  const r = await fetchSprite(word, cachedOnly);
  const box = await contentBox(r.svg);
  const rotate = slot === "weapon" && box.w > box.h * WEAPON_ROTATE_RATIO;
  const cropped = cropSvg(r.svg, box, rotate);
  const size = fitBox(rotate ? box.h : box.w, rotate ? box.w : box.h, SLOTS[slot]);
  const sprite: LoadedSprite = { word: r.word, url: svgUrl(cropped), ...size, ms: r.ms, bytes: r.bytes, cached: r.cached };
  if (slot === "weapon") sprite.grip = { x: size.w / 2, y: size.h * WEAPON_GRIP_Y };
  return sprite;
}

/** Loads a generated sprite for a slot. With cachedOnly, nothing new is generated. */
export function loadSprite(word: string, slot: Slot, cachedOnly = false): Promise<LoadedSprite> {
  const key = `${slot}:${word.trim().toLowerCase()}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const p = build(word, slot, cachedOnly);
  memo.set(key, p);
  p.catch(() => memo.delete(key));
  return p;
}
