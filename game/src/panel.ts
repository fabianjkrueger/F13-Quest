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

/** Player-facing reason for a failed generation. */
function failText(word: string, err: unknown, fallback: string): string {
  if (!(err instanceof SpriteUnavailable)) return fallback;
  if (err.code === "unsupported_request") return `"${word}" could not be drawn; try other words`;
  if (err.code === "invalid_word") return `"${word}": ${err.message}`;
  return fallback;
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
      <form class="forge"><input maxlength="80" autocomplete="off" spellcheck="false" /><button type="submit">Forge</button></form>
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
        status.textContent = failText(word, err, `"${word}" not available; current ${label.title.toLowerCase()} kept`);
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

  root.prepend(summonCard(game, serverOnline, cachedWords));

  // A cached gem replaces the built-in gem as well.
  if (serverOnline && cachedWords.has("gem")) {
    loadSprite("gem", "pickup", true)
      .then((s) => game.setPickup("gem", s))
      .catch(() => console.info("Generated gem sprite not available; built-in sprite kept."));
  }
}

const CATEGORIES: Category[] = ["enemy", "hazard", "pickup", "scenery"];
const RECENT_KEY = "f13quest.recent";
const RECENT_MAX = 10;

interface Summoned {
  word: string;
  category: Category;
}

function readRecent(): Summoned[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as Summoned[];
    return Array.isArray(list) ? list.filter((r) => r && typeof r.word === "string" && CATEGORIES.includes(r.category)) : [];
  } catch {
    return [];
  }
}

function writeRecent(list: Summoned[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // storage unavailable: the list lasts for this page only
  }
}

/** Live spawn, enemies first: generate an object from a word and send it into the world. */
function summonCard(game: Game, serverOnline: boolean, cachedWords: Set<string>): HTMLElement {
  const card = document.createElement("section");
  card.className = "card summon";
  card.innerHTML = `
    <div class="summon-head"><h2>Summon a Monster</h2><button type="button" class="zoom-btn">Zoom 4x</button></div>
    <form class="forge big"><input maxlength="80" autocomplete="off" spellcheck="false" placeholder="Type anything: penguin, teapot, cactus..." /><button type="submit">Summon!</button></form>
    <div class="summon-row">
      <div class="seg" role="radiogroup" aria-label="Category"></div>
      <label class="random"><input type="checkbox" checked /> Random size</label>
    </div>
    <div class="list"><span class="list-label">Recent</span><div class="chips recent"></div></div>
    <div class="list"><span class="list-label">Ideas</span><div class="chips ideas"></div></div>
    <div class="status">Whatever you type walks in from the right.</div>`;
  const form = card.querySelector("form")!;
  const input = form.querySelector("input")!;
  const seg = card.querySelector<HTMLElement>(".seg")!;
  const randomSize = card.querySelector<HTMLInputElement>(".random input")!;
  const zoom = card.querySelector<HTMLButtonElement>(".zoom-btn")!;
  const recentEl = card.querySelector<HTMLElement>(".recent")!;
  const ideas = card.querySelector<HTMLElement>(".ideas")!;
  const status = card.querySelector<HTMLElement>(".status")!;

  let category: Category = "enemy";
  const setCategory = (c: Category) => {
    category = c;
    seg.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.cat === c);
      b.setAttribute("aria-checked", String(b.dataset.cat === c));
    });
  };
  for (const c of CATEGORIES) {
    const b = document.createElement("button");
    b.type = "button";
    b.role = "radio";
    b.dataset.cat = c;
    b.textContent = c;
    b.addEventListener("click", () => {
      setCategory(c);
      b.blur();
    });
    seg.appendChild(b);
  }
  setCategory("enemy");

  let recent = readRecent();
  const renderRecent = () => {
    recentEl.replaceChildren();
    if (!recent.length) {
      const empty = document.createElement("span");
      empty.className = "empty";
      empty.textContent = "Your summons appear here.";
      recentEl.appendChild(empty);
    }
    for (const r of recent) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `cat-${r.category}`;
      b.textContent = r.word;
      if (r.category !== "enemy") {
        const tag = document.createElement("small");
        tag.textContent = ` ${r.category}`;
        b.appendChild(tag);
      }
      b.title = `Summon "${r.word}" again as ${r.category}`;
      b.addEventListener("click", () => {
        input.value = r.word;
        setCategory(r.category);
        void summon(r.word, r.category);
        b.blur();
      });
      recentEl.appendChild(b);
    }
  };
  // New summons go to the front; summoning one that is already listed keeps the order.
  const remember = (word: string, c: Category) => {
    if (recent.some((r) => r.word === word && r.category === c)) return;
    recent = [{ word, category: c }, ...recent].slice(0, RECENT_MAX);
    writeRecent(recent);
    renderRecent();
  };

  zoom.addEventListener("click", () => {
    game.zoom();
    zoom.blur();
  });

  const summon = async (word: string, c: Category) => {
    const done = game.addPending(word);
    status.className = "status busy";
    status.textContent = `Summoning "${word}" as ${c} with F13 Espresso...`;
    try {
      const sprite = await loadSprite(word, "spawn");
      const factor = game.spawnLive(sprite, c, randomSize.checked);
      status.className = "status ok";
      status.textContent = `"${sprite.word}" summoned as ${c}, ${factor.toFixed(1)}x · ${statText(sprite)}`;
      game.showStat(`${sprite.word} · ${statText(sprite)}`);
      cachedWords.add(sprite.word);
      markIdeas();
      remember(sprite.word, c);
    } catch (err) {
      const reason = err instanceof SpriteUnavailable ? `${err.code}: ${err.message}` : String(err);
      console.info(`Generated sprite for "${word}" not available (${reason}); nothing spawned.`);
      status.className = "status";
      status.textContent = failText(word, err, `"${word}" not available right now`);
    } finally {
      done();
    }
  };

  const markIdeas = () =>
    ideas.querySelectorAll<HTMLButtonElement>("[data-word]").forEach((b) => b.classList.toggle("cached", cachedWords.has(b.dataset.word!)));
  for (const [word, c] of Object.entries(presets.spawn as Record<string, Category>)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = word;
    b.dataset.word = word;
    b.title = `Summon "${word}" as ${c}`;
    b.addEventListener("click", () => {
      input.value = word;
      setCategory(c);
      void summon(word, c);
      b.blur();
    });
    ideas.appendChild(b);
  }
  markIdeas();
  renderRecent();

  // The word stays in the field so it can be summoned again; focusing selects it for quick replacing.
  input.addEventListener("focus", () => input.select());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const word = input.value.trim();
    if (!word) return;
    input.blur();
    void summon(word, category);
  });

  if (!serverOnline) {
    card.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button").forEach((c) => {
      if (c !== zoom) c.disabled = true;
    });
    status.textContent = "Needs the server (offline)";
  }
  return card;
}
