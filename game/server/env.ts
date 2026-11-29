import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const GAME_ROOT = path.resolve(here, "..");

// game/.env first, then the repo-root .env. Existing values are not overwritten.
config({ path: [path.join(GAME_ROOT, ".env"), path.join(GAME_ROOT, "..", ".env")], quiet: true });

export const env = {
  espressoKey: process.env.ESPRESSO_API_KEY ?? "",
  espressoBaseUrl:
    process.env.ESPRESSO_BASE_URL ?? "https://ls-espresso-openai-yezmxbhcwq-ew.a.run.app/v1",
  port: Number(process.env.PORT ?? 8787),
};
