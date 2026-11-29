/**
 * Login with two-factor verification (Vonage Verify via the server): name + phone number, then the
 * code from the SMS. Logged-in players' runs are saved to the shared Hall of Fame.
 */
import { formatTime, type Game } from "./game";

interface Run {
  name: string;
  score: number;
  time: number;
  level: number;
  player: string;
  at: number;
}
interface MyScores {
  best: Run[];
  runs: number;
  bestBy: Record<string, number>;
  runsBy: Record<string, number>;
}

let me: string | null = null;

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? `HTTP ${res.status}`);
  return data;
}

export function setupLogin(game: Game) {
  const button = document.querySelector<HTMLButtonElement>("#login")!;
  const dialog = document.querySelector<HTMLDialogElement>("#login-dialog")!;
  const step1 = dialog.querySelector<HTMLFormElement>(".step-1")!;
  const step2 = dialog.querySelector<HTMLFormElement>(".step-2")!;
  const status = dialog.querySelector<HTMLElement>(".login-status")!;
  const nameInput = step1.querySelector<HTMLInputElement>("[name=name]")!;
  const phoneInput = step1.querySelector<HTMLInputElement>("[name=phone]")!;
  const codeInput = step2.querySelector<HTMLInputElement>("[name=code]")!;
  let requestId = "";

  const myButton = document.querySelector<HTMLButtonElement>("#my-scores")!;
  const myDialog = document.querySelector<HTMLDialogElement>("#scores-dialog")!;
  const showUser = () => {
    button.textContent = me ? `Knight: ${me} · Log out` : "Log in";
    button.classList.toggle("active", Boolean(me));
    myButton.hidden = !me;
  };
  const showStep = (n: 1 | 2) => {
    step1.hidden = n !== 1;
    step2.hidden = n !== 2;
    (n === 1 ? nameInput : codeInput).focus();
  };
  const setStatus = (text: string, ok = false) => {
    status.textContent = text;
    status.classList.toggle("ok", ok);
  };

  button.hidden = false;
  button.addEventListener("click", async () => {
    button.blur();
    if (me) {
      await api("/api/auth/logout", {}).catch(() => undefined);
      me = null;
      showUser();
      return;
    }
    setStatus("We send a 6-digit code by SMS (Vonage Verify). Your number is not stored.");
    codeInput.value = "";
    dialog.showModal();
    showStep(1);
  });
  dialog.querySelector(".close")!.addEventListener("click", () => dialog.close());

  step1.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus("Sending code...");
    try {
      ({ requestId } = await api<{ requestId: string }>("/api/auth/start", { name: nameInput.value, phone: phoneInput.value }));
      setStatus(`Code sent to ${phoneInput.value.trim()}. It is valid for 5 minutes.`);
      showStep(2);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not send the code.");
    }
  });

  step2.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus("Checking...");
    try {
      ({ name: me } = await api<{ name: string }>("/api/auth/check", { requestId, code: codeInput.value }));
      setStatus(`Welcome, ${me}!`, true);
      showUser();
      setTimeout(() => dialog.close(), 900);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Code not accepted.");
    }
  });

  // Only logged-in players keep their scores: their best runs and the Hall of Fame show on the score screen.
  game.onRunEnd = async (entry) => {
    if (!me) {
      game.addScoreNote("Log in to keep your scores and see your best runs.", "hint");
      return;
    }
    try {
      const { at, rank, top, mine } = await api<{ at: number; rank: number; top: Run[]; mine: MyScores }>("/api/scores", entry);
      const myIndex = mine.best.findIndex((r) => r.at === at);
      if (myIndex === 0 && mine.runs > 1) game.addScoreNote("New personal best!", "best");
      game.addScoreTable(
        `Your best runs · ${me}`,
        mine.best.slice(0, 5).map((r, i) => [`${i + 1}.`, String(r.score), r.player, formatTime(r.time), `LV ${r.level}`]),
        myIndex < 5 ? myIndex : -1,
      );
      game.addScoreTable(
        `Hall of Fame · rank ${rank}`,
        top.slice(0, 5).map((r, i) => [`${i + 1}.`, String(r.score), r.name, r.player]),
        rank <= 5 ? rank - 1 : -1,
      );
    } catch (err) {
      console.info(`Score not saved (${err instanceof Error ? err.message : String(err)}).`);
    }
  };

  // "My scores": the player's own history, only for logged-in players.
  myButton.addEventListener("click", async () => {
    myButton.blur();
    const body = myDialog.querySelector<HTMLElement>(".my-body")!;
    body.textContent = "Loading...";
    myDialog.showModal();
    try {
      const s = await api<MyScores & { name: string }>("/api/scores/me");
      body.replaceChildren();
      const p = (text: string) => {
        const e = document.createElement("p");
        e.textContent = text;
        body.appendChild(e);
      };
      p(s.runs ? `${s.runs} saved ${s.runs === 1 ? "run" : "runs"}.` : "No saved runs yet. Play a run to start your history.");
      for (const who of ["Rules", "Gemini", "Manual"]) {
        if (s.runsBy[who]) p(`${who}: best ${s.bestBy[who]} in ${s.runsBy[who]} ${s.runsBy[who] === 1 ? "run" : "runs"}`);
      }
      if (s.best.length) {
        const table = document.createElement("table");
        table.className = "scores";
        s.best.forEach((r, i) => {
          const tr = table.insertRow();
          for (const t of [`${i + 1}.`, String(r.score), r.player, formatTime(r.time), `LV ${r.level}`, new Date(r.at).toLocaleDateString()])
            tr.insertCell().textContent = t;
        });
        body.appendChild(table);
      }
    } catch (err) {
      body.textContent = err instanceof Error ? err.message : "Could not load your scores.";
    }
  });
  myDialog.querySelector(".close")!.addEventListener("click", () => myDialog.close());

  api<{ name: string }>("/api/auth/me")
    .then((r) => (me = r.name))
    .catch(() => (me = null))
    .finally(showUser);
}
