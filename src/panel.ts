/** Customization panel: generate a hat, weapon or treasure from a typed word. */
import presets from "../config/presets.json";
import { PLAYER } from "./config";
import type { Game } from "./game";
import { loadSprite, SpriteUnavailable, type LoadedSprite, type Slot } from "./sprites";

/** Customizable items: the three cards, plus the heart (a subsection of the Treasure card). */
type ItemSlot = Exclude<Slot, "spawn"> | "heart";

const LABELS: Record<ItemSlot, { title: string; placeholder: string; builtin: string }> = {
  hat: { title: "Hat", placeholder: "e.g. wizard hat", builtin: "Built-in helmet" },
  weapon: { title: "Weapon", placeholder: "e.g. frying pan", builtin: "Built-in sword" },
  pickup: { title: "Treasure", placeholder: "e.g. gold coin", builtin: "Built-in coin" },
  heart: { title: "Heart", placeholder: "e.g. health potion", builtin: "Built-in heart" },
};

/** The loader slot (sizing) used for each item. */
const loaderSlot = (item: ItemSlot): Slot => (item === "heart" ? "pickup" : item);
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

const SCALE_KEY = "f13quest.weaponScale";

/** Slider that scales the weapon (and its reach); the value is remembered in the browser. */
function weaponSizeSlider(game: Game): HTMLElement {
  const { min, max, step } = PLAYER.weaponScale;
  const row = document.createElement("label");
  row.className = "slider";
  row.innerHTML = `<span>Size</span><input type="range" /><output></output>`;
  const range = row.querySelector("input")!;
  const out = row.querySelector("output")!;
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  let initial = 1;
  try {
    initial = Number(localStorage.getItem(SCALE_KEY) ?? 1) || 1;
  } catch {
    // storage unavailable: start at normal size
  }
  const apply = (value: number, persist: boolean) => {
    game.setWeaponScale(value);
    out.textContent = `${Math.round(value * 100)}%`;
    if (!persist) return;
    try {
      localStorage.setItem(SCALE_KEY, String(value));
    } catch {
      // storage unavailable: the size lasts for this page only
    }
  };
  range.value = String(initial);
  apply(Number(range.value), false);
  range.addEventListener("input", () => apply(Number(range.value), true));
  range.addEventListener("change", () => range.blur());
  return row;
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
  else if (slot === "pickup") game.setPickup("coin", sprite);
  else game.setPickup("heart", sprite);
}

export function buildPanel(root: HTMLElement, game: Game, serverOnline: boolean, cachedWords: Set<string>, theme: string) {
  let loading = 0;
  const saved = readSaved();

  let treasureCard: HTMLElement | null = null;
  for (const slot of Object.keys(LABELS) as ItemSlot[]) {
    const label = LABELS[slot];
    const sub = slot === "heart";
    const card = document.createElement("section");
    card.className = sub ? "sub" : "card";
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
      const onPlayer = slot === "hat" || slot === "weapon";
      if (onPlayer) game.setLoading(++loading > 0);
      try {
        const sprite = await loadSprite(word, loaderSlot(slot));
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
        if (onPlayer) game.setLoading(--loading > 0);
      }
    };

    const markCached = () =>
      chips.querySelectorAll<HTMLButtonElement>("[data-word]").forEach((b) => b.classList.toggle("cached", cachedWords.has(b.dataset.word!)));

    const chip = (text: string, onClick: () => void, word?: string) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      if (word) b.dataset.word = word.toLowerCase();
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

    if (slot === "weapon") card.insertBefore(weaponSizeSlider(game), status);
    if (sub) {
      const spawn = document.createElement("button");
      spawn.type = "button";
      spawn.className = "spawn-heart";
      spawn.textContent = "Spawn heart";
      spawn.addEventListener("click", () => {
        game.spawnHeart();
        spawn.blur();
      });
      card.querySelector("h2")!.after(spawn);
      treasureCard?.appendChild(card);
    } else {
      root.appendChild(card);
    }
    if (slot === "pickup") treasureCard = card;
  }

  root.prepend(summonCard(game, serverOnline, cachedWords, theme));

  // A cached gem replaces the built-in gem as well.
  if (serverOnline && cachedWords.has("gem")) {
    loadSprite("gem", "pickup", true)
      .then((s) => game.setPickup("gem", s))
      .catch(() => console.info("Generated gem sprite not available; built-in sprite kept."));
  }
}

