/**
 * Fills the sprite cache with every word in config/presets.json.
 * Usage: npm run pregen
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getSvg } from "../server/cache.js";
import { GAME_ROOT } from "../server/env.js";
import { applyTemplate } from "../server/prompts.js";
import { checkSvg } from "../src/normalize.js";

const presets = JSON.parse(await readFile(path.join(GAME_ROOT, "config", "presets.json"), "utf8")) as Record<
  string,
  string[] | Record<string, string[]>
>;
// Lists of words; "theme" maps each theme to its own list; "labels" only holds button names.
const words = [
  ...new Set(
    Object.entries(presets)
      .filter(([key]) => key !== "labels")
      .flatMap(([, v]) => (Array.isArray(v) ? v : Object.values(v).flat())),
  ),
];
console.log(`Pregenerating ${words.length} sprites (requests are rate-limited)...`);

let failed = 0;
await Promise.all(
  words.map(async (word) => {
    try {
      const r = await getSvg(applyTemplate(word));
      const problem = checkSvg(r.svg);
      console.log(
        `${problem ? "rejected" : "ok      "} ${word.padEnd(16)} ${r.cached ? "cache" : `${(r.meta.ms / 1000).toFixed(1)} s`}  ${(
          r.meta.bytes / 1024
        ).toFixed(1)} KB${problem ? `  (${problem})` : ""}`,
      );
    } catch (err) {
      failed++;
      console.log(`error    ${word.padEnd(16)} ${err instanceof Error ? err.message : String(err)}`);
    }
  }),
);
console.log(failed ? `${failed} failed; run again to retry.` : "Done.");
