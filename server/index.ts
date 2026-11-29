import express, { type Response } from "express";
import { normalizeSvg, RejectedSvg } from "../src/normalize.js";
import { decide, DecideError, type DecideState } from "./decide.js";
import { deleteCached, getSvg, isCacheKey, listCache, readCached, cacheKey } from "./cache.js";
import { env } from "./env.js";
import { EspressoError } from "./espresso.js";
import { applyTemplate, cleanWord, MAX_WORD_LENGTH } from "./prompts.js";

const app = express();
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, espresso: Boolean(env.espressoKey), decisions: Boolean(env.geminiKey) });
});

function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } });
}

/**
 * GET /api/sprite?word=wizard%20hat[&cachedOnly=1]
 * Returns the normalized SVG for a word (cache first, then F13 Espresso) with generation stats.
 */
app.get("/api/sprite", async (req, res) => {
  const word = cleanWord(req.query.word);
  if (!word) {
    return sendError(res, 400, "invalid_word", `Use 2 to ${MAX_WORD_LENGTH} letters, digits, spaces or punctuation.`);
  }
  const prompt = applyTemplate(word);
  try {
    let result = req.query.cachedOnly ? await readCached(cacheKey(prompt)) : null;
    if (req.query.cachedOnly && !result) return sendError(res, 404, "not_cached", "Not in the cache.");
    result ??= await getSvg(prompt);
    const svg = normalizeSvg(result.svg);
    res.json({ word, key: result.key, svg, ms: result.meta.ms, bytes: result.meta.bytes, cached: result.cached });
  } catch (err) {
    if (err instanceof RejectedSvg) return sendError(res, 422, "rejected", `SVG rejected: ${err.message}`);
    if (err instanceof EspressoError) {
      console.warn(`Espresso request for "${prompt}" failed: ${err.status} ${err.code} ${err.message}`);
      const status = err.status === 422 ? 422 : err.code === "no_key" ? 503 : 502;
      return sendError(res, status, err.code, err.message);
    }
    console.error(err);
    return sendError(res, 500, "internal", "Unexpected error.");
  }
});

/** POST /api/decide { onGround, nearest, reach } -> { action, probabilities, confidence, ms } */
app.post("/api/decide", async (req, res) => {
  const s = req.body as Partial<DecideState> | undefined;
  const n = s?.nearest;
  const valid =
    s &&
    typeof s.onGround === "boolean" &&
    typeof s.reach === "number" &&
    (n === null ||
      (n !== undefined &&
        ["enemy", "hazard", "pickup"].includes(n.category) &&
        [n.distance, n.width, n.height, n.elevation].every((v) => typeof v === "number" && Number.isFinite(v))));
  if (!valid) return sendError(res, 400, "invalid_state", "Expected { onGround, nearest, reach }.");
  try {
    res.json(await decide(s as DecideState));
  } catch (err) {
    if (err instanceof DecideError) {
      console.warn(`Decision request failed: ${err.status} ${err.message}`);
      return sendError(res, err.status, "decide_failed", err.message);
    }
    console.error(err);
    return sendError(res, 500, "internal", "Unexpected error.");
  }
});

app.get("/api/cache", async (_req, res) => {
  res.json(await listCache());
});

app.get("/api/cache/:file", async (req, res) => {
  const key = req.params.file.replace(/\.svg$/, "");
  if (!isCacheKey(key)) return sendError(res, 400, "invalid_key", "Invalid key.");
  const hit = await readCached(key);
  if (!hit) return sendError(res, 404, "not_found", "Not in the cache.");
  try {
    res
      .type("image/svg+xml")
      .set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
      .set("X-Content-Type-Options", "nosniff")
      .send(normalizeSvg(hit.svg));
  } catch (err) {
    sendError(res, 422, "rejected", err instanceof Error ? err.message : "rejected");
  }
});

app.delete("/api/cache/:key", async (req, res) => {
  if (!isCacheKey(req.params.key)) return sendError(res, 400, "invalid_key", "Invalid key.");
  await deleteCached(req.params.key);
  res.status(204).end();
});

app.listen(env.port, () => {
  console.log(`API server listening on http://localhost:${env.port}`);
});
