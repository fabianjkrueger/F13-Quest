# F13 Quest

**A small testbed for one question: can a general-purpose decision model, given only a text description of the situation, control a real-time game agent as well as a hand-written rule set?**

F13 Quest is a jump 'n' run game with two interchangeable agents. A rule-based **baseline** and **Gemini Decision 1**, Google's decision model, play it in separate runs, one after the other, in the same environment. You can switch the agent at any time, or take the controls yourself. Every object the agents face, from monsters to hats to treasure, is generated from text with **F13 Espresso**. The knight talks, too: with **Gradium** voice, he cheers at every start, groans at every lost heart, rejoices at every heart regained, comments on each level, celebrates every 10th monster slain (naming the most common kind), and speaks on demand with the "Say something!" button.

## Setup

Decision models such as Gemini Decision 1 don't generate text. They score a fixed set of options and return a probability for each one, which makes them a natural candidate for choosing actions many times a second. Here, the model and the baseline see the same simplified state (the nearest object ahead) and choose from the same three actions:

| Player | How it decides | Latency |
| --- | --- | --- |
| **Rules** (baseline) | Hand-written: attack enemies in reach, jump hazards at a moment computed from their size and the jump physics, jump for pickups in the air. | local, every 100 ms |
| **Gemini** | `gemini-decision-1` gets the state as text (nearest object: kind, distance, size, height; on the ground or not; weapon reach) and one `choice` question: `run`, `jump` or `attack`. | 0.2–0.6 s per decision |
| **Manual** | You: Space to jump, J to attack. | your reflexes |

**Environment:** identical for every run: same physics, same object pool and spawn rules, difficulty rising every 30 s. What spawns, and when, is random, so single runs are not directly comparable; compare over several runs.

**Measurements:** each run ends with a score screen showing score, survival time, level reached and which agent played. Logged-in players also keep their history: their best runs, and their best score and number of runs per agent (Rules, Gemini, Manual). The Hall of Fame ranks everyone. During Gemini runs, the HUD shows every decision with its probability, the round-trip time, and how many calls fell back to the baseline (failure, timeout over 800 ms, or rate limit).

**First observations (a few runs each, not a benchmark):** the baseline typically survives a minute without dying and reaches Level 4 within 90 s. Gemini made about 120 decisions per minute with no failed calls and died about once per minute, reaching Level 2. The gap comes mostly from latency: an answer arrives 60–180 px of movement after the question. The game compensates by describing the state as it will be when the answer arrives.

The environment also lets you stress the agents on purpose: summon any monster by typing its name, at random sizes up to 3.5x.

## F13 Espresso as the art pipeline

The world itself (terrain, parallax background, the knight) is pixel art built in code. Everything you customise or summon is drawn by F13 Espresso from a short text prompt: enemies, hats, weapons, treasure and hearts.

Why it fits a 2D game:

- **Vector output.** Every result is an SVG, so one asset works at any size: the same penguin appears as a 45 px minion or a 340 px boss, and stays sharp under the 4x zoom, next to the blocky pixel world.
- **One object, no background.** A plain word ("penguin", "frying pan") returns a single centred drawing on a transparent canvas, ready to use as a sprite. Occasional full-size backgrounds are detected and removed automatically.
- **Small and cacheable.** Results are roughly 1–50 KB, and the same prompt gives the same image, so each one is generated once and served from a disk cache.
- **Animatable.** SVGs used as images take CSS transforms directly: monsters bob and squash, coins spin, weapons swing around a computed grip point.
- **Unlimited content.** Any word becomes a playable object, so players customise the game themselves. Even prompts such as "the water cycle" work, and they come back as labelled textbook diagrams.

**As a general approach:** the same pipeline works for any 2D game that draws objects as sprites, such as items, enemies, props, power-ups or icons. You need a sanitising step (we reject scripts and external references and cap the size at 200 KB), a crop to the visible content, and a per-slot sizing rule.

**Limits:**
- **Single pose:** there are no animation frames or walk cycles, only whole-sprite motion.
- **Style:** drawings don't match pixel art (a thin outline helps them sit in the scene).
- **Orientation:** varies (wide weapons are turned upright automatically).
- **Speed:** a new prompt takes about 10–90 s, so presets are pre-generated.

## Run it

Requirements: **Node 20+** and npm. There is no Python part.

```bash
npm install
cp .env.example .env
```

Fill in `.env`:

