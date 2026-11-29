import { readFileSync } from "node:fs";
import path from "node:path";
import { GAME_ROOT } from "./env.js";
import { normalizePrompt } from "./cache.js";

const config = JSON.parse(readFileSync(path.join(GAME_ROOT, "config", "prompt.json"), "utf8")) as {
  template: string;
};

export const MAX_WORD_LENGTH = 80;

/**
 * Text the player may type: letters (any language), digits, spaces and common
 * punctuation. No angle brackets, braces or control characters.
 */
export function cleanWord(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const word = normalizePrompt(input);
  if (word.length < 2 || word.length > MAX_WORD_LENGTH) return null;
  return /^[\p{L}\p{N}\p{Zs},.;:!?'"’&()\/+\-]+$/u.test(word) ? word : null;
}

export function applyTemplate(word: string): string {
  return config.template.replace("{word}", word);
}
