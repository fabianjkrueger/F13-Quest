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

/** Calls F13 Espresso with a text prompt and returns the SVG document. */
export async function generateSvg(prompt: string): Promise<string> {
  if (!env.espressoKey) throw new EspressoError("ESPRESSO_API_KEY is not set", 0, "no_key");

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
