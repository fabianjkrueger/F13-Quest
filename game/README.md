# F13 Quest

A pixel-art side-scrolling browser game. The world, player, enemies and hazards are built-in pixel art. F13 Espresso (text prompt in, SVG out) provides add-on items: hats, weapons, pickups and objects spawned live from typed words. Every add-on item has a built-in sprite used when no generated sprite is available.

## Setup

```bash
cd game
npm install
cp .env.example .env   # set ESPRESSO_API_KEY (the repo-root .env is also read)
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API server (port 8787) and Vite (port 5173); Vite proxies `/api` |
| `npm run dev:web` | Vite only, built-in assets, no server |
| `npm run smoke` | Generates test prompts and writes `out/contact-sheet.html` |
| `npm test` | Unit tests |

Generated SVGs are cached on disk in `cache/`, keyed by a hash of the normalized prompt. The prompt template is set in `config/prompt.json`.
