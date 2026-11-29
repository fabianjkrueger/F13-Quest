# F13 Quest

An 8-bit medieval side-scroller in the browser. A knight runs through a pixel-art world, played by a rule-based AI or by you. **F13 Espresso** (text prompt in, SVG out) turns typed words into game objects: summoned enemies, hats, weapons, treasure and hearts.

The world itself (knight, ground, parallax background, built-in enemies, hazards, coins) is pixel art built in code. Every generated item has a built-in pixel sprite that is used when no generated sprite is available, so the game also runs without the server.

## Quick start

Requirements: Node 20 or newer.

```bash
npm install
cp .env.example .env      # then set ESPRESSO_API_KEY
npm run dev               # open http://localhost:5173
```

`npm run dev` starts the API server (port 8787) and Vite (port 5173); Vite forwards `/api` to the server. The API key stays on the server.

Optional, before a demo: `npm run pregen` generates every preset word in `config/presets.json` into the cache, so preset buttons respond instantly.

## What you can do

| Where | What |
| --- | --- |
| Header | **Manual / AI** control, **theme** (Grass, Lava, Candy, Space), **Sound** on/off, **Gallery** link |
| Summon a Monster | Type anything and press Enter: it walks in from the right as an enemy. The word stays in the field, so every Enter summons another one (Escape leaves the field). **Random size** makes enemies 0.5x to 3.5x their base size. **Recent** keeps your last 10 typed summons, **Ideas** and **Theme** hold preset words. **Zoom 4x** pauses and magnifies the last summoned enemy next to the pixel world. |
| Hat | Generate a hat that sits on the knight's head |
| Weapon | Generate a weapon; the **Size** slider (50% to 600%) scales it and its reach |
| Treasure | Generate the sprite used for coins; the **Heart** part sets the look of heart pickups, and **Spawn heart** drops one in |

Each card shows the generation time and SVG size ("Generated with F13 Espresso · 31.2 s, 5.3 KB"); `*` marks presets that are already cached. **Default** brings back the built-in pixel sprite. Choices are remembered in the browser.

Game rules: three hearts; enemies and hazards cost one on touch; attacks defeat enemies; coins, gems and hearts are collected by touching them. Every 30 seconds the level goes up (more enemies and hazards, faster enemies). Manual keys: Space or Up to jump, J or Right Ctrl to attack.

The AI is a small rule-based agent (`src/agent.ts`): it attacks enemies in reach, jumps over hazards at a moment computed from their size and the jump physics, and jumps for pickups in the air. It decides every 100 ms.

## Demo script (about 3 minutes)

1. **Open the game** in AI mode. The knight plays by itself in a pixel world built in code.
2. **Hat**: click `wizard hat`. A generated SVG hat appears on the pixel knight; the HUD shows generation time and size.
3. **Weapon**: click `astronaut`, then drag **Size** to about 300%. The knight now attacks with a giant astronaut.
4. **Summon live**: ask the audience for a word, type it in **Summon a Monster** and press Enter. A `?` placeholder waits at the right edge while F13 generates it (new words take roughly 10 to 90 s), then it walks in as an enemy.
5. While it generates, click a few **Ideas** (`penguin`, `the water cycle`, `the Brandenburg Gate`) and press Enter on a word several times to send a crowd.
6. **Zoom 4x**: the vector enemy stays sharp next to the blocky pixel trees.
7. **Theme**: switch to **Space** and summon `alien` from the Theme row, or **Lava** with `fire demon`.
8. **Treasure**: click `bitcoin`; coins become bitcoins. **Spawn heart** drops a heart the AI collects.
9. **Gallery** (header link): every generated sprite with its prompt, time and size.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API server and Vite together |
| `npm run dev:web` | Vite only: built-in sprites, no generation |
| `npm run pregen` | Generate all preset words into the cache (skips cached ones) |
| `npm run smoke` | Generate a set of test prompts with several templates and write `out/contact-sheet.html` |
| `npm test` | Unit tests (SVG normalizer, rule-based agent, input check) |
| `npm run typecheck` / `npm run build` | Type check / production build |

## How generation works

1. The browser asks `GET /api/sprite?word=...`.
2. The server (`server/`) returns the SVG from the disk cache (`cache/`, keyed by a hash of the normalized prompt) or calls F13 Espresso (`POST /chat/completions`, model `espresso`). Requests are rate-limited to 2 in flight, 600 ms apart, with retries on 429, 502 and 504 and a 120 s timeout. The prompt template is in `config/prompt.json` (the plain word).
3. `src/normalize.ts` rejects empty, oversized (over 200 KB) or unsafe SVGs (script, foreignObject, event handlers, external references) and removes a full-size background rectangle.
4. `src/sprites.ts` crops the SVG to its visible pixels, turns wide weapons upright (right end becomes the grip) and scales it to its slot. Generated SVGs are only used as `<img>` sources.

When F13 returns an error (for example `generation_failed`) the card says the word is not available, the current sprite stays in place, and the reason is logged to the browser console. Clicking again sends a new request.

## Project layout

```
config/       prompt template, preset words
server/       Express API: Espresso client, disk cache, routes
scripts/      pregen and smoke-test scripts
src/          game client
  config.ts     tunable numbers (physics, spawning, sizes, themes)
  art.ts        built-in pixel sprites (palette + rows of characters)
  backdrop.ts   parallax layers and ground per theme
  game.ts       loop, physics, spawner, collisions, rendering
  agent.ts      rule-based agent
  panel.ts      Summon / Hat / Weapon / Treasure cards
  sprites.ts    generated-sprite loader
  normalize.ts  SVG checks, background removal, cropping
  sound.ts      synthesized sound effects
docs/         F13 Espresso API reference, original build plan
```
