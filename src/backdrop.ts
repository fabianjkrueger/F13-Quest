/** Parallax background layers and ground, drawn as low-resolution pixel art from a theme palette. */
import { PIXEL, WORLD, type Theme } from "./config";
import { canvas, seeded } from "./pixelart";

export interface Layer {
  url: string;
  cols: number;
  rows: number;
  /** Screen y of the layer's top edge. */
  top: number;
  /** Fraction of the scroll speed. */
  speed: number;
}

const TAU = Math.PI * 2;

/** Pixel stars instead of clouds (space theme). */
function stars(t: Theme): Layer {
  const W = 160;
  const H = 70;
  const [c, ctx] = canvas(W, H);
  const rand = seeded(11);
  for (let i = 0; i < 55; i++) {
    const x = Math.floor(rand() * W);
    const y = Math.floor(rand() * H);
    ctx.fillStyle = rand() < 0.3 ? t.cloud : t.cloudShade;
    ctx.fillRect(x, y, 1, 1);
    if (rand() < 0.12) {
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
  return { url: c.toDataURL(), cols: W, rows: H, top: 0, speed: 0.03 };
}

function clouds(t: Theme): Layer {
  if (t.stars) return stars(t);
  const [c, ctx] = canvas(192, 36);
  const rand = seeded(7);
  const blobs = [
    [20, 14, 14, 5],
    [30, 11, 9, 5],
    [90, 22, 18, 5],
    [102, 18, 9, 5],
    [150, 9, 12, 4],
    [160, 7, 7, 4],
  ];
  for (const [cx, cy, rx, ry] of blobs) {
    for (let y = -ry!; y <= ry!; y++)
      for (let x = -rx!; x <= rx!; x++) {
        if ((x / rx!) ** 2 + (y / ry!) ** 2 > 1 + rand() * 0.05) continue;
        ctx.fillStyle = y > ry! * 0.45 ? t.cloudShade : t.cloud;
        ctx.fillRect(cx! + x, cy! + y, 1, 1);
      }
  }
  return { url: c.toDataURL(), cols: 192, rows: 36, top: 30, speed: 0.06 };
}

function mountains(t: Theme): Layer {
  const W = 240;
  const H = 64;
  const [c, ctx] = canvas(W, H);
  const height = (x: number) =>
    26 + 13 * Math.sin((TAU * 2 * x) / W) + 9 * Math.sin((TAU * 5 * x) / W + 1) + 5 * Math.abs(Math.sin((TAU * 7 * x) / W + 2));
  for (let x = 0; x < W; x++) {
    const h = Math.round(height(x));
    const top = H - h;
    const falling = height(x + 1) < height(x);
    for (let y = top; y < H; y++) {
      const snowy = h > 40 && y < top + Math.max(2, (h - 40) / 2);
      ctx.fillStyle = snowy ? t.snow : falling ? t.mountainShade : t.mountain;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return { url: c.toDataURL(), cols: W, rows: H, top: WORLD.groundY - H * PIXEL, speed: 0.12 };
}

function castleHills(t: Theme): Layer {
  const W = 320;
  const H = 52;
  const [c, ctx] = canvas(W, H);
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const height = (x: number) => 12 + 6 * Math.sin((TAU * x) / W + 0.4) + 3 * Math.sin((TAU * 3 * x) / W);

  // Castle on the hill
  const base = H - Math.round(height(232));
  const tower = (x: number, w: number, h: number) => {
    px(x, base - h, w, h, t.castle);
    px(x + w - 2, base - h, 2, h, t.castleShade);
    for (let i = 0; i < w; i += 2) px(x + i, base - h - 2, 1, 2, t.castle);
    // cone roof
    const steps = Math.ceil(w / 2) + 1;
    for (let i = 0; i < steps; i++) px(x - 1 + i, base - h - 2 - (i + 1) * 2, w + 2 - 2 * i, 2, t.roof);
    // flag
    const fx = x + Math.floor(w / 2);
    const ftop = base - h - (Math.ceil(w / 2) + 1) * 2 - 8;
    px(fx, ftop, 1, 6, "#1a1424");
    px(fx + 1, ftop, 3, 2, t.roof);
    px(fx, base - h + 3, 1, 2, "#1a1424");
  };
  // curtain wall
  px(212, base - 12, 42, 12, t.castle);
  px(212, base - 12, 42, 1, t.castleLight);
  for (let i = 212; i < 254; i += 3) px(i, base - 14, 2, 2, t.castle);
  for (let i = 216; i < 252; i += 6) px(i, base - 8, 1, 2, "#1a1424");
  px(229, base - 6, 6, 6, "#1a1424"); // gate
  px(230, base - 7, 4, 1, "#1a1424");
  tower(205, 8, 20);
  tower(251, 8, 20);
  tower(226, 12, 26);

  // watchtower on the far left
  const wb = H - Math.round(height(60));
  px(58, wb - 16, 6, 16, t.castleShade);
  px(58, wb - 16, 2, 16, t.castle);
  for (let i = 57; i < 65; i += 2) px(i, wb - 18, 1, 2, t.castleShade);
  px(60, wb - 12, 1, 2, "#1a1424");

  // hills in front of the building bases
  for (let x = 0; x < W; x++) {
    const top = H - Math.round(height(x));
    px(x, top, 1, H - top, t.hill);
    px(x, top, 1, 1, t.grassLight);
    if (height(x + 1) < height(x)) px(x, top + 1, 1, H - top - 1, t.hillShade);
  }
  return { url: c.toDataURL(), cols: W, rows: H, top: WORLD.groundY - H * PIXEL, speed: 0.3 };
}

function forest(t: Theme): Layer {
  const W = 120;
  const H = 30;
  const [c, ctx] = canvas(W, H);
  const rand = seeded(42);
  ctx.fillStyle = t.treeShade;
  ctx.fillRect(0, H - 5, W, 5);
  for (let cx = 4; cx < W; cx += 8 + Math.floor(rand() * 6)) {
    const h = 12 + Math.floor(rand() * 13);
    const top = H - 3 - h;
    ctx.fillStyle = "#4a2c18";
    ctx.fillRect(cx, H - 5, 1, 3);
    for (let y = 0; y < h; y++) {
      const half = Math.floor(((y % 6) + y / 2.2) / 1.6) + 1;
      ctx.fillStyle = t.tree;
      ctx.fillRect(cx - half, top + y, half, 1);
      ctx.fillStyle = t.treeShade;
      ctx.fillRect(cx, top + y, half + 1, 1);
    }
  }
  return { url: c.toDataURL(), cols: W, rows: H, top: WORLD.groundY - H * PIXEL, speed: 0.55 };
}

function ground(t: Theme): Layer {
  const W = 32;
  const H = Math.ceil((WORLD.height - WORLD.groundY) / PIXEL);
  const [c, ctx] = canvas(W, H);
  const rand = seeded(3);
  const px = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };
  for (let x = 0; x < W; x++) {
    px(x, 0, rand() < 0.3 ? t.grassLight : t.grass);
    for (let y = 1; y < 4; y++) px(x, y, t.grass);
    const drip = 4 + Math.floor(rand() * 2.4);
    for (let y = 4; y <= drip; y++) px(x, y, t.grassDark);
    for (let y = drip + 1; y < H; y++) {
      const deep = y > H * 0.55 && (x + y) % 2 === 0;
      px(x, y, deep || y > H * 0.8 ? t.dirtDark : t.dirt);
    }
  }
  for (let i = 0; i < 7; i++) {
    const sx = Math.floor(rand() * (W - 3));
    const sy = 8 + Math.floor(rand() * (H - 12));
    px(sx, sy, t.stone);
    px(sx + 1, sy, t.stone);
    px(sx + 1, sy + 1, t.dirtDark);
    px(sx, sy + 1, t.dirtDark);
  }
  return { url: c.toDataURL(), cols: W, rows: H, top: WORLD.groundY, speed: 1 };
}

export function buildLayers(t: Theme): Layer[] {
  return [clouds(t), mountains(t), castleHills(t), forest(t), ground(t)];
}

/** Sky as hard-stepped colour bands. */
export function skyGradient(t: Theme): string {
  const n = t.sky.length;
  const stops = t.sky.map((col, i) => `${col} ${(i / n) * 80}% ${((i + 1) / n) * 80}%`);
  return `linear-gradient(to bottom, ${stops.join(", ")}, ${t.sky[n - 1]} 80%)`;
}
