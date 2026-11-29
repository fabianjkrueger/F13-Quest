import "@fontsource/press-start-2p";
import "@fontsource/jacquard-12";
import "./style.css";

interface Entry {
  key: string;
  prompt: string;
  ms: number;
  bytes: number;
  createdAt: string;
}

const root = document.querySelector<HTMLElement>("#gallery")!;

async function render() {
  let entries: Entry[];
  try {
    entries = (await (await fetch("/api/cache")).json()) as Entry[];
  } catch {
    root.textContent = "Server offline.";
    return;
  }
  root.replaceChildren();
  if (!entries.length) root.textContent = "No cached sprites yet. Run npm run pregen or forge an item in the game.";
  for (const e of entries) {
    const card = document.createElement("figure");
    card.className = "card tile";
    const img = new Image();
    img.src = `/api/cache/${e.key}.svg`;
    img.alt = e.prompt;
    // The server refuses SVGs that fail the checks (e.g. over 200 KB); say so instead of a broken image.
    img.addEventListener("error", () => {
      const note = document.createElement("div");
      note.className = "rejected";
      note.textContent = "Not used: failed the SVG checks (e.g. larger than 200 KB)";
      img.replaceWith(note);
    });
    const cap = document.createElement("figcaption");
    const name = document.createElement("strong");
    name.textContent = e.prompt;
    const stats = document.createElement("span");
    stats.textContent = `${(e.ms / 1000).toFixed(1)} s · ${(e.bytes / 1024).toFixed(1)} KB`;
    const del = document.createElement("button");
    del.textContent = "Delete";
    let armed = false;
    del.addEventListener("click", async () => {
      if (!armed) {
        armed = true;
        del.textContent = "Sure?";
        return;
      }
      await fetch(`/api/cache/${e.key}`, { method: "DELETE" });
      card.remove();
    });
    cap.append(name, stats, del);
    card.append(img, cap);
    root.appendChild(card);
  }
}
void render();
