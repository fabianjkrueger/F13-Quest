/**
 * Accounts for the leaderboard: a player logs in with a name and a phone number, confirmed by a
 * Vonage SMS code. Phone numbers are never stored, only an HMAC of them (so the same phone finds
 * the same account). Sessions are random tokens; only their SHA-256 is stored.
 * Data lives in data/ (git-ignored) as small JSON files.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAME_ROOT } from "./env.js";

const DIR = path.join(GAME_ROOT, "data");
const SESSION_DAYS = 7;
const PENDING_MINUTES = 10;

export interface ScoreEntry {
  name: string;
  score: number;
  time: number;
  level: number;
  player: "Manual" | "Rules" | "Gemini";
  at: number;
}

interface Store {
  users: Record<string, { name: string }>; // key: HMAC of phone
  sessions: Record<string, { user: string; expires: number }>; // key: SHA-256 of token
  scores: ScoreEntry[];
}

let store: Store | null = null;
let secret: Buffer | null = null;
const pending = new Map<string, { user: string; name: string; expires: number }>(); // key: Vonage request_id

async function load(): Promise<Store> {
  if (store) return store;
  await mkdir(DIR, { recursive: true });
  try {
    secret = Buffer.from(await readFile(path.join(DIR, "secret"), "utf8"), "hex");
  } catch {
    secret = randomBytes(32);
    await writeFile(path.join(DIR, "secret"), secret.toString("hex"), { mode: 0o600 });
  }
  try {
    store = JSON.parse(await readFile(path.join(DIR, "accounts.json"), "utf8")) as Store;
  } catch {
    store = { users: {}, sessions: {}, scores: [] };
  }
  return store;
}

async function save() {
  await writeFile(path.join(DIR, "accounts.json"), JSON.stringify(store), { mode: 0o600 });
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function cleanName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim().replace(/\s+/g, " ");
  return /^[\p{L}\p{N} _'-]{2,20}$/u.test(name) ? name : null;
}

/** E.164: "+" then 7 to 15 digits; spaces, dashes and brackets are removed first. */
export function cleanPhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const phone = input.replace(/[\s()-]/g, "");
  return /^\+[1-9]\d{6,14}$/.test(phone) ? phone : null;
}

/** Remembers a started verification until the code is checked. */
export async function rememberPending(requestId: string, phone: string, name: string) {
  await load();
  const user = createHmac("sha256", secret!).update(phone).digest("hex");
  pending.set(requestId, { user, name, expires: Date.now() + PENDING_MINUTES * 60_000 });
}

export function hasPending(requestId: string): boolean {
  const p = pending.get(requestId);
  return Boolean(p && p.expires > Date.now());
}

/** After a correct code: creates (or renames) the account and returns a new session token. */
export async function completeLogin(requestId: string): Promise<{ token: string; name: string; maxAge: number }> {
  const s = await load();
  const p = pending.get(requestId);
  pending.delete(requestId);
  if (!p || p.expires < Date.now()) throw new Error("login expired");
  s.users[p.user] = { name: p.name };
  const token = randomBytes(32).toString("hex");
  const maxAge = SESSION_DAYS * 24 * 3600;
  s.sessions[sha256(token)] = { user: p.user, expires: Date.now() + maxAge * 1000 };
  for (const [k, v] of Object.entries(s.sessions)) if (v.expires < Date.now()) delete s.sessions[k];
  await save();
  return { token, name: p.name, maxAge };
}

/** The player's name for a session token, or null. */
export async function sessionUser(token: string | undefined): Promise<{ user: string; name: string } | null> {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const s = await load();
  const session = s.sessions[sha256(token)];
  if (!session || session.expires < Date.now()) return null;
  const name = s.users[session.user]?.name;
  return name ? { user: session.user, name } : null;
}

export async function logout(token: string | undefined) {
  if (!token) return;
  const s = await load();
  delete s.sessions[sha256(token)];
  await save();
}

/** Saves a run and returns its rank and the top 10. */
export async function addScore(entry: ScoreEntry): Promise<{ rank: number; top: ScoreEntry[] }> {
  const s = await load();
  s.scores.push(entry);
  s.scores.sort((a, b) => b.score - a.score);
  s.scores = s.scores.slice(0, 500);
  await save();
  return { rank: s.scores.indexOf(entry) + 1, top: s.scores.slice(0, 10) };
}

export async function topScores(): Promise<ScoreEntry[]> {
  return (await load()).scores.slice(0, 10);
}
