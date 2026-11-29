import { env } from "./env.js";

export class EspressoError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly retryAfterS?: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 120_000;
const MAX_IN_FLIGHT = 2;
const MIN_START_GAP_MS = 600;
const RETRY_STATUSES = [429, 502, 504];
const ATTEMPTS = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Limiter: the API allows 2 requests per second per user.
let inFlight = 0;
let nextStart = 0;
const waiting: (() => void)[] = [];

async function acquire() {
  while (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((r) => waiting.push(r));
  inFlight++;
  const start = Math.max(Date.now(), nextStart);
  nextStart = start + MIN_START_GAP_MS;
  if (start > Date.now()) await sleep(start - Date.now());
}

function release() {
  inFlight--;
  waiting.shift()?.();
}

async function request(prompt: string): Promise<string> {
  const res = await fetch(`${env.espressoBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.espressoKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: "espresso", messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[];
    error?: { code?: string; message?: string };
  } | null;

  if (!res.ok) {
    const retry = Number(res.headers.get("retry-after"));
    throw new EspressoError(
      body?.error?.message ?? `HTTP ${res.status}`,
      res.status,
      body?.error?.code ?? "http_error",
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
    );
  }

  const svg = body?.choices?.[0]?.message?.content ?? "";
  if (!svg.trimStart().startsWith("<svg")) {
    throw new EspressoError("Response did not contain an SVG document", res.status, "bad_response");
  }
  return svg;
}

/** Calls F13 Espresso with a text prompt and returns the SVG document. Rate-limited, with retries. */
export async function generateSvg(prompt: string): Promise<string> {
  if (!env.espressoKey) throw new EspressoError("ESPRESSO_API_KEY is not set", 0, "no_key");
  for (let attempt = 1; ; attempt++) {
    await acquire();
    try {
      return await request(prompt);
    } catch (err) {
      const retryable = err instanceof EspressoError && RETRY_STATUSES.includes(err.status);
      if (!retryable || attempt >= ATTEMPTS) throw err;
      await sleep((err.retryAfterS ?? 2) * 1000);
    } finally {
      release();
    }
  }
}
