/** What the knight says: run and level starts, milestones, and on-demand comments. Pure text. */
import presets from "../config/presets.json";
import type { LevelStats } from "./game";

/**
 * Variety: every choice is remembered by pool and position. A choice used in one of the last
 * COOLDOWN_LINES lines is avoided; if a pool has nothing fresh left, its least recently used
 * option is taken.
 */
const COOLDOWN_LINES = 10;
const history: string[][] = []; // keys used per spoken line, newest last
let current: string[] = [];
const lastUsed = new Map<string, number>();
let tick = 0;

/** Starts a new line: the keys picked from now on belong to it. */
function startLine() {
  current = [];
  history.push(current);
  while (history.length > COOLDOWN_LINES + 1) history.shift();
}

function pick<T>(pool: string, items: readonly T[]): T {
  const blocked = new Set(history.slice(0, -1).flat());
  const keys = items.map((_, i) => `${pool}:${i}`);
  const fresh = keys.map((k, i) => [k, i] as const).filter(([k]) => !blocked.has(k) && !current.includes(k));
  let index: number;
  if (fresh.length) index = fresh[Math.floor(Math.random() * fresh.length)]![1];
  else index = keys.reduce((best, k, i) => ((lastUsed.get(k) ?? -1) < (lastUsed.get(keys[best]!) ?? -1) ? i : best), 0);
  const key = keys[index]!;
  current.push(key);
  lastUsed.set(key, ++tick);
  return items[index]!;
}

/** Run starts. */
const GREETINGS = [
  "Hey, let's go!",
  "Here we go, brave knight!",
  "Onward! Let's go!",
  "To adventure!",
  "Sword sharp, helmet on. Let's go!",
  "Another day, another quest!",
  "Who dares stand in my way?",
  "The road is long. Let's ride!",
  "Monsters, beware!",
  "By my sword, let's do this!",
  "Ready when you are!",
  "Glory awaits!",
];

/** Level-start verdicts on the previous level, by how it went. */
const FLAWLESS = [
  "Flawless, not a scratch!",
  "A clean sweep!",
  "Not a scratch on me!",
  "Untouchable!",
  "Smooth as silk!",
  "They never laid a finger on me!",
];
const UNTOUCHED = ["Not a scratch!", "Quiet, but clean.", "Easy going so far.", "Not even a bruise."];
const HURT = [
  "Ouch, that hurt. Careful now.",
  "Bruised, but still standing.",
  "That one stung.",
  "My armour has seen better days.",
  "I'll need a healer soon.",
  "Note to self: dodge more.",
];
const BUSY = [
  "The monsters are piling up.",
  "Nice work out there.",
  "My blade is warming up.",
  "A busy level, that was!",
  "They just keep coming!",
  "Quite the crowd back there.",
];
const RICH = ["Nice loot!", "My pockets are getting heavy!", "Shiny things everywhere!", "A treasure hunter's dream!"];
const STEADY = ["Still standing.", "So far, so good.", "Nothing I can't handle.", "Steady as a castle wall."];
const LEVEL_CLOSERS = [
  "Let's go!",
  "Keep it up!",
  "Onward!",
  "Faster now!",
  "Bring on the next one!",
  "No rest for the brave!",
  "Higher and higher!",
  "Up we go!",
];

/** The line for a level start; `previous` is null at the start of a run. */
export function levelLine(level: number, previous: LevelStats | null): string {
  startLine();
  if (!previous) return pick("greeting", GREETINGS);
  const { slain, treasure, hits } = previous;
  const [name, pool] =
    hits === 0 && slain > 0
      ? (["flawless", FLAWLESS] as const)
      : hits === 0
        ? (["untouched", UNTOUCHED] as const)
        : hits >= 2
          ? (["hurt", HURT] as const)
          : slain >= 3
            ? (["busy", BUSY] as const)
            : treasure >= 5
              ? (["rich", RICH] as const)
              : (["steady", STEADY] as const);
  const verdict = pick(`verdict-${name}`, pool);
  const opener = pick("level-opener", [`Level ${level}!`, `On to level ${level}!`, `Level ${level}, here I come!`, `Welcome to level ${level}.`]);
  return `${opener} ${verdict} ${pick("level-closer", LEVEL_CLOSERS)}`;
}

/** When the knight gains a heart; `full` when he is back to all hearts. */
export function heartGainedLine(full: boolean): string {
  startLine();
  if (full) {
    return pick("heart-full", [
      "Good as new!",
      "Fully healed! Bring it on!",
      "Back to full strength!",
      "All hearts restored. Who's next?",
      "I feel like a new knight!",
      "Fresh as a spring morning!",
    ]);
  }
  return pick("heart-gain", [
    "Ah, that's better!",
    "A heart! Just what I needed.",
    "Much better, thank you!",
    "Health restored, spirits high!",
    "Mmm, tastes like victory.",
    "That hit the spot!",
    "Another chance. I'll take it!",
    "Patched up and ready!",
  ]);
}

/** When the knight loses a heart; `heartsLeft` 0 means the run is over. */
export function heartLostLine(heartsLeft: number): string {
  startLine();
  if (heartsLeft <= 0) {
    return pick("heart-gameover", [
      "I'll be back!",
      "Tell my horse I loved him.",
      "Not like this!",
      "Just a scratch... and another... and...",
      "Avenge me!",
      "I regret nothing!",
      "That's it, I'm going home.",
      "Next time, monsters. Next time.",
    ]);
  }
  if (heartsLeft === 1) {
    return pick("heart-last", [
      "Last heart! Careful now!",
      "One heart left. No more mistakes!",
      "I'm hanging by a thread!",
      "Somebody find me a heart, quick!",
      "This is getting dangerous!",
      "Okay, now I'm worried.",
    ]);
  }
  return pick("heart-hit", [
    "Ouch!",
    "Ouch! Just a flesh wound.",
    "Hey, that hurt!",
    "Is that all you've got?",
    "My armour took that one.",
    "I meant to do that.",
    "Argh! You'll pay for that!",
    "Tis but a scratch!",
  ]);
}

