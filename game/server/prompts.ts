import { readFileSync } from "node:fs";
import path from "node:path";
import { GAME_ROOT } from "./env.js";
import { normalizePrompt } from "./cache.js";

const config = JSON.parse(readFileSync(path.join(GAME_ROOT, "config", "prompt.json"), "utf8")) as {
  template: string;
};

/** Words the player may type: letters (any language), spaces, hyphens, apostrophes. */
export function cleanWord(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const word = normalizePrompt(input);
  if (word.length < 2 || word.length > 40) return null;
  return /^[\p{L}\p{N} '\-]+$/u.test(word) ? word : null;
}

export function applyTemplate(word: string): string {
  return config.template.replace("{word}", word);
}