const RECENT_KEY = "f13quest.recent";
const AUTO_KEY = "f13quest.autoSummon";
const RECENT_MAX = 10;

/** Recent summons, newest first. Older saved entries of other categories are dropped. */
function readRecent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown[];
    if (!Array.isArray(list)) return [];
    return list.flatMap((r) => {
      if (typeof r === "string") return [r];
      const old = r as { word?: unknown; category?: unknown } | null;
      return old && typeof old.word === "string" && old.category === "enemy" ? [old.word] : [];
    });
  } catch {
    return [];
  }
}

function writeRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // storage unavailable: the list lasts for this page only
  }
}

/** Live spawn: generate an enemy from a word and send it into the world. */
function summonCard(game: Game, serverOnline: boolean, cachedWords: Set<string>, initialTheme: string): HTMLElement {
  const card = document.createElement("section");
  card.className = "card summon";
  card.innerHTML = `
    <div class="summon-head"><h2>Summon a Monster</h2><button type="button" class="zoom-btn" title="Pause and magnify the last summoned enemy">Zoom</button></div>
    <form class="forge big"><input maxlength="80" autocomplete="off" spellcheck="false" placeholder="Type anything, hit Enter" /><button type="submit">Summon!</button></form>
    <div class="summon-row">
      <label class="random"><input type="checkbox" checked /> Random size</label>
      <label class="auto" title="Every few seconds a random already generated monster walks in (no new generation)"><input type="checkbox" /> Auto-summon from cache</label>
    </div>
    <div class="list"><span class="list-label">Recent</span><div class="chips recent"></div></div>
    <div class="list"><span class="list-label">Ideas</span><div class="chips ideas"></div></div>
    <div class="list"><span class="list-label">Theme</span><div class="chips ideas theme-ideas"></div></div>
    <div class="status">Whatever you type walks in from the right as an enemy.</div>`;
  const form = card.querySelector("form")!;
  const input = form.querySelector("input")!;
  const randomSize = card.querySelector<HTMLInputElement>(".random input")!;
  const autoSummon = card.querySelector<HTMLInputElement>(".auto input")!;
  const zoom = card.querySelector<HTMLButtonElement>(".zoom-btn")!;
  const recentEl = card.querySelector<HTMLElement>(".recent")!;
  const ideas = card.querySelector<HTMLElement>(".ideas")!;
  const themeIdeas = card.querySelector<HTMLElement>(".theme-ideas")!;
  const status = card.querySelector<HTMLElement>(".status")!;

  let recent = readRecent();
  const renderRecent = () => {
    recentEl.replaceChildren();
    if (!recent.length) {
      const empty = document.createElement("span");
      empty.className = "empty";
      empty.textContent = "Your summons appear here.";
      recentEl.appendChild(empty);
    }
    for (const word of recent) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = word;
      b.title = `Summon "${word}" again`;
      b.addEventListener("click", () => {
        input.value = word;
        void summon(word);
        b.blur();
      });
      recentEl.appendChild(b);
    }
  };
  // New summons go to the front; summoning one that is already listed keeps the order.
  const remember = (word: string) => {
    if (recent.includes(word)) return;
    recent = [word, ...recent].slice(0, RECENT_MAX);
    writeRecent(recent);
    renderRecent();
    if (autoSummon.checked) scheduleAuto();
  };

  zoom.addEventListener("click", () => {
    game.zoom();
    zoom.blur();
  });

  /** `remembered` is false for Ideas: they do not go into (or reorder) the Recent list. */
  const summon = async (word: string, remembered = true) => {
    const done = game.addPending(word);
    status.className = "status busy";
    status.textContent = `Summoning "${word}" with F13 Espresso...`;
    try {
      const sprite = await loadSprite(word, "spawn");
      const factor = game.spawnLive(sprite, "enemy", randomSize.checked);
      status.className = "status ok";
      status.textContent = `"${sprite.word}" summoned, ${factor.toFixed(1)}x · ${statText(sprite)}`;
      game.showStat(`${sprite.word} · ${statText(sprite)}`);
      cachedWords.add(sprite.word);
      markIdeas();
      if (remembered) remember(sprite.word);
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
    card.querySelectorAll<HTMLButtonElement>(".ideas [data-word]").forEach((b) => b.classList.toggle("cached", cachedWords.has(b.dataset.word!)));
  const ideaButton = (word: string, parent: HTMLElement) => {
    const b = document.createElement("button");
    b.type = "button";
    // Optional short button name for a long prompt (presets.json "labels").
    const label = (presets.labels as Record<string, string> | undefined)?.[word];
    b.textContent = label ?? word;
    if (label) b.title = word;
    // Cached prompts are stored lower-case.
    b.dataset.word = word.toLowerCase();
    b.addEventListener("click", () => {
      input.value = word;
      void summon(word, false);
      b.blur();
    });
    parent.appendChild(b);
  };
  for (const word of presets.spawn) ideaButton(word, ideas);
  let currentTheme = initialTheme;
  const showThemeIdeas = (theme: string) => {
    currentTheme = theme;
    themeIdeas.replaceChildren();
    for (const word of (presets.theme as Record<string, string[]>)[theme] ?? []) ideaButton(word, themeIdeas);
    markIdeas();
    if (!serverOnline) themeIdeas.querySelectorAll("button").forEach((b) => (b.disabled = true));
  };
  showThemeIdeas(initialTheme);

  // Auto-summon: while on, half of the spawner's enemies are random cached F13 monsters
  // (from Ideas, theme ideas and Recent); the other half stay built-in pixel monsters.
  const autoWords = () => {
    const themeWords = (presets.theme as Record<string, string[]>)[currentTheme] ?? [];
    const words = [...presets.spawn, ...themeWords, ...recent];
    return [...new Set(words)].filter((w) => cachedWords.has(w.toLowerCase()));
  };
  let autoSprites: LoadedSprite[] = [];
  let autoLoad = 0;
  const scheduleAuto = () => {
    const mine = ++autoLoad;
    if (!autoSummon.checked) {
      game.setCachedEnemies(null);
      return;
    }
    // Loads every cached sprite once (no generation), then hands the spawner a picker.
    void Promise.allSettled(autoWords().map((w) => loadSprite(w, "spawn", true))).then((results) => {
      if (mine !== autoLoad) return;
      autoSprites = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      game.setCachedEnemies(
        autoSprites.length
          ? () => ({ sprite: autoSprites[Math.floor(Math.random() * autoSprites.length)]!, randomSize: randomSize.checked })
          : null,
      );
    });
  };
  try {
    autoSummon.checked = localStorage.getItem(AUTO_KEY) === "on";
  } catch {
    // storage unavailable: off
  }
  autoSummon.addEventListener("change", () => {
    try {
      localStorage.setItem(AUTO_KEY, autoSummon.checked ? "on" : "off");
    } catch {
      // storage unavailable: the choice is not remembered
    }
    autoSummon.blur();
    scheduleAuto();
  });
  scheduleAuto();
  window.addEventListener("themechange", (e) => {
    showThemeIdeas((e as CustomEvent<string>).detail);
    scheduleAuto();
  });
  renderRecent();

  // The word stays in the field and the field keeps focus, so every Enter summons another one.
  // Focusing selects the word for quick replacing; Escape leaves the field (keyboard controls work again).
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") input.blur();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const word = input.value.trim();
    if (word) void summon(word);
  });

  if (!serverOnline) {
    card.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button").forEach((c) => {
      if (c !== zoom) c.disabled = true;
    });
    status.textContent = "Needs the server (offline)";
  }
  return card;
}
