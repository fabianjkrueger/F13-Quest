import "@fontsource/press-start-2p";
import "@fontsource/jacquard-12";
import "./style.css";
import { buildArt } from "./art";
import { THEMES, WORLD } from "./config";
import { Game, type Mode } from "./game";

const stage = document.querySelector<HTMLElement>("#stage")!;
const world = document.querySelector<HTMLElement>("#world")!;
const game = new Game(world, buildArt(), THEMES.grass!);

function fit() {
  const s = Math.min(stage.clientWidth / WORLD.width, stage.clientHeight / WORLD.height);
  world.style.transform = `scale(${s})`;
  world.style.left = `${(stage.clientWidth - WORLD.width * s) / 2}px`;
  world.style.top = `${(stage.clientHeight - WORLD.height * s) / 2}px`;
}
window.addEventListener("resize", fit);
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

// The game runs without the server; this only shows whether it is reachable.
const status = document.querySelector<HTMLElement>("#server-status")!;
fetch("/api/health")
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((h: { espresso: boolean }) => {
    status.textContent = h.espresso ? "Server: online" : "Server: online, no F13 key";
    status.classList.add("on");
  })
  .catch(() => {
    status.textContent = "Server: offline (built-in sprites)";
  });

game.start();
