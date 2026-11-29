# F13 Quest: technical documentation

This document is for readers who want to evaluate how the project works. The [README](../README.md) covers the idea, setup and usage.

## 1. Architecture

```
┌──────────────── browser (Vite, TypeScript, no framework) ────────────────┐
│ game.ts     fixed-step loop, physics, spawner, collisions, DOM rendering │
│ agent.ts    rule-based agent        main.ts  Gemini mode (async calls)   │
│ panel.ts    Summon / Hat / Weapon / Treasure UI                          │
│ sprites.ts  SVG crop, orientation, sizing      voice.ts  audio playback  │
└───────┬─────────────────────┬───────────────────────┬────────────────────┘
        │ GET /api/sprite     │ POST /api/decide      │ POST /api/voice
┌───────▼─────────────────────▼───────────────────────▼────────────────────┐
│ server (Express 5, Node, keys in .env, Aikido Zen in production)         │
│ cache.ts + espresso.ts      decide.ts                voice.ts            │
└───────┬─────────────────────┬───────────────────────┬────────────────────┘
        ▼                     ▼                       ▼
  F13 Espresso          Gemini Decisions API     Gradium Text-to-Speech
  (prompt → SVG)        (state → action)         (line → WAV)
```

- **Client:** plain TypeScript and DOM elements positioned with CSS transforms; no game engine or UI framework.
- **Server:** keeps every API key, talks to the three external services, caches results on disk, and in production also serves the built client.
- **Offline behaviour:** without the server, the game still runs with built-in pixel sprites and the rule-based agent.

## 2. Game model

- **Logical world:** 720 px high; the visible width follows the window (1280 to 2560 px). The ground is at y = 576. One art pixel is drawn as 5×5 screen pixels.
- **Loop:** `requestAnimationFrame` with a fixed simulation step of 1/120 s.
- **Physics:** constant scroll of 300 px/s, gravity 2200 px/s², jump speed 900 px/s (apex about 184 px, airtime about 0.82 s).
- **Combat:** an attack lasts 0.3 s. Enemies inside the weapon's reach box are defeated (80 px in front, scaled by the weapon size slider).
- **Collisions:** hitboxes are the sprite box shrunk to 80%. The knight has 3 hearts and is invulnerable for 1.2 s after a hit.
- **Spawner:** one object every 0.8 to 1.6 s, chosen by weight from enemies, hazards, pickups (coins, gems), platforms and hearts. Hearts only spawn while a heart is missing.
- **Difficulty:** every 30 s the level rises. Spawn gaps shrink by 8% per level (down to 60%), pickups get rarer, and enemies walk faster.
- **Platforms:** one-way platforms; you can only land on them from above.
- **Scoring:** distance plus pickups plus defeated enemies. A score screen shows the run's score, time, level, player and stats. Logged-in players also see their best runs and the Hall of Fame (section 6).

All tunable numbers live in `src/config.ts`.

## 3. Agents

Both agents implement the same interface and see the same state:

```ts
interface AgentState {
  onGround: boolean;
  nearest: { category: "enemy" | "hazard" | "pickup"; distance: number; width: number; height: number; elevation: number } | null;
  reach?: number; // weapon reach in px
}
decide(state): "run" | "jump" | "attack"
```

`nearest` is the closest object ahead. An enemy or hazard within 160 px wins over a closer pickup. `distance` is the gap between the two hitboxes, and `elevation` is the height of the object's bottom above the knight's feet.

### 3.1 Rule-based baseline (`src/agent.ts`)

- **Attack** when an enemy is closer than reach + 60 px.
- **Jump over hazards:** the jump window comes from the physics. Solving `900t − 1100t² = top` gives the time the feet stay above the hazard's top. The agent jumps at the last gap that still clears the hazard's width plus the knight's width.
- **Pickups:** jump for pickups floating more than 70 px up, when they are up to 70 px ahead.
- **Timing:** decides every 100 ms, locally.

### 3.2 Gemini Decision 1 (`server/decide.ts`, `src/game.ts`)

The server sends one request per decision to the Gemini Decisions API:

