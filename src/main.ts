import "@fontsource/press-start-2p";
import "@fontsource/jacquard-12";
import "./style.css";
import { buildArt } from "./art";
import { THEMES, WORLD } from "./config";
import { Game, type Mode, type RemoteDecision } from "./game";
import { buildPanel } from "./panel";
import { setMuted, unlockAudio } from "./sound";
import { setupLogin } from "./login";
import { heartGainedLine, heartLostLine, levelLine, milestoneLine, quip } from "./lines";
import { say } from "./voice";

const stage = document.querySelector<HTMLElement>("#stage")!;
const world = document.querySelector<HTMLElement>("#world")!;
const THEME_KEY = "f13quest.theme";
let themeName = "grass";
try {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved && THEMES[saved]) themeName = saved;
} catch {
  // storage unavailable: default theme
}
const game = new Game(world, buildArt(), THEMES[themeName]!);

/** Theme buttons in the header; other parts listen for the "themechange" event. */
const themeButtons = document.querySelector<HTMLElement>("#themes")!;
function setTheme(name: string) {
  themeName = name;
  game.setTheme(THEMES[name]!);
  themeButtons.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("active", b.dataset.theme === name));
  try {
    localStorage.setItem(THEME_KEY, name);
  } catch {
    // storage unavailable: the theme is not remembered
  }
  window.dispatchEvent(new CustomEvent("themechange", { detail: name }));
}
for (const [name, theme] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.dataset.theme = name;
  b.textContent = theme.name;
  b.addEventListener("click", () => {
    setTheme(name);
    b.blur();
  });
  themeButtons.appendChild(b);
}
setTheme(themeName);

/**
 * Fills the stage: the world height fits the stage and the visible width grows
 * with wide windows (up to WORLD.maxWidth). Narrow windows keep 1280 x 720, centred.
 */
function fit() {
  const sw = stage.clientWidth;
  const sh = stage.clientHeight;
  let s = sh / WORLD.height;
  let width = sw / s;
  if (width < WORLD.width) {
    s = sw / WORLD.width;
    width = WORLD.width;
  }
  width = Math.min(width, WORLD.maxWidth);
  game.setViewWidth(width);
  world.style.transform = `scale(${s})`;
  world.style.left = `${(sw - width * s) / 2}px`;
  world.style.top = `${(sh - WORLD.height * s) / 2}px`;
}
new ResizeObserver(fit).observe(stage);
fit();

const modeButtons = document.querySelectorAll<HTMLButtonElement>("[data-mode]");
function setMode(mode: Mode) {
  game.setMode(mode);
  modeButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
}
modeButtons.forEach((b) =>
  b.addEventListener("click", () => {
    setMode(b.dataset.mode as Mode);
    b.blur();
  }),
);
setMode("rules");

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    game.input("jump");
  } else if (e.code === "KeyJ" || e.code === "ControlRight") {
    e.preventDefault();
    game.input("attack");
  }
});

game.start();

// Sound: the audio context starts on the first user gesture; the on/off choice is remembered.
const SOUND_KEY = "f13quest.sound";
const soundBtn = document.querySelector<HTMLButtonElement>("#sound")!;
let soundOn = true;
try {
  soundOn = localStorage.getItem(SOUND_KEY) !== "off";
} catch {
  // storage unavailable: sound on
}
const showSound = () => {
  setMuted(!soundOn);
  soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
  soundBtn.classList.toggle("active", soundOn);
};
showSound();
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  showSound();
  soundBtn.blur();
  try {
    localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off");
  } catch {
    // storage unavailable: the choice is not remembered
  }
});
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, unlockAudio, { capture: true });

/** Spoken lines by Gradium at every run and level start; the line also shows in the HUD. */
function enableVoice() {
  const show = (text: string) => game.showStat(`Gradium: "${text}"`);
  game.onLevelStart = (level, previous) => void say(levelLine(level, previous), show);
  game.onSlainMilestone = (names) => void say(milestoneLine(names), show, true);
  game.onHeartLost = (heartsLeft) => void say(heartLostLine(heartsLeft), show, true);
  game.onHeartGained = (hearts) => void say(heartGainedLine(hearts >= 3), show, true);
  const sayBtn = document.querySelector<HTMLButtonElement>("#say")!;
  sayBtn.hidden = false;
  sayBtn.addEventListener("click", () => {
    sayBtn.blur();
    void say(quip(game.snapshot()), show);
  });
  // Greet the run that is already under way (audio plays once the page has had a click or key press).
  void say(levelLine(1, null), show);
}

/** Gemini mode: decisions come from the server's /api/decide (Gemini Decision 1). */
function enableGemini() {
  game.remoteDecide = async (state) => {
    const res = await fetch("/api/decide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) throw new Error(res.status === 429 ? "rate limited" : `decide failed: HTTP ${res.status}`);
    return (await res.json()) as RemoteDecision;
  };
  const b = document.querySelector<HTMLButtonElement>("[data-mode=gemini]")!;
  b.disabled = false;
  b.title = "Decisions by Gemini Decision 1";
}

// The game runs without the server; generated sprites need it.
async function connect() {
  const status = document.querySelector<HTMLElement>("#server-status")!;
  const panel = document.querySelector<HTMLElement>("#panel")!;
  try {
    const health = (await (await fetch("/api/health", { signal: AbortSignal.timeout(3000) })).json()) as {
      espresso: boolean;
      decisions: boolean;
      voice: boolean;
      login: boolean;
    };
    if (health.login) setupLogin(game);
    if (health.decisions) enableGemini();
    if (health.voice) enableVoice();
    const cache = (await (await fetch("/api/cache")).json()) as { prompt: string }[];
    status.textContent = health.espresso ? "Server: online" : "Server: online, no F13 key";
    status.classList.add("on");
    buildPanel(panel, game, true, new Set(cache.map((c) => c.prompt)), themeName);
  } catch {
    status.textContent = "Server: offline (built-in sprites)";
    buildPanel(panel, game, false, new Set(), themeName);
  }
  fit();
}
void connect();
