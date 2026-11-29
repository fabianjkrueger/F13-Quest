/**
 * Stage 1 smoke test: generates a set of item prompts with several prompt
 * templates and writes a contact sheet (out/contact-sheet.html) for review.
 * Results go through the disk cache, so re-running is instant.
 *
 * Usage: npm run smoke
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAME_ROOT } from "../server/env.js";
import { getSvg } from "../server/cache.js";
import { EspressoError } from "../server/espresso.js";
import { findBackgroundRect } from "../server/svginfo.js";

const WORDS = [
  ["hat", "wizard hat"],
  ["hat", "crown"],
  ["hat", "pirate hat"],
  ["weapon", "axe"],
  ["weapon", "sword"],
  ["weapon", "magic wand"],
  ["pickup", "gold coin"],
  ["pickup", "gem"],
  ["pickup", "star"],
  ["spawn", "penguin"],
  ["spawn", "volcano"],
  ["spawn", "dragon"],
] as const;

const TEMPLATES = ["{word}", "{word}, single object", "{word}, game sprite"];

interface Result {
  group: string;
  word: string;
  template: string;
  prompt: string;
  svg?: string;
  ms?: number;
  kb?: number;
  background?: boolean;
  cached?: boolean;
  error?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(prompt: string, attempts = 3) {
  for (let i = 1; ; i++) {
    try {
      return await getSvg(prompt);
    } catch (err) {
      const retryable = err instanceof EspressoError && [429, 502, 504].includes(err.status);
      if (!retryable || i >= attempts) throw err;
      await sleep(((err as EspressoError).retryAfterS ?? 2) * 1000);
    }
  }
}

async function main() {
  const jobs: Result[] = WORDS.flatMap(([group, word]) =>
    TEMPLATES.map((template) => ({ group, word, template, prompt: template.replace("{word}", word) })),
  );

  // Two workers with a start gap keep us within 2 requests per second.
  let next = 0;
  let lastStart = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++]!;
      const wait = lastStart + 600 - Date.now();
      if (wait > 0) await sleep(wait);
      lastStart = Date.now();
      try {
        const r = await fetchWithRetry(job.prompt);
        job.svg = r.svg;
        job.ms = r.meta.ms;
        job.kb = Math.round((r.meta.bytes / 1024) * 10) / 10;
        job.background = findBackgroundRect(r.svg) !== null;
        job.cached = r.cached;
        console.log(`ok    ${job.prompt}  ${job.ms} ms  ${job.kb} KB  bg=${job.background}${r.cached ? "  (cache)" : ""}`);
      } catch (err) {
        job.error = err instanceof Error ? err.message : String(err);
        console.log(`error ${job.prompt}  ${job.error}`);
      }
    }
  };
  await Promise.all([worker(), worker()]);

  await mkdir(path.join(GAME_ROOT, "out"), { recursive: true });
  const outFile = path.join(GAME_ROOT, "out", "contact-sheet.html");
  await writeFile(outFile, renderSheet(jobs));
  await writeFile(
    path.join(GAME_ROOT, "out", "smoke-results.json"),
    JSON.stringify(jobs.map(({ svg: _svg, ...rest }) => rest), null, 2),
  );

  const ok = jobs.filter((j) => j.svg);
  for (const t of TEMPLATES) {
    const rs = ok.filter((j) => j.template === t);
    const avg = (f: (j: Result) => number) => Math.round(rs.reduce((s, j) => s + f(j), 0) / (rs.length || 1));
    console.log(
      `template "${t}": ${rs.length}/${WORDS.length} ok, avg ${avg((j) => j.ms!)} ms, avg ${avg((j) => j.kb!)} KB, ` +
        `${rs.filter((j) => j.background).length} with background rect`,
    );
  }
  console.log(`\nContact sheet: ${outFile}`);
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function renderSheet(jobs: Result[]): string {
  const head = TEMPLATES.map((t) => `<th>${esc(t)}</th>`).join("");
  const rows = WORDS.map(([group, word]) => {
    const cells = TEMPLATES.map((t) => {
      const j = jobs.find((x) => x.word === word && x.template === t)!;
      if (!j.svg) return `<td class="err">${esc(j.error ?? "missing")}</td>`;
      const src = "data:image/svg+xml," + encodeURIComponent(j.svg);
      return `<td><img src="${src}" alt="${esc(j.prompt)}"><div class="stats">${j.ms} ms · ${j.kb} KB${
        j.background ? ' · <b>background rect</b>' : ""
      }</div></td>`;
    }).join("");
    return `<tr><th class="row">${esc(word)}<small>${group}</small></th>${cells}</tr>`;
  }).join("\n");

  return `<!doctype html><meta charset="utf-8"><title>F13 Quest contact sheet</title>
<style>
body{font:14px system-ui,sans-serif;margin:24px;background:#f4f4f4;color:#222}
table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px;vertical-align:top;background:#fff}
th.row{text-align:left;width:120px}th small{display:block;color:#888;font-weight:normal}
img{width:200px;height:200px;object-fit:contain;display:block;
 background:repeating-conic-gradient(#e8e8e8 0 25%,#fff 0 50%) 0 0/16px 16px}
.stats{font-size:12px;color:#555;margin-top:4px}.err{color:#b00;width:200px}
</style>
<h1>Contact sheet: prompt templates</h1>
<p>Checkerboard = transparent. Each cell: generation time, SVG size, and whether a full-size background rectangle was found.</p>
<table><tr><th></th>${head}</tr>
${rows}
</table>`;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
