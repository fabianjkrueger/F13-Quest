import express, { type Response } from "express";
import path from "node:path";
import { normalizeSvg, RejectedSvg } from "../src/normalize.js";
import { decide, DecideError, type DecideState } from "./decide.js";
import { deleteCached, getSvg, isCacheKey, listCache, readCached, cacheKey } from "./cache.js";
import { env, GAME_ROOT } from "./env.js";
import { createLimiter, rateLimit, securityHeaders, sendRateLimited } from "./security.js";
import { EspressoError } from "./espresso.js";
import { cleanLine, speak, VoiceError } from "./voice.js";
import { applyTemplate, cleanWord, MAX_WORD_LENGTH } from "./prompts.js";

const app = express();
app.disable("x-powered-by");
app.use(securityHeaders);
app.use(express.json({ limit: "32kb" }));
// Per-client limits. Cached sprites are cheap, so only new generations are limited strictly.
app.use("/api", rateLimit(1200, 60_000));
app.use("/api/decide", rateLimit(240, 60_000));
app.use("/api/voice", rateLimit(30, 60_000));
const generations = createLimiter(20, 60_000);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, espresso: Boolean(env.espressoKey), decisions: Boolean(env.geminiKey), voice: Boolean(env.gradiumKey) });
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
    if (!result) result = await readCached(cacheKey(prompt));
    if (!result) {
      const wait = generations.take(req.ip ?? "unknown");
      if (wait) return sendRateLimited(res, wait);
      result = await getSvg(prompt);
    }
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

/** POST /api/voice { text } -> audio/wav (Gradium Text-to-Speech, cached). */
app.post("/api/voice", async (req, res) => {
  const text = cleanLine((req.body as { text?: unknown } | undefined)?.text);
  if (!text) return sendError(res, 400, "invalid_text", "Expected a short line of text.");
  try {
    res.type("audio/wav").send(await speak(text));
  } catch (err) {
    if (err instanceof VoiceError) {
      console.warn(`Voice request failed: ${err.status} ${err.message}`);
      return sendError(res, err.status, "voice_failed", err.message);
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

// Production: serve the built game (npm run build) from the same origin.
if (env.production) {
  app.use(express.static(path.join(GAME_ROOT, "dist"), { index: "index.html", dotfiles: "deny" }));
}

app.listen(env.port, env.host, () => {
  const where = `http://${env.host === "127.0.0.1" ? "localhost" : env.host}:${env.port}`;
  console.log(env.production ? `F13 Quest running at ${where}` : `API server listening on ${where}`);
});