```
POST https://generativelanguage.googleapis.com/v1beta/decisions
x-goog-api-key: $GEMINI_API_KEY
{
  "model": "gemini-decision-1",
  "input": "The knight runs to the right on the ground. His weapon reaches 80 px in front of him.
            Nearest object ahead: an enemy (a walking monster), 120 px ahead, 70 px wide, 80 px tall, on the ground.",
  "questions": { "action": { "type": "choice",
    "instructions": "Which action should the knight take right now?",
    "criteria": { "run": "...when nothing is close...", "jump": "...hazard about 20 to 110 px away...", "attack": "...enemy within about 140 px..." } } }
}
→ { "answers": { "action": { "choice": "attack", "probabilities": { "run": 0.01, "jump": 0.01, "attack": 0.98 }, "confidence": 0.98 } } }
```

- **Option descriptions:** each option says when it fits. With bare option names, the model picked wrongly in tests (for example "run" for an enemy 90 px ahead). With these descriptions it chose correctly in 9 of 9 hand-checked situations.
- **Non-blocking:** at most one request is in flight, with at least 0.35 s between requests. The answer is applied when it arrives, and the game loop never waits for it.
- **Latency compensation:** the state is predicted ahead by the measured round trip, a moving average of 0.1 to 0.8 s, using each object's speed. The answer then matches where things are when it lands.
- **Idle skipping:** no request is sent while nothing is within 600 px ahead.
- **Fallback:** if a call fails, takes over 800 ms or hits the rate limit, the rule-based agent decides that moment. After a `429`, the server pauses requests for the wait time Google returns.
- **Quota:** the free tier allows 200 requests per minute. With 0.35 s spacing, the worst case is about 171 per minute; about 120 to 140 were measured.
- **HUD:** shows the action, its probability, the round-trip time, the number of calls and the number of fallbacks.

**Observations so far** (a few 60 to 90 s runs each, not a benchmark):

| | Rules | Gemini |
| --- | --- | --- |
| Deaths per minute | about 0 | about 1 |
| Level after 60 to 90 s | 3 to 4 | 2 |
| Decisions per minute | 600 (local) | about 120, 0 failed calls in a clean run |

The main cause of the gap is reaction delay: an answer arrives 60 to 180 px of movement after the question.

## 4. Sprite pipeline (F13 Espresso)

1. **Request:** `GET /api/sprite?word=penguin`. The server cleans the word and applies the prompt template from `config/prompt.json` (the plain word).
2. **Cache:** a disk cache in `cache/`, keyed by the SHA-256 of the normalized prompt. A hit returns at once. A miss calls `POST {ESPRESSO_BASE_URL}/chat/completions` with model `espresso` and the prompt as the user message; the SVG is in `choices[0].message.content`.
3. **Limits and retries:** at most 2 requests in flight, starting at least 600 ms apart. Retries happen on 429, 502 and 504. The timeout is 120 s.
4. **Normalizer** (`src/normalize.ts`, unit-tested, shared by server and client):
   - Rejects empty SVGs, SVGs over 200 KB, and SVGs with `<script>`, `<foreignObject>`, `on*=` handlers or external `href`s.
   - Removes a first element that covers at least 95% of the viewBox (a background).
5. **Client** (`src/sprites.ts`):
   - Renders the SVG to a canvas to find the bounding box of the visible pixels, then wraps the SVG in a cropped viewBox.
   - Weapons wider than 1.3× their height are rotated 90°, so the right end becomes the grip.
   - Each slot has its own target size: hat width, weapon length, pickup height, or enemy height times a random factor of 0.5 to 3.5, clamped to the category limits.
   - Generated SVGs are only ever used as `<img>` sources from blob URLs, never inserted as markup.
6. **Presets:** `npm run pregen` generates every word in `config/presets.json` in advance.

## 5. Voice (Gradium)

