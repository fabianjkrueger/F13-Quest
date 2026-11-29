/** Spoken lines via Gradium Text-to-Speech, cached on disk (same text = same audio, no repeat cost). */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env, GAME_ROOT } from "./env.js";

const URL = "https://api.gradium.ai/api/speech/tts";
/** "Jasper", an en-GB male voice from the Gradium library. */
const VOICE_ID = "A255XGZGUmCRQF3X";
const TIMEOUT_MS = 15_000;
const DIR = path.join(GAME_ROOT, "cache", "voice");

export class VoiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Short lines only: letters, digits, spaces and basic punctuation. */
export function cleanLine(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim().replace(/\s+/g, " ");
  if (text.length < 2 || text.length > 140) return null;
  return /^[\p{L}\p{N} ,.;:!?'’-]+$/u.test(text) ? text : null;
}

export async function speak(text: string): Promise<Buffer> {
  const file = path.join(DIR, `${createHash("sha256").update(`${VOICE_ID}:${text}`).digest("hex").slice(0, 16)}.wav`);
  try {
    return await readFile(file);
  } catch {
    // not cached yet
  }
  if (!env.gradiumKey) throw new VoiceError("GRADIUM_API_KEY is not set", 503);
  let res: Response;
  try {
    res = await fetch(URL, {
      method: "POST",
      headers: { "x-api-key": env.gradiumKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice_id: VOICE_ID, output_format: "wav", only_audio: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new VoiceError("request failed or timed out", 504);
  }
  if (!res.ok) throw new VoiceError((await res.text().catch(() => "")).slice(0, 200) || `HTTP ${res.status}`, 502);
  const audio = Buffer.from(await res.arrayBuffer());
  await mkdir(DIR, { recursive: true });
  await writeFile(file, audio);
  return audio;
}
