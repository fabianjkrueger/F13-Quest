# F13 Quest

A pixel-art side-scrolling browser game. The world, player, enemies and hazards are built-in pixel art. F13 Espresso (text prompt in, SVG out) provides add-on items: hats, weapons, pickups and objects spawned live from typed words. Every add-on item has a built-in sprite used when no generated sprite is available.

## Setup

```bash
cd game
npm install
cp .env.example .env   # set ESPRESSO_API_KEY (the repo-root .env is also read)
```

## Playing

- **AI** mode (default): a rule-based agent jumps over hazards, attacks enemies and jumps for coins in the air. It decides every 100 ms from the nearest object ahead (a close enemy or hazard takes priority over a pickup). The jump moment is computed from the hazard's height and width and the jump physics.
- Floating platforms (one-way: land on them from above) carry coins, sometimes with a hazard underneath.
- Every 30 seconds the level goes up: shorter gaps between objects, fewer pickups, faster enemies.
- **Manual** mode: Space or Up to jump, J or Right Ctrl to attack.
- Three hearts. Touching an enemy or hazard costs one. A floating heart, which appears only after a heart is lost, restores one. Coins and gems give score; defeating an enemy gives 100.

Code layout (`src/`): `config.ts` (all tunable numbers and the theme palette), `pixelart.ts` (rows-of-characters to sprite), `art.ts` (built-in sprites), `backdrop.ts` (parallax layers and ground), `agent.ts` (decision model interface and rule-based agent), `game.ts` (loop, physics, spawner, rendering), `main.ts` (page wiring).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API server (port 8787) and Vite (port 5173); Vite proxies `/api` |
| `npm run dev:web` | Vite only, built-in assets, no server |
| `npm run pregen` | Generates every word in `config/presets.json` into the cache |
| `npm run smoke` | Generates test prompts and writes `out/contact-sheet.html` |
| `npm test` | Unit tests |

## Generated items (F13 Espresso)

The panel under the game has three cards: **Hat**, **Weapon** and **Treasure** (replaces the coins). Type a word and press Forge, or click a preset (`*` marks presets already in the cache). **Default** restores the built-in pixel sprite. Choices are remembered in the browser.

- Server: `GET /api/sprite?word=...` returns the SVG from the disk cache, or calls F13 Espresso (at most 2 requests in flight, 600 ms apart, retries on 429/502/504).
- `src/normalize.ts` (shared, unit-tested): rejects empty, oversized (> 200 KB) or unsafe SVGs (script, foreignObject, event handlers, external references) and removes a full-size background rectangle.
- `src/sprites.ts`: crops the SVG to its visible pixels, turns wide weapons upright (right end becomes the grip) and scales to the slot size. Generated SVGs are only used as `<img>` sources.
- When a sprite is not available, the current sprite stays in place; the reason is logged to the console.
- Cached `gold coin` and `gem` sprites replace the built-in pickups at start.
- `/gallery.html` lists all cached sprites with a delete button.

## Live spawn (Summon card)

Type a word, choose a category and press Spawn; presets set the category for you. A placeholder shows at the right edge until the sprite is ready, then the object enters from the right.

| Category | Behaviour | Size (before/after random factor 0.5x-3x) |
| --- | --- | --- |
| enemy | walks towards the player, defeated by an attack, costs a heart on touch | base 90 px, up to 300 px |
| hazard | must be jumped over, costs a heart on touch; narrowed if needed so a jump always clears it | base 70 px, up to 150 px |
| pickup | collected on touch, 30 points | 40 to 100 px |
| scenery | behind the action at half speed, no collision | base 160 px, up to 480 px |

**Zoom 4x** pauses the game and magnifies the area around the last summoned object (or the player) for 2.5 s, to compare the vector sprite with the pixel world.

Generated SVGs are cached on disk in `cache/`, keyed by a hash of the normalized prompt. The prompt template is set in `config/prompt.json`.
