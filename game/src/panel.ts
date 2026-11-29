/** Customization panel: generate a hat, weapon or treasure from a typed word. */
import presets from "../config/presets.json";
import type { Category } from "./agent";
import type { Game } from "./game";
import { loadSprite, SpriteUnavailable, type LoadedSprite, type Slot } from "./sprites";

type ItemSlot = Exclude<Slot, "spawn">;

const LABELS: Record<ItemSlot, { title: string; placeholder: string; builtin: string }> = {
  hat: { title: "Hat", placeholder: "e.g. wizard hat", builtin: "Built-in helmet" },
  weapon: { title: "Weapon", placeholder: "e.g. axe", builtin: "Built-in sword" },
  pickup: { title: "Treasure", placeholder: "e.g. gold coin", builtin: "Built-in coin" },
};
const STORAGE_KEY = "f13quest.items";

type Saved = Partial<Record<ItemSlot, string | null>>;

function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

function save(slot: ItemSlot, word: string | null) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSaved(), [slot]: word }));
  } catch {
    // storage unavailable: choices are not remembered
  }
}

export const statText = (s: LoadedSprite) =>
  `F13: ${(s.ms / 1000).toFixed(1)} s, ${(s.bytes / 1024).toFixed(1)} KB${s.cached ? " (cached)" : ""}`;

function apply(game: Game, slot: ItemSlot, sprite: LoadedSprite | null) {
  if (slot === "hat") game.setHat(sprite);
  else if (slot === "weapon") game.setWeapon(sprite);
  else game.setPickup("coin", sprite);
}

export function buildPanel(root: HTMLElement, game: Game, serverOnline: boolean, cachedWords: Set<string>) {
  let loading = 0;
  const saved = readSaved();

  for (const slot of Object.keys(LABELS) as ItemSlot[]) {
    const label = LABELS[slot];
    const card = document.createElement("section");
    card.className = "card";
    card.innerHTML = `
      <h2></h2>
      <form class="forge"><input maxlength="40" autocomplete="off" spellcheck="false" /><button type="submit">Forge</button></form>
      <div class="chips"></div>
      <div class="status"></div>`;
    card.querySelector("h2")!.textContent = label.title;
    const form = card.querySelector("form")!;
    const input = card.querySelector("input")!;
    const button = card.querySelector<HTMLButtonElement>("button[type=submit]")!;
    const chips = card.querySelector<HTMLElement>(".chips")!;
    const status = card.querySelector<HTMLElement>(".status")!;
    input.placeholder = label.placeholder;
    status.textContent = label.builtin;

    let token = 0;
    let ticker = 0;

    const useBuiltin = () => {
      token++;
      clearInterval(ticker);
      apply(game, slot, null);
      save(slot, null);
      status.textContent = label.builtin;
      status.className = "status";
    };

    const generate = async (word: string, quiet = false) => {
      const mine = ++token;
      const t0 = performance.now();
      clearInterval(ticker);
      status.className = "status busy";
      const tick = () => (status.textContent = `Generating "${word}" with F13 Espresso... ${Math.round((performance.now() - t0) / 1000)} s`);
      tick();
      ticker = window.setInterval(tick, 1000);
      if (slot !== "pickup") game.setLoading(++loading > 0);
      try {
        const sprite = await loadSprite(word, slot);
        if (mine !== token) return;
        apply(game, slot, sprite);
        save(slot, word);
        status.className = "status ok";
        status.textContent = `"${sprite.word}" · Generated with F13 Espresso · ${statText(sprite).slice(5)}`;
        cachedWords.add(sprite.word);
        markCached();
        if (!quiet) game.showStat(`${sprite.word} · ${statText(sprite)}`);
      } catch (err) {
        if (mine !== token) return;
        const reason = err instanceof SpriteUnavailable ? `${err.code}: ${err.message}` : String(err);
        console.info(`Generated sprite for "${word}" not available (${reason}); built-in sprite kept.`);
        status.className = "status";
        status.textContent =
          err instanceof SpriteUnavailable && err.code === "unsupported_request"
            ? `"${word}" could not be drawn; try other words`
            : `"${word}" not available; current ${label.title.toLowerCase()} kept`;
      } finally {
        if (mine === token) clearInterval(ticker);
        if (slot !== "pickup") game.setLoading(--loading > 0);
      }
    };

    const markCached = () =>
      chips.querySelectorAll<HTMLButtonElement>("[data-word]").forEach((b) => b.classList.toggle("cached", cachedWords.has(b.dataset.word!)));

    const chip = (text: string, onClick: () => void, word?: string) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      if (word) b.dataset.word = word;
      b.addEventListener("click", () => {
        onClick();
        b.blur();
      });
      chips.appendChild(b);
      return b;
    };
    chip("Default", useBuiltin).classList.add("default");
    for (const word of presets[slot]) chip(word, () => void generate(word), word);
    markCached();

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const word = input.value.trim();
      if (!word) return;
      input.blur();
      void generate(word);
    });

    if (!serverOnline) {
      input.disabled = button.disabled = true;
      chips.querySelectorAll("button").forEach((b) => (b.disabled = true));
      status.textContent = `${label.builtin} (server offline)`;
    } else if (saved[slot]) {
      void generate(saved[slot]!, true);
    } else if (slot === "pickup" && cachedWords.has("gold coin")) {
      void generate("gold coin", true);
    }

    root.appendChild(card);
  }

  root.appendChild(summonCard(game, serverOnline, cachedWords));

  // A cached gem replaces the built-in gem as well.
  if (serverOnline && cachedWords.has("gem")) {
    loadSprite("gem", "pickup", true)
      .then((s) => game.setPickup("gem", s))
      .catch(() => console.info("Generated gem sprite not available; built-in sprite kept."));
  }
}