/** A short comment on the current run, for the "Say something!" button. */
export function quip(s: { level: number; score: number; hearts: number; slain: number; treasure: number }): string {
  const options = [
    "For glory!",
    "Bring it on!",
    "Is that all you've got?",
    "I could do this all day.",
    "Has anyone seen my horse?",
    "This helmet itches.",
    "Fear not, the knight is here!",
    "Who ordered all these monsters?",
    "I didn't train ten years for this.",
    "Onward, ever onward!",
    "Hmm, something smells like dragon.",
    "A knight never runs. Well, except now.",
    "Tell the bards about this!",
    "My sword is hungry.",
    s.hearts === 1 ? "One heart left. Stay sharp!" : s.hearts === 2 ? "Two hearts left. I've had worse." : "Full health. Bring it on!",
    s.slain > 0 ? "Monsters keep falling to my blade." : "No monsters slain yet. Where are they?",
    s.treasure > 0 ? "My pockets are getting heavy!" : "My pockets are empty!",
    `Level ${s.level}, and I'm just warming up.`,
    `Score ${s.score}. Not bad, right?`,
  ];
  startLine();
  return pick("quip", options);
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
  startLine();
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  // Most frequent; on a tie the most recently slain wins.
  let top = "";
  let best = 0;
  for (const n of [...names].reverse()) if ((counts.get(n) ?? 0) > best) [top, best] = [n, counts.get(n)!];
  // Sometimes a short closer follows, sometimes the line stands alone.
  const closer =
    Math.random() < 0.4
      ? ` ${pick("wave-closer", ["Who's next?", "Keep them coming!", "Unstoppable!", "For glory!", "Too easy!", "Is that all?", "Ha!", "What's next?"])}`
      : "";
  if (best < 2) {
    return (
      pick("wave-mixed", [
        "What a brawl!",
        "That was a fine scuffle!",
        "Who wants more?",
        "A colourful crowd, all gone!",
        "A little bit of everything!",
        "What a strange bunch!",
        "Variety is the spice of battle!",
        "That was a zoo out there!",
      ]) + closer
    );
  }
  const them = plural(shortName(top));
  const Them = them[0]!.toUpperCase() + them.slice(1);
  return (
    pick("wave", [
      `Take that, ${them}!`,
      `Who keeps sending all these ${them}?`,
      `Run, ${them}, run!`,
      `The ${them} never learn!`,
      `Back where you came from, ${them}!`,
      `${Them}? Easy prey.`,
      `Bring more ${them}, I'm not tired yet!`,
      `I'll never look at ${them} the same way again.`,
      `So many ${them}, so little time!`,
      `${Them} everywhere! What is this?`,
      `Is it raining ${them} today?`,
      `Sorry, ${them}, nothing personal.`,
      `${Them} for breakfast, ${them} for lunch!`,
      `Who let the ${them} out?`,
      `Note to self: ${them} are not that tough.`,
      `The ${them} have been dealt with.`,
      `I've had enough ${them} for one day!`,
      `${Them}, ${them}, and more ${them}!`,
      `The ${them} will tell stories about me.`,
      `Farewell, ${them}!`,
      `Mother warned me about ${them}.`,
      `Do the ${them} have a union? They should.`,
      `I'm starting a collection of defeated ${them}.`,
      `Somebody call the ${them} hotline!`,
      `${Them} today, legends tomorrow. Mine, not theirs.`,
      `The ${them} filed a complaint. Denied!`,
      `Did the ${them} not get the memo?`,
      `I came for treasure, not ${them}!`,
      `If one more ${them} shows up, I'm charging rent.`,
      `${Them}: zero. Knight: everything.`,
      `Who trained these ${them}? Ask for a refund.`,
      `The ${them} are attacking in formation now?`,
      `This kingdom has a serious ${them} problem.`,
      `I'll need a bigger sword for all these ${them}.`,
      `My squire will never believe the ${them}.`,
      `${Them} incoming! Oh wait, they're gone.`,
      `Note for the map: here be ${them}.`,
      `The ${them} are brave. Not smart, but brave.`,
      `Back in my day, ${them} knew their place.`,
      `${Them} retreating! Victory!`,
      `I should write a book: How to beat ${them}.`,
      `Are the ${them} paying you to do this?`,
      `My horse is afraid of ${them}. I am not.`,
      `The ${them} called. They want their dignity back.`,
      `Plot twist: the ${them} lose again!`,
      `Do ${them} even know what a sword is?`,
      `Ten ${them} walk into a knight. None walk out.`,
      `The ${them} will be talked about at the tavern tonight.`,
      `Fun fact: ${them} bounce.`,
      `I've seen scarier ${them} in my soup.`,
      `The king pays extra for ${them}, right?`,
      `Someone put the ${them} back in their box!`,
      `${Them} season is officially open!`,
      `The ${them} looked tougher in the brochure.`,
      `Stop sending ${them}, I have a quest to finish!`,
      `Even my grandmother beats ${them}.`,
      `Were those ${them}? Too quick to tell.`,
      `Add ${them} to the list of things I'm not afraid of.`,
      `A moment of silence for the ${them}. Okay, done.`,
      `The ${them} have left the building.`,
    ]) + closer
  );
}
