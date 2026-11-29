import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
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
  key: string;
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

export const isCacheKey = (key: string) => /^[0-9a-f]{16}$/.test(key);

export async function readCached(key: string): Promise<CachedSvg | null> {
  try {
    const [svg, meta] = await Promise.all([
      readFile(path.join(CACHE_DIR, `${key}.svg`), "utf8"),
      readFile(path.join(CACHE_DIR, `${key}.json`), "utf8"),
    ]);
    return { key, svg, meta: JSON.parse(meta) as CacheMeta, cached: true };
  } catch {
    return null;
  }
}

const inFlight = new Map<string, Promise<CachedSvg>>();

/** Returns the SVG for a prompt from the disk cache, generating and storing it if missing. */
export async function getSvg(prompt: string): Promise<CachedSvg> {
  const key = cacheKey(prompt);
  const hit = await readCached(key);
  if (hit) return hit;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const job = (async () => {
    const t0 = performance.now();
    const svg = await generateSvg(normalizePrompt(prompt));
    const meta: CacheMeta = {
      prompt: normalizePrompt(prompt),
      ms: Math.round(performance.now() - t0),
      bytes: Buffer.byteLength(svg),
      createdAt: new Date().toISOString(),
    };
    await mkdir(CACHE_DIR, { recursive: true });
    await Promise.all([
      writeFile(path.join(CACHE_DIR, `${key}.svg`), svg),
      writeFile(path.join(CACHE_DIR, `${key}.json`), JSON.stringify(meta, null, 2)),
    ]);
    return { key, svg, meta, cached: false };
  })();
  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
}

export async function listCache(): Promise<(CacheMeta & { key: string })[]> {
  const files = await readdir(CACHE_DIR).catch(() => [] as string[]);
  const metas = await Promise.all(
    files
      .filter((f) => f.endsWith(".json"))
      .map(async (f) => {
        const key = f.slice(0, -5);
        const meta = JSON.parse(await readFile(path.join(CACHE_DIR, f), "utf8")) as CacheMeta;
        return { key, ...meta };
      }),
  );
  return metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteCached(key: string): Promise<void> {
  await Promise.all([
    rm(path.join(CACHE_DIR, `${key}.svg`), { force: true }),
    rm(path.join(CACHE_DIR, `${key}.json`), { force: true }),
  ]);
}