| Variable | Needed for |
| --- | --- |
| `ESPRESSO_API_KEY` | generating sprites with F13 Espresso (key valid for 48 h) |
| `GEMINI_API_KEY` | the Gemini player (Google AI Studio key; the free tier allows 200 requests/min) |
| `GRADIUM_API_KEY` | the knight's voice (Gradium Text-to-Speech) |
| `VONAGE_API_KEY`, `VONAGE_API_SECRET` | login with two-factor SMS code and the shared Hall of Fame (Vonage Verify) |

**Getting the Vonage key:** at [dashboard.vonage.com](https://dashboard.vonage.com), the start page (or **API Settings**) shows the API key and secret. Trial accounts can only send SMS to the number you registered with, or to numbers added under **Test numbers**.

All are optional. Without them, the game runs with built-in sprites and the Rules player. Keys stay on the local server and are never sent to the browser.

```bash
npm run pregen   # optional: generate all preset words into the cache (instant buttons later)
npm run dev      # server + game, open http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | API server (port 8787) and Vite (port 5173) |
| `npm run pregen` | Generate every preset in `config/presets.json`; skips cached ones |
| `npm test` | Unit tests: SVG normaliser, rule-based agent, input check, spoken lines |
| `npm run build` | Type check, build the game (`dist/`) and compile the server (`build/`) |
| `npm start` | Production: one server on port 8787 with the game, the API and the Aikido Zen firewall |

## Security

- **Secrets:** API keys live only in `.env` (git-ignored) and on the server; the browser never sees them. The git history contains no keys.
- **Runtime protection:** `npm start` runs the compiled server under [Aikido Zen](https://github.com/AikidoSec/firewall-node), an in-app firewall that blocks attacks such as injection and path traversal (blocking mode on by default). Zen needs plain Node, so it is not active in `npm run dev`.
- **Hardening:** strict Content-Security-Policy and related headers, server bound to localhost (set `HOST` to expose it), request size limits, input validation on every route, and per-client rate limits (new F13 generations: 20/min; Gemini decisions: 240/min).
- **Login:** two-factor verification by SMS (Vonage Verify). Phone numbers are never stored, only a keyed hash; sessions are random tokens in an HttpOnly, SameSite=Strict cookie, stored hashed on the server; code requests are limited to 5 per 15 minutes per client.
- **Untrusted SVGs:** every generated SVG is checked (no scripts, event handlers or external references; at most 200 KB) and only ever shown as an `<img>`.
- **Dependencies:** `npm audit` reports no known vulnerabilities.

## Using it

- **Header:** Manual / Rules / Gemini, four themes (grass, lava, candy, space), sound, gallery of all generated sprites.
- **Summon a Monster:** type anything and press Enter; it walks in as an enemy. Each Enter sends another. You can turn on random size, or zoom in on the last summoned enemy. With **auto-summon from cache** on, half of all spawned enemies are random cached F13 monsters, the other half built-in pixel ones.
- **Log in** (header): knight name and mobile number, confirmed with a code sent by SMS (Vonage Verify). Only logged-in players keep their scores: the score screen shows **your best runs** and the shared **Hall of Fame**, and **My scores** lists your full history with your best score per agent. Logged out, the score screen shows only the finished run.
- **Hat, Weapon, Treasure:** generate items for the knight. Weapon size has a slider, and the reach scales with it. Treasure replaces the coins and also sets the look of the heart pickups.

Short demo:
1. Start in **Rules**, then switch to **Gemini**: watch the HUD for each decision and its probability.
2. Summon a word from the audience, then click a few Ideas.
3. Press **Zoom**: the vector monster stays sharp next to the pixel trees.
4. Give the knight a hat and a giant weapon.
5. Compare the players on the score screen.

## How it works

```
browser ── /api/sprite ──▶ server ── cache? ──▶ F13 Espresso   (prompt → SVG)
        ── /api/decide ──▶ server ───────────▶ Gemini Decision 1   (state → run | jump | attack)
```

- **Sprites:** the server checks the disk cache, otherwise calls Espresso (at most 2 in flight, retries on 429/502/504). The SVG is validated and background-stripped (`src/normalize.ts`), then cropped, oriented and sized in the browser (`src/sprites.ts`). Generated SVGs are only ever used as `<img>` sources.
- **Decisions:** one request at a time, at least 0.35 s apart, never blocking the game loop. If a call fails, takes over 800 ms or hits the rate limit, the baseline decides that moment and the HUD says so.

```
config/   prompt template and preset words
server/   Express API: Espresso client, disk cache, Gemini Decisions client
src/      game: loop and physics (game.ts), agents (agent.ts), pixel art (art.ts, backdrop.ts),
          panel UI (panel.ts), sprite pipeline (sprites.ts, normalize.ts), sound (sound.ts)
docs/     F13 Espresso API reference, original build plan
```

## Built with

| Kind | What |
| --- | --- |
| External APIs | **F13 Espresso** (text → SVG sprites), **Gemini Decisions API** with `gemini-decision-1` (state → action), **Gradium Text-to-Speech** (the knight's voice), **Vonage Verify** (two-factor login by SMS) |
| Security | **Aikido Zen** (`@aikidosec/firewall`) runtime firewall, strict CSP, rate limits |
| Client | TypeScript, Vite, DOM and CSS transforms (no game engine), Web Audio API, bundled pixel fonts |
| Server | Node.js, Express 5, a disk cache for sprites and voice lines |
| Tooling | Vitest (45 unit tests), tsx, concurrently, dotenv |

**Technical documentation for evaluation:** [docs/TECHNICAL.md](docs/TECHNICAL.md). It covers the architecture, game model, both agents (including the exact Gemini request and the latency compensation), the sprite and voice pipelines, the full server API, security, configuration, testing and known limitations. The F13 Espresso API reference is in [docs/f13-espresso-api.pdf](docs/f13-espresso-api.pdf).

## Track: F13 challenge

Built for the F13 challenge at the Big Berlin Hack: the most creative use of the F13 Espresso model. Espresso is the asset pipeline of the game. Typed words become summoned monsters, hats, weapons, treasure and hearts, generated live as SVG, sized from 45 px minions to 340 px bosses, and animated in a pixel-art world (details in [F13 Espresso as the art pipeline](#f13-espresso-as-the-art-pipeline)).

## Technology Partners

### Google DeepMind

**Gemini Decision 1** (`gemini-decision-1`, Gemini Decisions API) is the decision model under evaluation. In the Gemini mode it chooses every move of the knight (`run`, `jump` or `attack`) from a text description of the game state, with a probability for each option. Its runs are compared against the rule-based baseline (see [Setup](#setup)).

### Gradium

**Gradium Text-to-Speech** gives the knight a voice. He says a line:
- at every run start ("Who dares stand in my way?")
- at every level start, with a verdict on the previous level ("Level 3, here I come! A clean sweep! Onward!")
- after every ten monsters, naming the most common one ("Who let the goblins out?")
- at every lost heart ("Tis but a scratch!", "Avenge me!") and every heart regained ("Good as new!")
- on demand, with the **Say something!** button

There are well over a hundred line variants, in `src/lines.ts`. A line doesn't come back until at least 10 other lines have been spoken.

- **API:** REST `POST /api/speech/tts`, WAV output, voice **Jasper** (`A255XGZGUmCRQF3X`, en-GB), called by the server route `/api/voice` so the key stays on the server.
- **Caching:** each spoken line is stored on disk, so repeated lines cost no extra credits.
- **Playback:** a line takes about 2 s to generate, then plays in the browser and shows as a caption in the HUD. It follows the Sound on/off switch.

### Vonage

**Vonage Verify (v2)** secures the login for the Hall of Fame with a second factor.
- **Flow:** a player enters a knight name and a mobile number. The server starts a verification (`POST /v2/verify`, SMS channel, 6-digit code, brand "F13 Quest"), and the player types the code from the SMS, which the server checks (`POST /v2/verify/{request_id}`).
- **After a correct code:** the player gets a 7-day session. Their runs are saved, and only they can see their own history (best runs, best score and runs per agent); the shared Hall of Fame ranks everyone.
- **Credentials:** the API key and secret stay on the server (Basic auth). Phone numbers are not stored.
- **Tested:** with a real SMS on a Vonage trial account, from sending the code to login and saving a score.

### Aikido Security

We used [Aikido](https://www.aikido.dev/) to secure the server that holds the API keys and forwards requests to F13 Espresso and Gemini:

- **Aikido Zen** (`@aikidosec/firewall` 1.9.1, pinned) is an in-app firewall that runs in the production server (`npm start`). It is preloaded before any other code and watches the server's requests and file and network access, blocking attacks such as injection and path traversal. Blocking mode is on by default; set `AIKIDO_TOKEN` to report events to an Aikido dashboard.
- Alongside Zen, we hardened the server and checked the result: security headers with a strict Content-Security-Policy, localhost-only binding, input validation, per-client rate limits, `npm audit` with no known vulnerabilities, and a scan of the git history for leaked keys.

## License

[MIT](LICENSE). Generated sprites and voice lines in the local cache are not part of the repository.
