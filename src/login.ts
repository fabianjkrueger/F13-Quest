/**
 * Login with two-factor verification (Vonage Verify via the server): name + phone number, then the
 * code from the SMS. Logged-in players' runs are saved to the shared Hall of Fame.
 */
import type { Game } from "./game";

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

  const showUser = () => {
    button.textContent = me ? `Knight: ${me} · Log out` : "Log in";
    button.classList.toggle("active", Boolean(me));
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

  // Logged-in runs go to the Hall of Fame; the score screen shows the top 5.
  game.onRunEnd = async (entry) => {
    if (!me) return;
    try {
      const { rank, top } = await api<{ rank: number; top: { name: string; score: number; player: string; at: number }[] }>(
        "/api/scores",
        entry,
      );
      game.showHallOfFame(
        `Hall of Fame · ${me}, rank ${rank}`,
        top.slice(0, 5).map((t, i) => ({ ...t, me: i + 1 === rank })),
      );
    } catch (err) {
      console.info(`Score not saved (${err instanceof Error ? err.message : String(err)}).`);
    }
  };

  api<{ name: string }>("/api/auth/me")
    .then((r) => (me = r.name))
    .catch(() => (me = null))
    .finally(showUser);
}
