# F13 Quest

A pixel-art side-scrolling browser game. The world, player, enemies and hazards are built-in pixel art. F13 Espresso (text prompt in, SVG out) provides add-on items: hats, weapons, pickups and objects spawned live from typed words. Every add-on item has a built-in sprite used when no generated sprite is available.

## Setup

```bash
cd game
npm install
cp .env.example .env   # set ESPRESSO_API_KEY (the repo-root .env is also read)
```

## Playing

- **AI** mode (default): a rule-based agent jumps over hazards, attacks enemies and jumps for coins in the air. It decides every 250 ms from the nearest object ahead.
- Floating platforms (one-way: land on them from above) carry coins, sometimes with a hazard underneath.
- Every 30 seconds the level goes up: shorter gaps between objects, fewer pickups, faster enemies.
- **Manual** mode: Space or Up to jump, J or Right Ctrl to attack.
- Three hearts. Touching an enemy or hazard costs one. Coins and gems give score; defeating an enemy gives 100.

Code layout (`src/`): `config.ts` (all tunable numbers and the theme palette), `pixelart.ts` (rows-of-characters to sprite), `art.ts` (built-in sprites), `backdrop.ts` (parallax layers and ground), `agent.ts` (decision model interface and rule-based agent), `game.ts` (loop, physics, spawner, rendering), `main.ts` (page wiring).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API server (port 8787) and Vite (port 5173); Vite proxies `/api` |
| `npm run dev:web` | Vite only, built-in assets, no server |
| `npm run smoke` | Generates test prompts and writes `out/contact-sheet.html` |
| `npm test` | Unit tests |

Generated SVGs are cached on disk in `cache/`, keyed by a hash of the normalized prompt. The prompt template is set in `config/prompt.json`.