- **When:** at a run start, a level start (with a verdict on the previous level), every 10th monster slain (naming the most common monster of those ten), every lost heart (a farewell on the last one), every heart regained, and on the **Say something!** button. Milestone and heart lines wait for a playing line instead of being skipped.
- **Line texts:** come from `src/lines.ts` (unit-tested). Long monster names are shortened: preset label, no articles, cut at a comma, "X of Y" becomes Y, at most two words. Every choice (whole sentence, opener, verdict, closer) is blocked for the next 10 lines; pools too small for that fall back to their least recently used option.
- **Request:** `POST /api/voice { text }`. The server calls `POST https://api.gradium.ai/api/speech/tts` with header `x-api-key`, body `{ text, voice_id: "A255XGZGUmCRQF3X" (Jasper, en-GB), output_format: "wav", only_audio: true }`, and caches the WAV in `cache/voice/`.
- **Autoplay:** browsers block audio before the first click or key press. A blocked line is replayed on the first gesture if it is at most 20 s old. Captions appear only when audio actually plays.

## 6. Login and Hall of Fame (Vonage Verify)

- **Start:** `POST https://api.nexmo.com/v2/verify/`, Basic auth (`VONAGE_API_KEY:VONAGE_API_SECRET`), body `{ brand: "F13 Quest", workflow: [{ channel: "sms", to }], code_length: 6, channel_timeout: 300 }`. Returns `request_id`.
- **Check:** `POST https://api.nexmo.com/v2/verify/{request_id}` with `{ code }`. `200 { status: "completed" }` means verified. Errors are RFC 7807 objects; their type (for example `invalid-code` or `expired`) is passed on to the dialog.
- **Accounts:** the account key is an HMAC-SHA256 of the phone number with a server secret (`data/secret`). The number itself is never stored. The knight name is stored per account.
- **Sessions:** 32 random bytes in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` over HTTPS), valid 7 days. The server stores only the token's SHA-256.
- **Personal scores:** every saved run belongs to its account. Only the logged-in player can fetch their own history (`GET /api/scores/me`): the best runs, plus the best score and number of runs per agent. The account key is never sent to the browser.
- **Storage:** `data/accounts.json` and `data/secret`, git-ignored, file mode 600. At most 100 runs per player and 2000 in total are kept (the best ones).
- **Testing:** unit tests stub `fetch` to simulate Vonage's responses. The full flow (wrong code, right code, session after reload, logout, Hall of Fame) was first checked in Chrome against a local stand-in for the Verify API, using `VONAGE_BASE_URL`, and then confirmed with a real SMS on a Vonage trial account.
- **Setup:** API key and secret from the Vonage dashboard go into `.env`. A quick credential check that sends no SMS: `GET https://rest.nexmo.com/account/get-balance?api_key=…&api_secret=…`. Trial accounts only deliver SMS to the registered number or to numbers listed under **Test numbers**.
- **Costs:** every code request sends one SMS, paid from the Vonage balance. That is why code requests are limited to 5 per 15 minutes per client.

## 7. Server API (this project)

| Route | Purpose | Notes |
| --- | --- | --- |
| `GET /api/health` | `{ ok, espresso, decisions, voice }`: which keys are configured | |
| `GET /api/sprite?word=…[&cachedOnly=1]` | Normalized SVG for a word, plus `ms`, `bytes`, `cached` | 400 invalid word, 404 not cached, 422 rejected or not drawable, 429 limit, 502 upstream error |
| `POST /api/decide` | Body: the `AgentState` from section 3; returns `{ action, probabilities, confidence, ms }` | 400 invalid state, 429 rate limited, 504 timeout |
| `POST /api/voice` | Body `{ text }` (at most 140 characters); returns `audio/wav` | 400 invalid text, 502 upstream error |
| `POST /api/auth/start` | Body `{ name, phone }` (E.164); starts a Vonage Verify SMS; returns `{ requestId }` | 400 invalid name or phone, 429 (5 per 15 min), 503 not configured |
| `POST /api/auth/check` | Body `{ requestId, code }`; on success sets the session cookie and returns `{ name }` | 400 wrong or expired code (Vonage error code passed on) |
| `GET /api/auth/me` | `{ name }` of the logged-in player | 401 when not logged in |
| `POST /api/auth/logout` | Ends the session | 204 |
| `POST /api/scores` | Body `{ score, time, level, player }` (logged in); returns `{ at, rank, top, mine }` (the saved run, Hall of Fame rank and top 10, own scores) | 401, 400 invalid |
| `GET /api/scores/me` | Own scores (logged in): `{ name, best, runs, bestBy, runsBy }` | 401 when not logged in |
| `GET /api/scores` | Top 10 of the Hall of Fame | |
| `GET /api/cache` | List of cached sprites (prompt, time, size) | used by the gallery |
| `GET /api/cache/:key.svg` | One cached SVG, normalized | served with its own restrictive CSP |
| `DELETE /api/cache/:key` | Delete a cached sprite | key must be 16 hex characters |

