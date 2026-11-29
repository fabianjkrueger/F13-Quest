import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const GAME_ROOT = path.resolve(here, "..");

// .env in the project root. Existing environment variables are not overwritten.
config({ path: path.join(GAME_ROOT, ".env"), quiet: true });

export const env = {
  espressoKey: process.env.ESPRESSO_API_KEY ?? "",
  /** Google AI Studio key for the Gemini Decisions API (decision model for the AI mode). */
  geminiKey: process.env.GEMINI_API_KEY ?? "",
  espressoBaseUrl:
    process.env.ESPRESSO_BASE_URL ?? "https://ls-espresso-openai-yezmxbhcwq-ew.a.run.app/v1",
  port: Number(process.env.PORT ?? 8787),
};
