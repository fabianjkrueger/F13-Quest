/** Small 8-bit style sound effects, synthesized with the Web Audio API (no audio files). */

export type Sfx = "jump" | "attack" | "coin" | "defeat" | "hit" | "heal" | "summon" | "level" | "gameover";

const VOLUME = 0.12;
/** Minimum time between two plays of the same effect (s). */
const MIN_GAP = 0.06;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
const lastPlayed = new Map<Sfx, number>();

/** Creates or resumes the audio context; browsers allow this only after a user gesture. */
export function unlockAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

export function setMuted(value: boolean) {
  muted = value;
}

export const isMuted = () => muted;

function tone(type: OscillatorType, from: number, to: number, start: number, dur: number, vol = 1) {
  const c = ctx!;
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(start: number, dur: number, vol = 1, cutoff = 3000) {
  const c = ctx!;
  const t = c.currentTime + start;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(master!);
  src.start(t);
}

const notes = (freqs: number[], step: number, type: OscillatorType = "square", vol = 0.8) =>
  freqs.forEach((f, i) => tone(type, f, f, i * step, step * 0.95, vol));

export function play(name: Sfx) {
  if (muted || !ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  if (now - (lastPlayed.get(name) ?? -1) < MIN_GAP) return;
  lastPlayed.set(name, now);
  switch (name) {
    case "jump":
      tone("square", 260, 620, 0, 0.14, 0.6);
      break;
    case "attack":
      noise(0, 0.12, 0.7, 2400);
      tone("sawtooth", 500, 180, 0, 0.1, 0.25);
      break;
    case "coin":
      notes([988, 1319], 0.07, "square", 0.5);
      break;
    case "defeat":
      noise(0, 0.18, 0.8, 1200);
      tone("square", 420, 90, 0, 0.2, 0.5);
      break;
    case "hit":
      tone("sawtooth", 220, 55, 0, 0.3, 0.8);
      noise(0, 0.15, 0.5, 800);
      break;
    case "heal":
      notes([523, 659, 784, 1047], 0.07, "triangle", 0.9);
      break;
    case "summon":
      tone("triangle", 120, 900, 0, 0.35, 0.8);
      tone("square", 240, 1800, 0.05, 0.3, 0.25);
      break;
    case "level":
      notes([523, 659, 784, 659, 784, 1047], 0.08, "square", 0.5);
      break;
    case "gameover":
      notes([392, 330, 262, 196], 0.16, "triangle", 1);
      break;
  }
}
