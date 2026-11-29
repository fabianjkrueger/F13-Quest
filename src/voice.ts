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

/** A short comment on the current run, for the "Say something!" button. */
export function quip(s: { level: number; score: number; hearts: number; slain: number; treasure: number }): string {
  const options = [
    "For glory!",
    "Bring it on!",
    "Is that all you've got?",
    s.hearts === 1 ? "One heart left. Stay sharp!" : `${s.hearts} hearts and still standing!`,
    s.slain > 0 ? `${s.slain} ${s.slain === 1 ? "monster" : "monsters"} down so far.` : "No monsters slain yet. Where are they?",
    s.treasure > 0 ? `${s.treasure} treasures in my pocket!` : "My pockets are empty!",
    `Level ${s.level}, and I'm just warming up.`,
    `Score ${s.score}. Not bad, right?`,
  ];
  return pick(options);
}

/** The line at every 10th monster slain. */
export function milestoneLine(slain: number): string {
  return `${slain} monsters slain! ${pick(["Who's next?", "Keep them coming!", "Unstoppable!", "For glory!"])}`;
}

let playing = false;
/** One important line waiting for the current line to finish (newer replaces older). */
let queued: { text: string; onShow?: (text: string) => void } | null = null;
/** A line the browser refused to play (no click or key press yet); retried on the first one. */
let blocked: { audio: HTMLAudioElement; url: string; text: string; at: number; onShow?: (text: string) => void } | null = null;
const BLOCKED_MAX_AGE_MS = 20_000;

/** Plays the audio; resolves true when it played to the end, false when the browser blocked it. */
function playAudio(audio: HTMLAudioElement): Promise<boolean> {
  return new Promise((resolve) => {
    audio.onended = () => resolve(true);
    audio.onerror = () => resolve(true);
    audio.play().catch(() => resolve(false));
  });
}

async function playLine(audio: HTMLAudioElement, url: string, text: string, onShow?: (text: string) => void) {
  // The caption appears only when the line is really audible.
  audio.onplaying = () => onShow?.(text);
  const played = await playAudio(audio);
  if (played) URL.revokeObjectURL(url);
  else blocked = { audio, url, text, at: Date.now(), onShow };
}

/** Plays a line that was blocked before the first user gesture, if it is still recent. */
function retryBlocked(e: Event) {
  const b = blocked;
  blocked = null;
  if (!b) return;
  // A click on "Say something!" asks for a new line, so the waiting one is dropped.
  const onSayButton = e.target instanceof Element && e.target.closest("[data-voice-trigger]") !== null;
  if (onSayButton || isMuted() || Date.now() - b.at > BLOCKED_MAX_AGE_MS || playing) {
    URL.revokeObjectURL(b.url);
    return;
  }
  playing = true;
  void playLine(b.audio, b.url, b.text, b.onShow).finally(() => (playing = false));
}
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, retryBlocked, { capture: true });

/**
 * Speaks a line unless sound is off. While another line plays, the line is skipped, or with
 * `mustPlay` it waits and plays right after. Failures are silent.
 */
export async function say(text: string, onShow?: (text: string) => void, mustPlay = false): Promise<void> {
  if (isMuted()) return;
  if (playing) {
    if (mustPlay) queued = { text, onShow };
    return;
  }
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
    await playLine(audio, url, text, onShow);
  } catch (err) {
    console.info(`Spoken line not available (${err instanceof Error ? err.message : String(err)}).`);
  } finally {
    playing = false;
    const next = queued;
    queued = null;
    if (next) void say(next.text, next.onShow, true);
  }
}
