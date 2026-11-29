import { config } from "dotenv";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** Project root: the nearest folder with package.json (works from server/ and from build/server/). */
function findRoot(start: string): string {
  let dir = start;
  while (!existsSync(path.join(dir, "package.json"))) {
    const up = path.dirname(dir);
    if (up === dir) return start;
    dir = up;
  }
  return dir;
}
export const GAME_ROOT = findRoot(path.dirname(fileURLToPath(import.meta.url)));

// .env in the project root. Existing environment variables are not overwritten.
config({ path: path.join(GAME_ROOT, ".env"), quiet: true });

export const env = {
  espressoKey: process.env.ESPRESSO_API_KEY ?? "",
  /** Google AI Studio key for the Gemini Decisions API (decision model for the AI mode). */
  geminiKey: process.env.GEMINI_API_KEY ?? "",
  /** Gradium key for spoken lines (Text-to-Speech). */
  gradiumKey: process.env.GRADIUM_API_KEY ?? "",
  /** Vonage API key and secret for two-factor login (Verify v2, SMS). */
  vonageKey: process.env.VONAGE_API_KEY ?? "",
  vonageSecret: process.env.VONAGE_API_SECRET ?? "",
  /** Verify v2 base URL; only changed for local testing against a stand-in API. */
  vonageBaseUrl: process.env.VONAGE_BASE_URL ?? "https://api.nexmo.com/v2/verify",
  espressoBaseUrl:
    process.env.ESPRESSO_BASE_URL ?? "https://ls-espresso-openai-yezmxbhcwq-ew.a.run.app/v1",
  port: Number(process.env.PORT ?? 8787),
  /** Listen on localhost only unless HOST is set (e.g. HOST=0.0.0.0 to expose on the network). */
  host: process.env.HOST ?? "127.0.0.1",
  /** In production the server also serves the built game from dist/. */
  production: process.env.NODE_ENV === "production",
};
