import "@fontsource/press-start-2p";
import "@fontsource/jacquard-12";
import "./style.css";
import { buildArt } from "./art";
import { THEMES, WORLD } from "./config";
import { Game, type Mode } from "./game";
import { buildPanel } from "./panel";

const stage = document.querySelector<HTMLElement>("#stage")!;
const world = document.querySelector<HTMLElement>("#world")!;
const game = new Game(world, buildArt(), THEMES.grass!);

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
setMode("ai");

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

// The game runs without the server; generated sprites need it.
async function connect() {
  const status = document.querySelector<HTMLElement>("#server-status")!;
  const panel = document.querySelector<HTMLElement>("#panel")!;
  try {
    const health = (await (await fetch("/api/health", { signal: AbortSignal.timeout(3000) })).json()) as { espresso: boolean };
    const cache = (await (await fetch("/api/cache")).json()) as { prompt: string }[];
    status.textContent = health.espresso ? "Server: online" : "Server: online, no F13 key";
    status.classList.add("on");
    buildPanel(panel, game, true, new Set(cache.map((c) => c.prompt)));
  } catch {
    status.textContent = "Server: offline (built-in sprites)";
    buildPanel(panel, game, false, new Set());
  }
  fit();
}
void connect();
