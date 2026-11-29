/**
 * Decision model backend: asks Gemini Decision 1 (Gemini Decisions API) to choose
 * the knight's next action from a short text description of the game state.
 */
import { env } from "./env.js";

export type Action = "run" | "jump" | "attack";

export interface DecideState {
  onGround: boolean;
  nearest: {
    category: "enemy" | "hazard" | "pickup";
    distance: number;
    width: number;
    height: number;
    elevation: number;
  } | null;
  reach: number;
}

export interface Decision {
  action: Action;
  probabilities: Record<Action, number>;
  confidence: number;
  ms: number;
}

export class DecideError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const URL = "https://generativelanguage.googleapis.com/v1beta/decisions";
const MODEL = "gemini-decision-1";
const TIMEOUT_MS = 800;
/** After a 429 (rate limit), no requests are sent until this time (ms since epoch). */
let pausedUntil = 0;

/** The options and when each one fits; the model chooses one for the described situation. */
function criteria(reach: number): Record<Action, string> {
  return {
    run: "Keep running. Use when nothing is close, when the closest object is a pickup on the ground, or when a hazard or enemy is still far away.",
    jump: "Jump now. Use when a hazard (spikes, fire, rock) is close ahead, about 20 to 110 px away, or when a pickup floats in the air close ahead.",
    attack: `Swing the weapon now. Use when an enemy is within about ${Math.round(reach + 60)} px ahead.`,
  };
}

const NAMES = {
  enemy: "an enemy (a walking monster)",
  hazard: "a hazard that hurts on touch",
  pickup: "a pickup (a coin or a heart)",
} as const;

/** Plain-text description of the state, as sent to the model. */
export function describe(state: DecideState): string {
  const where = state.onGround ? "on the ground" : "in the air";
  const intro = `The knight runs to the right ${where}. His weapon reaches ${Math.round(state.reach)} px in front of him.`;
  const n = state.nearest;
  if (!n) return `${intro} Nothing is ahead.`;
  const position = n.elevation > 20 ? `floating ${Math.round(n.elevation)} px above his feet` : "on the ground";
  return `${intro} Nearest object ahead: ${NAMES[n.category]}, ${Math.max(0, Math.round(n.distance))} px ahead, ${Math.round(
    n.width,
  )} px wide, ${Math.round(n.height)} px tall, ${position}.`;
}

export async function decide(state: DecideState): Promise<Decision> {
  if (!env.geminiKey) throw new DecideError("GEMINI_API_KEY is not set", 503);
  if (Date.now() < pausedUntil) throw new DecideError("rate limited", 429);
  const t0 = performance.now();
  let res: Response;
  try {
    res = await fetch(URL, {
      method: "POST",
      headers: { "x-goog-api-key": env.geminiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        input: describe(state),
        questions: {
          action: { type: "choice", instructions: "Which action should the knight take right now?", criteria: criteria(state.reach) },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new DecideError(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "request failed", 504);
  }
  const body = (await res.json().catch(() => null)) as {
    answers?: { action?: { choice?: string; probabilities?: Record<string, number>; confidence?: number } };
    error?: { message?: string };
  } | null;
  if (res.status === 429) {
    // The message says e.g. "Please retry in 44s"; the Retry-After header is used when present.
    const seconds = Number(res.headers.get("retry-after")) || Number(body?.error?.message?.match(/retry in (\d+)/i)?.[1]) || 10;
    pausedUntil = Date.now() + seconds * 1000;
    throw new DecideError(`rate limited for ${seconds} s`, 429);
  }
  if (!res.ok) throw new DecideError(body?.error?.message ?? `HTTP ${res.status}`, 502);
  const a = body?.answers?.action;
  if (!a || !["run", "jump", "attack"].includes(a.choice ?? "")) throw new DecideError("unexpected response", 502);
  return {
    action: a.choice as Action,
    probabilities: {
      run: a.probabilities?.run ?? 0,
      jump: a.probabilities?.jump ?? 0,
      attack: a.probabilities?.attack ?? 0,
    },
    confidence: a.confidence ?? 0,
    ms: Math.round(performance.now() - t0),
  };
}
