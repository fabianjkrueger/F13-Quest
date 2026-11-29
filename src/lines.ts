/** What the knight says: run and level starts, milestones, and on-demand comments. Pure text. */
import presets from "../config/presets.json";
import type { LevelStats } from "./game";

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

/**
 * A short spoken name for a monster: its preset label if it has one, otherwise the word without
 * articles, cut at a comma, "X of Y" reduced to Y, and at most the last two words.
 */
export function shortName(word: string): string {
  const labels = (presets as { labels?: Record<string, string> }).labels ?? {};
  const label = Object.entries(labels).find(([w]) => w.toLowerCase() === word.toLowerCase())?.[1];
  if (label) return label;
  let name = word.split(",")[0]!.trim();
  const stripArticles = (s: string) => s.replace(/^(a|an|the)\s+/i, "").trim();
  name = stripArticles(name);
  if (name.split(/\s+/).length > 3 || name.length > 22) {
    const of = name.toLowerCase().lastIndexOf(" of ");
    name = of >= 0 ? stripArticles(name.slice(of + 4)) : name;
  }
  const words = name.split(/\s+/);
  if (words.length > 3 || name.length > 22) name = words.slice(-2).join(" ");
  return name;
}

/** English plural of the last word ("penguin" -> "penguins", "candy" -> "candies"). */
export function plural(name: string): string {
  if (/[^aeiou]y$/i.test(name)) return name.slice(0, -1) + "ies";
  if (/(s|x|z|ch|sh)$/i.test(name)) return name + "es";
  return name + "s";
}

/** The line at every 10th monster slain, naming the most common monster of the wave. */
export function milestoneLine(slain: number, names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  // Most frequent; on a tie the most recently slain wins.
  let top = "";
  let best = 0;
  for (const n of [...names].reverse()) if ((counts.get(n) ?? 0) > best) [top, best] = [n, counts.get(n)!];
  const closer = pick(["Who's next?", "Keep them coming!", "Unstoppable!", "For glory!"]);
  if (best < 2) return `${slain} monsters slain! ${closer}`;
  return `${slain} monsters slain, mostly ${plural(shortName(top))}! ${closer}`;
}