## 8. Security

- **Keys:** only in `.env` (git-ignored), read by the server, and never sent to the browser. The git history was scanned: no keys.
- **Runtime firewall:** **Aikido Zen** (`@aikidosec/firewall` 1.9.1) is preloaded in `npm start`, in blocking mode by default. Zen does not support `tsx`, so it is not active in `npm run dev`.
- **Headers:** a strict Content-Security-Policy (`default-src 'self'`; images from `self`, `blob:` and `data:`; media from `self` and `blob:`; no objects, no framing), plus `nosniff`, `no-referrer`, COOP, CORP and Permissions-Policy. `X-Powered-By` is disabled.
- **Network:** the server binds to `127.0.0.1` by default (`HOST` to change it).
- **Rate limits per client:** all API calls 1200/min; new F13 generations 20/min; decisions 240/min; voice 30/min; login code requests 5 per 15 min, code checks 15 per 15 min.
- **Login:** two-factor by SMS (Vonage Verify). See section 6 for how phone numbers and sessions are protected.
- **Input checks:** JSON bodies are capped at 32 KB. Words are limited to letters, digits and punctuation, 2 to 80 characters. Voice lines are at most 140 characters. Cache keys are validated against `^[0-9a-f]{16}$`.
- **Dependencies:** `npm audit` reports 0 known vulnerabilities.

## 9. Configuration

| Where | What |
| --- | --- |
| `.env` | `ESPRESSO_API_KEY`, `ESPRESSO_BASE_URL`, `GEMINI_API_KEY`, `GRADIUM_API_KEY`, `VONAGE_API_KEY`, `VONAGE_API_SECRET`, `AIKIDO_TOKEN` (optional), `PORT`, `HOST` |
| `src/config.ts` | physics, spawn weights and gaps, difficulty, sizes, agent timing, themes |
| `config/presets.json` | preset words per card, per theme, and short button labels |
| `config/prompt.json` | the Espresso prompt template |

## 10. Testing

- **Unit tests:** `npm test` (Vitest), 45 tests covering the Vonage Verify client and login input checks, the SVG normalizer, the rule-based agent and jump windows, input validation, and spoken-line generation.
- **End-to-end:** behaviour was checked in Chrome with scripted runs. These covered agent survival, Gemini call rates and fallbacks, spawn ratios, CSP violations in the production build, autoplay handling and visual screenshots. The scripts are not part of the repository.
- **Smoke test:** `npm run smoke` generates a set of prompts with several templates and writes `out/contact-sheet.html`. It was used to choose the prompt template.

## 11. Tools and libraries

| Tool | Version | Role |
| --- | --- | --- |
| TypeScript | 7 | language (strict), server compiled with `tsc` |
| Vite | 8 | client dev server and production build |
| Express | 5 | API server and static hosting in production |
| Node.js | 20+ (tested on 24) | runtime |
| tsx | 4 | runs TypeScript in development |
| Vitest | 5 | unit tests |
| concurrently | 10 | runs server and Vite together in development |
| dotenv | 18 | loads `.env` in development |
| @aikidosec/firewall | 1.9.1 | Aikido Zen runtime firewall |
| @fontsource/press-start-2p, @fontsource/jacquard-12 | 5 | pixel fonts, bundled locally |
| Web Audio API | browser | synthesized sound effects |

## 12. Known limitations

- **Generated sprites** have a single pose. Motion is whole-sprite only: bob, squash, spin, rotate.
- **New Espresso prompts** take about 10 to 90 s. Espresso sometimes returns `generation_failed`; the current sprite stays in place and you can retry.
- **Comparing agents:** the spawn order is random, so single runs are noisy. A fair comparison needs several runs per agent.
- **Gemini's state** is the single nearest object. It cannot plan for two obstacles in quick succession.
- **Hall of Fame scores** are computed in the browser and sent by the logged-in player. Login proves who saved a score, not that the score is genuine. A server-side replay check would be needed for that.
