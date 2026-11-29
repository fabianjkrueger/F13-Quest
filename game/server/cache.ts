import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAME_ROOT } from "./env.js";
import { generateSvg } from "./espresso.js";

const CACHE_DIR = path.join(GAME_ROOT, "cache");

export interface CacheMeta {
  prompt: string;
  ms: number;
  bytes: number;
  createdAt: string;
}

export interface CachedSvg {
  svg: string;
  meta: CacheMeta;
  cached: boolean;
}

export function normalizePrompt(prompt: string): string {
  return prompt.trim().toLowerCase().replace(/\s+/g, " ");
}

export function cacheKey(prompt: string): string {
  return createHash("sha256").update(normalizePrompt(prompt)).digest("hex").slice(0, 16);
}

/** Returns the SVG for a prompt from the disk cache, generating and storing it if missing. */
export async function getSvg(prompt: string): Promise<CachedSvg> {
  const key = cacheKey(prompt);
  const svgPath = path.join(CACHE_DIR, `${key}.svg`);
  const metaPath = path.join(CACHE_DIR, `${key}.json`);

  try {
    const [svg, meta] = await Promise.all([readFile(svgPath, "utf8"), readFile(metaPath, "utf8")]);
    return { svg, meta: JSON.parse(meta) as CacheMeta, cached: true };
  } catch {
    // not cached yet
  }

  const t0 = performance.now();
  const svg = await generateSvg(normalizePrompt(prompt));
  const meta: CacheMeta = {
    prompt: normalizePrompt(prompt),
    ms: Math.round(performance.now() - t0),
    bytes: Buffer.byteLength(svg),
    createdAt: new Date().toISOString(),
  };
  await mkdir(CACHE_DIR, { recursive: true });
  await Promise.all([writeFile(svgPath, svg), writeFile(metaPath, JSON.stringify(meta, null, 2))]);
  return { svg, meta, cached: false };
}
