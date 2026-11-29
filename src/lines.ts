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
      ? pick(["Flawless, not a scratch!", "A clean sweep!", "Not a scratch on me!"])
      : hits === 0
        ? "Not a scratch!"
        : hits >= 2
          ? pick(["Ouch, that hurt. Careful now.", "Bruised, but still standing.", "That one stung."])
          : slain >= 3
            ? pick(["The monsters are piling up.", "Nice work out there.", "My blade is warming up."])
            : treasure >= 5
              ? pick(["Nice loot!", "My pockets are getting heavy!"])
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
    s.slain > 0 ? "Monsters keep falling to my blade." : "No monsters slain yet. Where are they?",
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
  if (/(s|x|z|ch|sh)$/i.test(name) || /(volcano|potato|tomato|hero|echo)$/i.test(name)) return name + "es";
  return name + "s";
}

/**
 * The line after every 10 monsters slain, naming the most common monster among those ten
 * (each group of ten is judged on its own). No numbers are said.
 */
export function milestoneLine(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  // Most frequent; on a tie the most recently slain wins.
  let top = "";
  let best = 0;
  for (const n of [...names].reverse()) if ((counts.get(n) ?? 0) > best) [top, best] = [n, counts.get(n)!];
  // Sometimes a short closer follows, sometimes the line stands alone.
  const closer = Math.random() < 0.4 ? ` ${pick(["Who's next?", "Keep them coming!", "Unstoppable!", "For glory!", "Next!"])}` : "";
  if (best < 2) {
    return pick(["What a brawl!", "That was a fine scuffle!", "Who wants more?", "A colourful crowd, all gone!"]) + closer;
  }
  const them = plural(shortName(top));
  return (
    pick([
      `Take that, ${them}!`,
      `Who keeps sending all these ${them}?`,
      `Run, ${them}, run!`,
      `The ${them} never learn!`,
      `Back where you came from, ${them}!`,
      `${them[0]!.toUpperCase()}${them.slice(1)}? Easy prey.`,
      `Bring more ${them}, I'm not tired yet!`,
      `I'll never look at ${them} the same way again.`,
      `Another heap of ${them}. Next!`,
      `So many ${them}, so little time!`,
    ]) + (closer.includes("Next") ? "" : closer)
  );
}
