/** Vonage Verify v2: sends a one-time code by SMS and checks it (two-factor login). */
import { env } from "./env.js";

const TIMEOUT_MS = 10_000;

export class VerifyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

function auth(): string {
  if (!env.vonageKey || !env.vonageSecret) throw new VerifyError("VONAGE_API_KEY / VONAGE_API_SECRET are not set", 503, "not_configured");
  return "Basic " + Buffer.from(`${env.vonageKey}:${env.vonageSecret}`).toString("base64");
}

async function call(path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch(`${env.vonageBaseUrl}${path}`, {
      method: "POST",
      headers: { Authorization: auth(), "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof VerifyError) throw err;
    throw new VerifyError("Vonage did not answer in time", 504, "timeout");
  }
  const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  return { status: res.status, data };
}

/**
 * Errors are RFC 7807 problem objects: { type, title, detail }. The part of `type` after the last
 * "#" or "/" names the error, e.g. ".../verify#invalid-code" -> "invalid-code".
 */
function problem(status: number, data: Record<string, unknown>): VerifyError {
  const type = String(data.type ?? "");
  const code = type.split(/[#/]/).pop() || `http_${status}`;
  return new VerifyError(String(data.detail ?? data.title ?? `HTTP ${status}`), status, code);
}

/** Starts a verification; Vonage sends a 6-digit code by SMS to `phone` (E.164, e.g. +4915112345678). */
export async function startVerification(phone: string): Promise<string> {
  const { status, data } = await call("/", {
    brand: "F13 Quest",
    workflow: [{ channel: "sms", to: phone.replace(/^\+/, "") }],
    code_length: 6,
    channel_timeout: 300,
  });
  if (status === 202 || status === 200) {
    if (typeof data.request_id !== "string") throw new VerifyError("Unexpected response", 502, "bad_response");
    return data.request_id;
  }
  throw problem(status, data);
}

/** Checks a code; resolves when it is correct, throws VerifyError otherwise. */
export async function checkCode(requestId: string, code: string): Promise<void> {
  const { status, data } = await call(`/${encodeURIComponent(requestId)}`, { code });
  if (status === 200 && data.status === "completed") return;
  throw problem(status, data);
}
