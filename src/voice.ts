/**
 * Spoken lines (Gradium Text-to-Speech through the server's /api/voice): a greeting when a run
 * starts and a short verdict on the previous level when a new one starts.
 */
import type { LevelStats } from "./game";
import { isMuted } from "./sound";

const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;

/** The line for a level start; `previous` is null at the start of a run. */
export function levelLine(level: number, previous: LevelStats | null): string {
  if (!previous) return pick(["Hey, let's go!", "Here we go, brave knight!", "Onward! Let's go!"]);
  const { slain, treasure, hits } = previous;
  const verdict =
    hits === 0 && slain > 0
      ? `${slain} ${slain === 1 ? "monster" : "monsters"} down, not a scratch!`
      : hits === 0
        ? "Not a scratch!"
        : hits >= 2
          ? "Ouch, that hurt. Careful now."
          : slain >= 3
            ? `${slain} monsters down. Nice work.`
            : treasure >= 5
              ? "Nice loot!"
              : "Still standing.";
  return `Level ${level}! ${verdict} ${pick(["Let's go!", "Keep it up!", "Onward!"])}`;
}

let playing = false;

/** Speaks a line unless sound is off or another line is still playing. Failures are silent. */
export async function say(text: string, onShow?: (text: string) => void): Promise<void> {
  if (isMuted() || playing) return;
  playing = true;
  try {
    const res = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    audio.volume = 0.9;
    onShow?.(text);
    await new Promise<void>((resolve) => {
      audio.onended = audio.onerror = () => resolve();
      audio.play().catch(() => resolve()); // browsers block audio before the first click or key press
    });
    URL.revokeObjectURL(url);
  } catch (err) {
    console.info(`Spoken line not available (${err instanceof Error ? err.message : String(err)}).`);
  } finally {
    playing = false;
  }
}
