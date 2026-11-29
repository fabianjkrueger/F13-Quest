> **Note (2026-11-29): what was built differs from this plan in a few places.** This file is the original build plan, kept as a record. The README describes the current game.
>
> - **Decision model (Stage 5):** Gemini Decision 1 (Google's Gemini Decisions API, `gemini-decision-1`) instead of Jev. Modes are Manual, Rules and Gemini; the rule-based agent is the fallback.
> - **Live spawn (Stage 4):** enemies only. The hazard, pickup and scenery categories were removed from the Summon card at the user's request (the engine still supports them).
> - **Demo-safe mode (Stage 6):** not built, by decision: the demo shows live generation.
> - **Learned decision model (Stage 5, option 4):** not built.
> - **Additions beyond the plan:** platforms, heart pickups (with a generated look and a Spawn button), difficulty levels every 30 s, a run timer, a weapon size slider, auto-summon from cache, enemy-focused Summon card with Recent and Ideas, sound effects, and a brief score screen with a per-browser top list.
> - **Layout:** the game lives at the repository root (it was first built in `game/`); the earlier exploration code was removed.

# F13 Quest: build plan for the coding agent

Working title: F13 Quest. Time budget: a few hours in total. Goal: a working, good-looking demo, not a perfect project. Keep everything simple, avoid over-engineering, but follow normal good practice (typed code, small modules, secrets in env vars, a clear README).

## 1. What we are building

A small side-scrolling browser game for a hackathon track whose theme is "the most creative use of the F13 Espresso model". F13 Espresso is an API that takes a short text prompt and returns an SVG illustration. It never receives images.

Core principle: the game is a complete, self-contained pixel-art (8-bit style) game that runs fully without F13. F13 is an add-on layer on top. Every F13 item has a built-in pixel-art default, so the game looks and plays the same with or without it.

What the game does:
- A character with a fixed standard body auto-runs to the right through a pixel-art world (ground, parallax background, built-in enemies, hazards and coins).
- The character has a hat slot and a weapon slot. Built-in pixel-art defaults exist for both. With F13 available, the player can type a short text (for example "wizard hat", "crown", "axe", "sword") and F13 generates a replacement.
- F13 also generates pickups such as coins and gems, and objects that the audience types in live (for example "penguin", "volcano"). A live-spawned object appears in the game with a random size, from tiny to gigantic. Because F13 returns SVG, these objects stay sharp at any size and can be animated with CSS.
- The character is played either by a human (keyboard) or by a decision model that picks the next action from a small set of options. The preferred model is Jev (from TypeSafe), but access is not confirmed. The decision model is pluggable, see Stage 5.

F13 is used for: hat, weapon, pickups, and live-spawned objects. F13 is not used for: the world, background, ground, the player body, or the default enemies and hazards.

## 2. Decisions already made (do not revisit)

Included:
- Pixel-art world built in code: small sprites defined as palette plus rows of characters in a TypeScript file, converted once to image data URLs and shown with pixelated scaling. Use this for the player body, ground, background layers, default enemies, default hazards, default coins, default hat and default weapon.
- F13 only for the add-on items listed in section 1.
- Short, concrete prompts only. No text labels or measurements in prompts.
- Whole-sprite CSS animation only (bob, squash and stretch, spin, flip, rotate for attacks).
- Pre-generated and cached F13 assets, plus a live slot with a loading placeholder.
- Server-side disk cache. The same prompt always gives the same SVG, so repeats are instant.
- Category chosen before a live spawn: enemy, hazard, pickup, scenery.
- Rule-based agent first, then other decision models (Jev if access exists, otherwise an alternative) behind the same interface.

Explicitly excluded (do NOT build):
- Reinforcement learning or any training.
- Rigging or part-level animation (moving limbs, wings, eyes).
- Consistent multi-frame character animation or walk cycles.
- Image-to-image, OCR, or any attempt to send images to F13.
- Calling an LLM or Jev on every frame.
- Using F13 for the world, background or terrain.
- Accounts, databases, multiplayer, mobile layout, level editor.

## 3. Tech stack

- Language: TypeScript (strict mode). Runtime: Node 20 or newer. Package manager: npm.
- Frontend: Vite with the vanilla TypeScript template. No UI framework and no game engine. Rendering with DOM elements positioned by CSS transforms. Pixel sprites use image-rendering: pixelated. F13 sprites are img elements with a blob or data URL. Never insert F13 SVG with innerHTML. A light CSS drop-shadow outline on F13 sprites helps them sit well on the pixel background.
- Backend: one small Express server run with tsx, in the same repo. It holds the API keys, calls F13 and Jev, and stores the sprite cache on disk. The browser never sees any key.
- Dev: one command (npm run dev) starts both server and Vite, with Vite proxying the api routes to the server (use concurrently). The game itself must also run with only the Vite part (no server), using built-in assets and the rule-based agent.
- Tests: vitest, only for the sprite normalizer and the rule-based agent.
- Plain TypeScript in the browser is the fastest and safest route. No Rust.

## 4. Inputs the agent needs from the user

Do not guess any API details. Before Stage 1, check the folder docs/ for the F13 Espresso documentation (endpoint, auth, request and response format, example calls) and the Jev documentation. If something is missing, ask the user to paste it. Keys go in .env (gitignored), with a committed .env.example listing ESPRESSO_API_KEY and JEV_API_KEY. There is currently no Jev key and access is not guaranteed. This is an open item for the user. Build everything else first, and ask the user which decision-model options are available before starting Stage 5.

## 5. Tone and repo hygiene

- Treat F13 as an ordinary external API dependency, like any other.
- Code comments, README, docs, commit messages, TODOs, console output and UI text must stay neutral and factual. Do not write opinions about the quality, speed or reliability of F13, positive or negative. No marketing language either.
- Describe the architecture accurately: the world is built-in, F13 provides the add-on items.
- Use ordinary engineering wording for fallbacks, for example "built-in sprite used when no generated sprite is available".
- UI may show a small factual badge ("Generated with F13 Espresso") on generated items and factual stats (generation time in ms, SVG size in KB).

## 6. Game design (keep to this)

- Logical world size 1280 by 720, scaled to fit the window with CSS. Fixed timestep game loop with requestAnimationFrame. Pixel sprites are small (about 16 by 16 or 24 by 24) and drawn at 4x to 6x.
- Constant scroll speed (about 300 px per second). Player stays at about 20 percent of the width. Ground at about 80 percent of the height.
- Jump: gravity about 2200 px per second squared, jump speed about 900 px per second (apex about 184 px). Attack: 0.3 second swing; anything in front of the player within weapon reach is defeated.
- Categories and rules:
  - hazard: must be jumped over. Height at most 150 px so it is always jumpable. Touching it costs a heart.
  - enemy: walks slowly toward the player. Defeated by an attack (gives score). Can be large (up to 300 px) when live-spawned. Touching it costs a heart.
  - pickup: 40 to 100 px, collected by touching it (gives score).
  - scenery: any size, no collision, drawn behind the action, scrolls at half speed.
- Random size factor 0.5x to 3x for live-spawned objects, then clamped by the category rules. Hitboxes are the sprite box shrunk to about 80 percent and scale with the sprite.
- Hearts: 3. At zero, show a short "again" screen and restart automatically after 2 seconds.
- Controls in manual mode: Space or Up to jump, J or Right Ctrl to attack.
- Spawner: a simple timer that picks the next item from the pool of built-in enemies, hazards and coins every 1.2 to 2.5 seconds. Live-spawned items go to the front of the queue and appear at the right edge.
- Themes (Stage 6) change the palette of the background and ground.

## 7. Stages

After every stage: the app must run with npm run dev, commit to git, and report to the user in a few lines how to try it. Stop and wait for the user's go-ahead if anything was unclear.

### Stage 1: Setup and API smoke tests (about 20 minutes)
- Scaffold the repo (Vite plus Express, scripts, .env.example, .gitignore, README stub).
- Write the server function that calls F13 with a prompt and returns the SVG, plus a disk cache keyed by a hash of the normalized prompt.
- Write scripts/smoke.ts that generates about 12 prompts for the items we need (hats such as "wizard hat" and "crown", weapons such as "axe" and "sword", pickups such as "gold coin" and "gem", and spawn words such as "penguin" and "volcano") with up to 3 prompt templates (for example the plain word, "<word>, single object", "<word>, game sprite"). Write a contact sheet HTML page so the user can look at all results and pick the best template.
- Record for each result: generation time in ms, SVG size in KB, and whether it has a full-size background rectangle.
- Done when: the user has seen the contact sheet and chosen a prompt template. Save it in a config file.

### Stage 2: Complete pixel-art game, no external APIs (MVP part 1)
- Build the whole game from section 6 with built-in pixel art: player body, default hat and sword, ground tiles, two or three parallax background layers, two or three enemy types, two or three hazard types, coins, hearts and score HUD.
- Hat and weapon slots with anchor points defined once in a config object (hat above the head, weapon at the hand). Attack animation: rotate the weapon around the hand pivot with a CSS transform.
- Manual keyboard control, plus a rule-based agent behind an interface: decide(state) returns "run", "jump" or "attack". State: the nearest object ahead (category, distance, width, height). Decisions are made every 250 ms and the current action stays active in between.
- A mode toggle in the UI: Manual or AI.
- Done when: the game is fully playable, looks complete, and the rule-based agent survives most of the time. This is already a presentable demo.

### Stage 3: F13 add-ons (MVP part 2)
- API route that returns an SVG for a prompt (cache first, then F13). Use the chosen prompt template.
- Sprite normalizer in its own module (with vitest tests): read the viewBox or width and height, remove an obvious full-size background rectangle, reject empty or oversized SVGs (over about 200 KB) or anything containing script or foreignObject, then scale to a target size for its slot (hat width, weapon length, pickup height).
- Client sprite loader with an in-memory cache, a small bouncing placeholder while loading, and the built-in pixel sprite kept in place if generation is unavailable or the result is rejected. Fallback is silent for the player (console log only, neutral wording).
- Customization panel: a text input plus quick preset buttons for the hat and for the weapon. Changing either swaps in the generated sprite. Weapon normalization puts the grip at a known point of the sprite so it uses the same rotation pivot.
- Pickups: when generated coin or gem sprites are cached, they replace the built-in pixel coins in the spawn pool, with whole-sprite CSS spin and bob.
- scripts/pregen.ts reads presets.json (about 20 prompts for hats, weapons and pickups) and fills the cache. Add a simple /gallery page listing all cached sprites, with a delete button for unwanted ones.
- HUD stats for each generation: time and size, for example "F13: 0.9 s, 6 KB".
- Done when: hat, weapon and pickups can be generated or loaded from the cache, and the game is unchanged when the server is off.

### Stage 4: Live spawn (the wow stage)
- Live spawn panel: a text input, a category dropdown (enemy, hazard, pickup, scenery), a "random size" checkbox, and a Spawn button. The object appears at the right edge as soon as it is ready, with the placeholder shown until then.
- Whole-sprite CSS animations per category: pickups spin and bob, enemies bob and squash, hazards sit still, scenery sways slightly.
- A "zoom" button that scales the world up 4x briefly, so the vector objects can be compared with the pixel world at high magnification.
- Done when: typing "penguin" as an enemy gives a (possibly gigantic) penguin that the character has to deal with.

### Stage 5: Pluggable decision model
- Keep the agent interface from Stage 2: decide(state) returns "run", "jump" or "attack". The state is a short text or JSON description of the nearest objects (category, distance, size) and whether the player is on the ground. Add a server route /api/decide that dispatches to a configured backend (env variable DECISION_BACKEND).
- Backends, in the order to implement them. Ask the user which are available, then build the first one that works:
  1. rules: the existing rule-based agent. Always available and always the fallback.
  2. jev: only if the user has a key. Follow the Jev documentation and use the Choice question type with the three options. Show the option probabilities.
  3. llm: a small, fast hosted language model through whichever API key the user has. Prompt it with the state and the three options, ask for exactly one option word, set a very small max output, and parse strictly. Use a short timeout.
  4. learned (optional, no API needed): log (state, action) pairs from the rule-based agent while it plays, then fit a tiny classifier (for example a small decision tree) and run it in the browser or on the server. Label it honestly as a model trained on logged decisions.
- Add a mode switch: Manual, Rules, Model. Ask for a decision about every 250 to 300 ms. Never block the game loop on the request. If a call takes longer than about 800 ms or fails, use the rule-based decision instead.
- Show the active backend, the chosen action and its probability (if available) in the HUD.
- Done when: at least one non-rule backend can play for a minute, and the rule-based fallback works when its key or server is removed.

### Stage 6: Demo polish (only after everything above works)
- 3 or 4 themes (grass, lava, candy, space) as palette swaps for the background and ground, selectable in the UI, with matching preset prompts.
- A demo-safe mode (environment flag) that uses only cached assets and the rule-based agent, for use without a network connection.
- README: how to install, set keys, run, pregenerate, and a short demo script (what to click and type, in order).
- Optional if time remains: simple sound effects, a score screen.

## 8. Working rules for the agent

- Build the smallest thing that satisfies each stage. No abstractions that are not used yet.
- Keep modules small: game, sprites, pixelart, agent, server, config. Put tunable numbers in one config file.
- Handle errors only at the boundaries (API calls, parsing). Use timeouts on every external call.
- No secrets in the client bundle or in git.
- Commit after each stage with a clear, neutral message.
- If a requirement is unclear or an external API behaves differently than documented, stop and ask the user instead of working around it with guesses.