const CATEGORIES: Category[] = ["enemy", "hazard", "pickup", "scenery"];

/** Live spawn: generate an object from a word and send it into the world. */
function summonCard(game: Game, serverOnline: boolean, cachedWords: Set<string>): HTMLElement {
  const card = document.createElement("section");
  card.className = "card";
  card.innerHTML = `
    <h2>Summon</h2>
    <form class="forge"><input maxlength="40" autocomplete="off" spellcheck="false" placeholder="e.g. penguin" /><button type="submit">Spawn</button></form>
    <div class="summon-row">
      <select aria-label="Category"></select>
      <label><input type="checkbox" checked /> Random size</label>
      <button type="button" class="zoom-btn">Zoom 4x</button>
    </div>
    <div class="chips"></div>
    <div class="status">Type anything; it enters from the right.</div>`;
  const form = card.querySelector("form")!;
  const input = form.querySelector("input")!;
  const select = card.querySelector("select")!;
  const randomSize = card.querySelector<HTMLInputElement>("input[type=checkbox]")!;
  const zoom = card.querySelector<HTMLButtonElement>(".zoom-btn")!;
  const chips = card.querySelector<HTMLElement>(".chips")!;
  const status = card.querySelector<HTMLElement>(".status")!;
  for (const c of CATEGORIES) select.add(new Option(c, c));

  zoom.addEventListener("click", () => {
    game.zoom();
    zoom.blur();
  });

  const summon = async (word: string, category: Category) => {
    const done = game.addPending(word);
    status.className = "status busy";
    status.textContent = `Summoning "${word}" as ${category} with F13 Espresso...`;
    try {
      const sprite = await loadSprite(word, "spawn");
      const factor = game.spawnLive(sprite, category, randomSize.checked);
      status.className = "status ok";
      status.textContent = `"${sprite.word}" summoned as ${category}, ${factor.toFixed(1)}x · ${statText(sprite)}`;
      game.showStat(`${sprite.word} · ${statText(sprite)}`);
      cachedWords.add(sprite.word);
      mark();
    } catch (err) {
      const reason = err instanceof SpriteUnavailable ? `${err.code}: ${err.message}` : String(err);
      console.info(`Generated sprite for "${word}" not available (${reason}); nothing spawned.`);
      status.className = "status";
      status.textContent =
        err instanceof SpriteUnavailable && err.code === "unsupported_request"
          ? `"${word}" could not be drawn; try other words`
          : `"${word}" not available right now`;
    } finally {
      done();
    }
  };

  const spawnPresets = presets.spawn as Record<string, Category>;
  const mark = () =>
    chips.querySelectorAll<HTMLButtonElement>("[data-word]").forEach((b) => b.classList.toggle("cached", cachedWords.has(b.dataset.word!)));
  for (const [word, category] of Object.entries(spawnPresets)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = word;
    b.dataset.word = word;
    b.title = `Spawns as ${category}`;
    b.addEventListener("click", () => {
      select.value = category;
      void summon(word, category);
      b.blur();
    });
    chips.appendChild(b);
  }
  mark();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const word = input.value.trim();
    if (!word) return;
    input.value = "";
    input.blur();
    void summon(word, select.value as Category);
  });

  if (!serverOnline) {
    card.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>("input, button, select").forEach((c) => {
      if (c !== zoom) c.disabled = true;
    });
    status.textContent = "Needs the server (offline)";
  }
  return card;
}
