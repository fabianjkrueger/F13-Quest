/**
 * Pixel-art helpers: sprites are rows of palette characters, converted once
 * to PNG data URLs and shown with image-rendering: pixelated.
 */
import { PIXEL } from "./config";

export interface PixelSprite {
  url: string;
  /** Size in art pixels. */
  cols: number;
  rows: number;
  /** Size on screen. */
  w: number;
  h: number;
}

export type Palette = Record<string, string>;

export function canvas(cols: number, rows: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = cols;
  c.height = rows;
  return [c, c.getContext("2d")!];
}

export function drawRows(ctx: CanvasRenderingContext2D, rows: readonly string[], palette: Palette, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]!];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
}

/** Converts rows of palette characters into a sprite. All rows must have the same length. */
export function pixelSprite(rows: readonly string[], palette: Palette, scale = PIXEL): PixelSprite {
  const cols = rows[0]!.length;
  const bad = rows.findIndex((r) => r.length !== cols);
  if (bad >= 0) throw new Error(`Sprite row ${bad} has length ${rows[bad]!.length}, expected ${cols}`);
  const [c, ctx] = canvas(cols, rows.length);
  drawRows(ctx, rows, palette);
  return { url: c.toDataURL(), cols, rows: rows.length, w: cols * scale, h: rows.length * scale };
}

/** Deterministic pseudo-random numbers for repeatable backgrounds. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
