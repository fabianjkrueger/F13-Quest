/** The game: fixed-timestep loop, player physics, spawner, collisions and DOM rendering. */
import { clearance, ruleAgent, type Action, type Agent, type AgentState, type Category } from "./agent";
import { platformSprite, SWORD_GRIP, type Art } from "./art";
import { buildLayers, skyGradient, type Layer } from "./backdrop";
import {
  AGENT,
  DIFFICULTY,
  LIVE,
  HITBOX_SHRINK,
  PHYSICS,
  PIXEL,
  PLAYER,
  HIGH_SCORES,
  RESTART_DELAY,
  SCORE,
  SPAWN,
  WORLD,
  type Theme,
} from "./config";
import { play } from "./sound";
import type { LoadedSprite } from "./sprites";

/** Anything drawn as an image: a built-in pixel sprite or a generated one. */
interface SpriteImage {
  url: string;
  w: number;
  h: number;
  generated?: boolean;
}

/** Manual keyboard control, the rule-based agent, or the remote decision model (Gemini Decision 1). */
export type Mode = "manual" | "rules" | "gemini";

/** Answer of the remote decision model. */
export interface RemoteDecision {
  action: Action;
  probabilities: Record<Action, number>;
}

interface PoolItem {
  name: string;
  category: Exclude<Category, "scenery">;
  sprite: SpriteImage;
  builtin: SpriteImage;
  score: number;
}

type Kind = Category | "platform";

interface Entity {
  category: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Extra speed towards the player (enemies walk). */
  walk: number;
  /** Fraction of the scroll speed (scenery moves slower). */
  speed: number;
  score: number;
  el: HTMLElement;
  done: boolean;
  /** Restores a heart when collected. */
  heal?: boolean;
  /** What it is ("slime", or the word a generated monster was made from). */
  name?: string;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Seconds as m:ss. */
export const formatTime = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;

/** What happened during one level. */
export interface LevelStats {
  slain: number;
  treasure: number;
  hits: number;
}

interface ScoreEntry {
  score: number;
  time: number;
  level: number;
  player: string;
  at: number;
}
const SCORES_KEY = "f13quest.scores";

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;

function el(tag: string, className: string, parent?: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  parent?.appendChild(e);
  return e;
}

function img(src: string, w: number, h: number, className: string, parent?: HTMLElement): HTMLImageElement {
  const i = el("img", className, parent) as HTMLImageElement;
  i.src = src;
  i.width = w;
  i.height = h;
  i.draggable = false;
  i.alt = "";
  return i;
}

export class Game {
  mode: Mode = "rules";
  agent: Agent = ruleAgent;
  /** While set, half of the spawner's enemies are cached generated monsters picked by this function. */
  private cachedEnemies: (() => { sprite: LoadedSprite; randomSize: boolean }) | null = null;
  /** Asks the remote decision model; set by the page when the server offers it. */
  remoteDecide: ((state: AgentState) => Promise<RemoteDecision>) | null = null;
  private remote = { inFlight: false, latency: AGENT.remoteLatency as number, lastMs: 0, prob: 0, calls: 0, fallbacks: 0, note: "" };

  private layers: { layer: Layer; el: HTMLElement }[] = [];
  private entitiesEl: HTMLElement;
  private sceneryEl: HTMLElement;
  private cameraEl: HTMLElement;
  private pendingEl: HTMLElement;
  private paused = false;
  private layerRoot: HTMLElement;
  private weaponScale = 1;
  /** Visible world width (logical px); objects enter at its right edge. */
  private viewWidth: number = WORLD.width;
  private playerEl: HTMLElement;
  private rigEl: HTMLElement;
  private weaponEl: HTMLElement;
  private hatEl: HTMLElement;
  private loadingEl: HTMLElement;
  private statEl: HTMLElement;
  private heartsEl: HTMLElement;
  private scoreEl: HTMLElement;
  private agentEl: HTMLElement;
  private bannerEl: HTMLElement;
  private overlayEl: HTMLElement;
  private pool: PoolItem[];

  private entities: Entity[] = [];
  private distance = 0;
  private bonus = 0;
  private stats = { defeated: 0, coins: 0, hearts: 0 };
  /** Counts for the current level only (reported when the next level starts). */
  private levelStats: LevelStats = { slain: 0, treasure: 0, hits: 0 };
  /** Called when a run starts (level 1, previous = null) and whenever a new level starts. */
  onLevelStart: ((level: number, previous: LevelStats | null) => void) | null = null;
  /** Called with the finished run's result when the score screen opens. */
  onRunEnd: ((entry: { score: number; time: number; level: number; player: "Manual" | "Rules" | "Gemini" }) => void) | null = null;
  /** Called when the knight gains a heart, with the hearts he now has. */
  onHeartGained: ((hearts: number) => void) | null = null;
  /** Called when the knight loses a heart, with the hearts left (0 = the run is over). */
  onHeartLost: ((heartsLeft: number) => void) | null = null;
  /** Called after every 10 monsters slain, with the names of those ten. */
  onSlainMilestone: ((names: string[]) => void) | null = null;
  /** Names of the monsters slain since the last milestone; emptied after every 10 (one bucket per ten). */
  private wave: string[] = [];
  private best = 0;
  private hearts: number = PLAYER.hearts;
  private py = 0;
  private vy = 0;
  private onGround = true;
  private standingOn: Entity | null = null;
  private elapsed = 0;
  private level = 1;
  private attackT = -1;
  private cooldown = 0;
  private invulnerable = 0;
  private spawnTimer = 1;
  private decisionTimer = 0;
  private lastAction: Action = "run";
  private deadTimer = 0;
  private acc = 0;
  private last = 0;
  private shown = { hearts: -1, score: "", action: "" };

  constructor(
    private world: HTMLElement,
    private art: Art,
    theme: Theme,
  ) {
    world.classList.add("world");
    world.style.width = `${this.viewWidth}px`;
    world.style.height = `${WORLD.height}px`;

    this.cameraEl = el("div", "camera", world);
    this.layerRoot = el("div", "layers", this.cameraEl);
    this.setTheme(theme);

    this.sceneryEl = el("div", "entities scenery", this.cameraEl);
    this.entitiesEl = el("div", "entities", this.cameraEl);

    this.playerEl = el("div", "player", this.cameraEl);
    this.playerEl.style.left = `${PLAYER.x}px`;
    this.rigEl = el("div", "rig running", this.playerEl);
    img(art.knight.url, art.knight.w, art.knight.h, "body", this.rigEl);
    this.hatEl = el("div", "hat-slot", this.rigEl);
    this.weaponEl = el("div", "weapon-slot", this.rigEl);
    this.setHat(null);
    this.setWeapon(null);
    this.loadingEl = el("div", "loading-slot", this.playerEl);
    img(art.question.url, art.question.w, art.question.h, "", this.loadingEl);
    this.loadingEl.hidden = true;

    const hud = el("div", "hud", world);
    this.heartsEl = el("div", "hearts", hud);
    this.agentEl = el("div", "agent-readout", hud);
    this.pendingEl = el("div", "pending", world);
    this.statEl = el("div", "stat", world);
    this.statEl.hidden = true;
    this.scoreEl = el("div", "score", hud);

    this.bannerEl = el("div", "banner", world);
    this.bannerEl.hidden = true;

    this.overlayEl = el("div", "overlay", world);
    this.overlayEl.hidden = true;

    const item = (name: string, category: PoolItem["category"], sprite: SpriteImage, score: number): PoolItem => ({
      name,
      category,
      sprite,
      builtin: sprite,
      score,
    });
    this.pool = [
      item("slime", "enemy", art.slime, SCORE.enemy),
      item("goblin", "enemy", art.goblin, SCORE.enemy),
      item("skeleton", "enemy", art.skeleton, SCORE.enemy),
      item("spikes", "hazard", art.spikes, 0),
      item("campfire", "hazard", art.campfire, 0),
      item("boulder", "hazard", art.boulder, 0),
      item("coin", "pickup", art.coin, SCORE.coin),
      item("gem", "pickup", art.gem, SCORE.gem),
      item("heart", "pickup", art.heartPickup, 0),
    ];
  }

  start() {
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
      this.last = now;
      this.acc = this.paused ? 0 : this.acc + dt;
      while (this.acc >= PHYSICS.step) {
        this.update(PHYSICS.step);
        this.acc -= PHYSICS.step;
      }
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.lastAction = "run";
    this.decisionTimer = 0;
    this.remote.note = "";
  }

  /** Keyboard input; ignored in AI mode. */
  input(action: Exclude<Action, "run">) {
    if (this.mode === "manual") this.perform(action);
  }

  /** Puts a generated hat on the player, or the built-in helmet with null. */
  setHat(sprite: LoadedSprite | null) {
    const s = sprite ?? this.art.helmet;
    this.hatEl.replaceChildren();
    img(s.url, s.w, s.h, sprite ? "hat f13" : "hat", this.hatEl);
    this.hatEl.style.left = `${PLAYER.hatAnchor.x - s.w / 2}px`;
    this.hatEl.style.top = `${PLAYER.hatAnchor.y - s.h + (sprite ? 6 : 0)}px`;
  }

  /** Puts a generated weapon in the hand, or the built-in sword with null. */
  setWeapon(sprite: LoadedSprite | null) {
    if (sprite?.grip) return this.placeWeapon(sprite.url, sprite.w, sprite.h, sprite.grip, true);
    const s = this.art.sword;
    this.placeWeapon(s.url, s.w, s.h, { x: SWORD_GRIP.x * PIXEL, y: SWORD_GRIP.y * PIXEL }, false);
  }

  /** Rebuilds the sky, background layers and ground in a theme's palette. */
  setTheme(theme: Theme) {
    this.layerRoot.replaceChildren();
    this.layers = [];
    for (const layer of buildLayers(theme)) {
      const e = el("div", "layer", this.layerRoot);
      e.style.top = `${layer.top}px`;
      e.style.height = `${WORLD.height - layer.top}px`;
      e.style.backgroundImage = `url(${layer.url})`;
      e.style.backgroundSize = `${layer.cols * PIXEL}px ${layer.rows * PIXEL}px`;
      this.layers.push({ layer, el: e });
    }
    this.world.style.background = skyGradient(theme);
  }

  /** Current run at a glance (for spoken comments). */
  snapshot() {
    return { level: this.level, score: this.score(), hearts: this.hearts, slain: this.stats.defeated, treasure: this.stats.coins };
  }

  /** Mixes cached generated monsters into the spawner's enemies (half of them), or stops with null. */
  setCachedEnemies(pick: (() => { sprite: LoadedSprite; randomSize: boolean }) | null) {
    this.cachedEnemies = pick;
  }

  /** Sets the visible world width (logical px), e.g. to fill a wide window. */
  setViewWidth(width: number) {
    this.viewWidth = Math.round(Math.min(WORLD.maxWidth, Math.max(WORLD.width, width)));
    this.world.style.width = `${this.viewWidth}px`;
  }

  /** Scales the weapon around its grip (1 = normal); the attack reach scales with it. */
  setWeaponScale(scale: number) {
    this.weaponScale = Math.min(PLAYER.weaponScale.max, Math.max(PLAYER.weaponScale.min, scale));
  }

  /** Replaces a pickup's sprite (e.g. "coin") for future spawns, or restores the built-in one with null. */
  setPickup(name: "coin" | "gem" | "heart", sprite: LoadedSprite | null) {
    const item = this.pool.find((p) => p.name === name)!;
    item.sprite = sprite ? { url: sprite.url, w: sprite.w, h: sprite.h, generated: true } : item.builtin;
  }

  /** Shows a bouncing placeholder above the player while a sprite is generated. */
  setLoading(loading: boolean) {
    this.loadingEl.hidden = !loading;
  }

  /** Shows a short factual line about the last generated sprite. */
  showStat(text: string) {
    this.statEl.textContent = text;
    this.statEl.hidden = false;
  }

  /** Places a weapon sprite so that its grip point sits on the hand pivot. */
  private placeWeapon(url: string, w: number, h: number, grip: { x: number; y: number }, generated: boolean) {
    this.weaponEl.replaceChildren();
    img(url, w, h, generated ? "weapon f13" : "weapon", this.weaponEl);
    this.weaponEl.style.left = `${PLAYER.handAnchor.x - grip.x}px`;
    this.weaponEl.style.top = `${PLAYER.handAnchor.y - grip.y}px`;
    this.weaponEl.style.width = `${w}px`;
    this.weaponEl.style.height = `${h}px`;
    this.weaponEl.style.transformOrigin = `${grip.x}px ${grip.y}px`;
  }

  // ---- simulation ----

  private perform(action: Action) {
    if (this.deadTimer > 0) return;
    if (action === "jump" && this.onGround) {
      this.vy = PHYSICS.jumpSpeed;
      this.onGround = false;
      play("jump");
    } else if (action === "attack" && this.attackT < 0 && this.cooldown <= 0) {
      this.attackT = 0;
      play("attack");
    }
  }

  private playerBox(): Box {
    const hb = PLAYER.hitbox;
    return { x: PLAYER.x + hb.x, y: WORLD.groundY - this.art.knight.h - this.py + hb.y, w: hb.w, h: hb.h };
  }

  private hitbox(e: Entity): Box {
    const w = e.w * HITBOX_SHRINK;
    const h = e.h * HITBOX_SHRINK;
    return { x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h };
  }

  /**
   * The state the decision model sees: the nearest object ahead (a close threat wins over a pickup).
   * With `lookahead` (s), distances are predicted that far into the future.
   */
  agentState(lookahead = 0): AgentState {
    const p = this.playerBox();
    let nearest: AgentState["nearest"] = null;
    let threat: AgentState["nearest"] = null;
    for (const e of this.entities) {
      if (e.done || e.category === "scenery" || e.category === "platform") continue;
      const b = this.hitbox(e);
      if (b.x + b.w < p.x) continue;
      const distance = Math.round(b.x - (p.x + p.w) - (PHYSICS.scrollSpeed * e.speed + e.walk) * lookahead);
      const candidate = {
        category: e.category,
        distance,
        width: Math.round(b.w),
        height: Math.round(b.h),
        elevation: Math.round(WORLD.groundY - (b.y + b.h) - this.py),
      };
      if (!nearest || distance < nearest.distance) nearest = candidate;
      if (e.category !== "pickup" && (!threat || distance < threat.distance)) threat = candidate;
    }
    if (threat && threat.distance <= AGENT.threatFocus) nearest = threat;
    return { onGround: this.onGround, nearest, reach: PLAYER.reach * this.weaponScale };
  }

  private update(dt: number) {
    if (this.deadTimer > 0) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.reset();
      return;
    }

    this.distance += PHYSICS.scrollSpeed * dt;
    this.elapsed += dt;
    const level = 1 + Math.floor(this.elapsed / DIFFICULTY.interval);
    if (level !== this.level) {
      this.level = level;
      this.showBanner(`Level ${level}`);
      play("level");
      const previous = this.levelStats;
      this.levelStats = { slain: 0, treasure: 0, hits: 0 };
      this.onLevelStart?.(level, previous);
    }

    // spawner
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnFromPool();
      const factor = Math.max(DIFFICULTY.minGapFactor, 1 - DIFFICULTY.gapFactorPerLevel * (this.level - 1));
      this.spawnTimer = rand(SPAWN.minGap, SPAWN.maxGap) * factor;
    }

    // decision model
    if (this.mode === "rules") {
      this.decisionTimer -= dt;
      if (this.decisionTimer <= 0) {
        this.decisionTimer = AGENT.decisionInterval;
        this.lastAction = this.agent.decide(this.agentState());
        this.perform(this.lastAction);
      }
    } else if (this.mode === "gemini") {
      this.askRemote(dt);
    }

    // player: ground, one-way platforms (land from above only)
    if (this.standingOn && !this.overPlatform(this.standingOn)) {
      this.standingOn = null;
      this.onGround = false;
    }
    if (!this.onGround) {
      const prev = this.py;
      this.vy -= PHYSICS.gravity * dt;
      this.py += this.vy * dt;
      if (this.vy <= 0) {
        for (const e of this.entities) {
          if (e.category !== "platform") continue;
          const top = WORLD.groundY - e.y;
          if (prev >= top && this.py <= top && this.overPlatform(e)) {
            this.py = top;
            this.vy = 0;
            this.onGround = true;
            this.standingOn = e;
            break;
          }
        }
      }
      if (this.py <= 0) {
        this.py = 0;
        this.vy = 0;
        this.onGround = true;
      }
    }
    if (this.attackT >= 0) {
      this.attackT += dt;
      if (this.attackT >= PLAYER.attackTime) {
        this.attackT = -1;
        this.cooldown = PLAYER.attackCooldown;
      }
    }
    this.cooldown -= dt;
    this.invulnerable -= dt;

    // entities
    const p = this.playerBox();
    const reach: Box = { x: p.x, y: p.y - PLAYER.reachAbove, w: p.w + PLAYER.reach * this.weaponScale, h: p.h + PLAYER.reachAbove + PLAYER.reachBelow };
    for (const e of this.entities) {
      if (e.done) continue;
      e.x -= (PHYSICS.scrollSpeed * e.speed + e.walk) * dt;
      if (e.category === "platform") continue;
      const b = this.hitbox(e);
      if (e.category === "enemy" && this.attackT >= 0 && overlaps(reach, b)) {
        this.finish(e, "defeated", `+${e.score}`);
        continue;
      }
      if (!overlaps(p, b)) continue;
      if (e.category === "pickup") {
        if (e.heal && this.hearts < PLAYER.hearts) {
          this.hearts += 1;
          this.onHeartGained?.(this.hearts);
        }
        this.finish(e, "collected", e.heal ? "+1 LIFE" : `+${e.score}`);
      } else if ((e.category === "enemy" || e.category === "hazard") && this.invulnerable <= 0) {
        if (import.meta.env.DEV) {
          console.debug(`hit: ${e.category} ${Math.round(e.w)}x${Math.round(e.h)}${e.el.classList.contains("live") ? " live" : ""}, py=${Math.round(this.py)}, attack=${this.attackT >= 0}, action=${this.lastAction}`);
        }
        this.damage();
      }
    }
    this.entities = this.entities.filter((e) => {
      const gone = e.x + e.w < -60;
      if (gone && !e.done) e.el.remove();
      return !gone || e.done;
    });
  }

  /** Spawns a heart pickup (restores one heart) at the right edge. */
  spawnHeart() {
    this.spawn(this.pool.find((p) => p.name === "heart")!, pick([0, 60, 120]));
  }

  /**
   * Remote decisions never block the loop: one request at a time; the answer is applied when it
   * arrives. The state sent is predicted ahead by the measured round trip. When a request fails or
   * times out, the rule-based agent decides that moment instead.
   */
  private askRemote(dt: number) {
    this.decisionTimer -= dt;
    if (!this.remoteDecide || this.remote.inFlight || this.decisionTimer > 0) return;
    this.decisionTimer = AGENT.remoteInterval;
    const state = this.agentState(this.remote.latency);
    if (!state.nearest || state.nearest.distance > AGENT.remoteIdleDistance) {
      this.lastAction = "run";
      this.remote.note = "idle";
      return;
    }
    this.remote.inFlight = true;
    const t0 = performance.now();
    this.remoteDecide(state)
      .then((d) => {
        const s = (performance.now() - t0) / 1000;
        this.remote.latency = Math.min(0.8, Math.max(0.1, this.remote.latency * 0.8 + s * 0.2));
        this.remote.lastMs = Math.round(s * 1000);
        this.remote.calls++;
        if (this.mode !== "gemini") return;
        this.lastAction = d.action;
        this.remote.prob = d.probabilities[d.action] ?? 0;
        this.remote.note = "";
        this.perform(d.action);
      })
      .catch((err: unknown) => {
        this.remote.fallbacks++;
        if (this.mode !== "gemini") return;
        this.lastAction = ruleAgent.decide(this.agentState());
        this.remote.note = err instanceof Error && err.message === "rate limited" ? "rate limited" : "fallback";
        this.perform(this.lastAction);
      })
      .finally(() => {
        this.remote.inFlight = false;
      });
  }

  private overPlatform(e: Entity) {
    const p = this.playerBox();
    return p.x + p.w > e.x + 4 && p.x < e.x + e.w - 4;
  }

  private spawnFromPool() {
    const w = SPAWN.weights;
    const lv = this.level - 1;
    const pickupFactor = Math.max(DIFFICULTY.minPickupFactor, 1 - DIFFICULTY.pickupFactorPerLevel * lv);
    const weights = [
      ["enemy", w.enemy],
      ["hazard", w.hazard],
      ["pickup", w.pickup * pickupFactor],
      ["platform", w.platform * pickupFactor],
      ["heart", this.hearts < PLAYER.hearts ? w.heart : 0],
    ] as const;
    let r = Math.random() * weights.reduce((sum, [, x]) => sum + x, 0);
    const kind = weights.find(([, x]) => (r -= x) < 0)?.[0] ?? "enemy";

    if (kind === "platform") return this.spawnPlatform();
    if (kind === "heart") return this.spawnHeart();
    if (kind === "enemy" && this.cachedEnemies && Math.random() < 0.5) {
      const { sprite, randomSize } = this.cachedEnemies();
      this.spawnLive(sprite, "enemy", randomSize);
      return;
    }
    const item = pick(this.pool.filter((p) => p.category === kind && p.name !== "heart"));
    if (item.name === "coin") {
      const lift = Math.random() < 0.5 ? 0 : 130;
      for (let i = 0; i < 3; i++) this.spawn(item, lift, i * 70);
    } else {
      this.spawn(item, item.category === "pickup" ? pick([0, 60, 140]) : 0);
    }
  }

  /** A floating ledge with coins on top, sometimes with a hazard underneath. */
  private spawnPlatform() {
    const tiles = SPAWN.platformTiles.min + Math.floor(Math.random() * (SPAWN.platformTiles.max - SPAWN.platformTiles.min + 1));
    const sprite = platformSprite(tiles);
    const top = Math.round(rand(SPAWN.platformHeight.min, SPAWN.platformHeight.max));
    const x = this.viewWidth + 20;
    const wrap = el("div", "ent cat-platform", this.entitiesEl);
    img(sprite.url, sprite.w, sprite.h, "sprite", wrap);
    this.entities.push({
      category: "platform",
      x,
      y: WORLD.groundY - top,
      w: sprite.w,
      h: sprite.h,
      walk: 0,
      speed: 1,
      score: 0,
      el: wrap,
      done: false,
    });
    const coin = this.pool.find((p) => p.name === "coin")!;
    for (let i = 0; i < tiles - 2; i++) this.spawn(coin, top + 10, 40 + i * 50);
    if (Math.random() < SPAWN.hazardUnderPlatform) {
      const hazard = pick(this.pool.filter((p) => p.category === "hazard"));
      this.spawn(hazard, 0, (sprite.w - hazard.sprite.w) / 2);
    }
  }

  private spawn(item: PoolItem, lift = 0, offsetX = 0) {
    const { sprite } = item;
    const wrap = el("div", `ent cat-${item.category}`, this.entitiesEl);
    img(sprite.url, sprite.w, sprite.h, `sprite anim-${item.category} ${item.name}${sprite.generated ? " f13" : ""}`, wrap);
    this.entities.push({
      category: item.category,
      x: this.viewWidth + 20 + offsetX,
      y: WORLD.groundY - sprite.h - lift,
      w: sprite.w,
      h: sprite.h,
      walk: item.category === "enemy" ? this.walkSpeed() : 0,
      speed: 1,
      score: item.score,
      name: item.name,
      heal: item.name === "heart",
      el: wrap,
      done: false,
    });
  }

  private walkSpeed() {
    return SPAWN.enemyWalkSpeed + DIFFICULTY.walkSpeedPerLevel * (this.level - 1);
  }

  /** Shows a placeholder at the right edge while a live object is generated; call the result to remove it. */
  addPending(word: string): () => void {
    const p = el("div", "pending-item", this.pendingEl);
    img(this.art.question.url, this.art.question.w, this.art.question.h, "", p);
    const label = el("span", "", p);
    label.textContent = word;
    return () => p.remove();
  }

  /**
   * Spawns a generated object at the right edge. Its size follows the category
   * rules, optionally multiplied by a random factor. Returns the factor used.
   */
  spawnLive(sprite: LoadedSprite, category: Category, randomSize: boolean): number {
    const rule = LIVE[category];
    const factor = randomSize ? rand(LIVE.sizeFactor.min, LIVE.sizeFactor.max) : 1;
    const aspect = sprite.w / sprite.h;
    let h = rule.base * factor;
    h = Math.min(h, rule.maxH, rule.maxW / aspect);
    h = Math.max(h, Math.min(rule.minH, rule.maxW / aspect));
    let w = h * aspect;
    if (category === "hazard") {
      // Keep every hazard jumpable: shrink until the jump clears its hitbox with room to spare.
      const fits = () => clearance(h * (1 + HITBOX_SHRINK) / 2) - w * HITBOX_SHRINK - PLAYER.hitbox.w >= AGENT.hazardSlack;
      for (let i = 0; i < 60 && !fits(); i++) {
        h *= 0.95;
        w *= 0.95;
      }
    }

    const lift = category === "pickup" ? pick([0, 60, 120]) : 0;
    const wrap = el("div", `ent cat-${category} live`, category === "scenery" ? this.sceneryEl : this.entitiesEl);
    img(sprite.url, Math.round(w), Math.round(h), `sprite anim-${category} f13`, wrap);
    const e: Entity = {
      name: sprite.word,
      category,
      x: this.viewWidth + 20,
      // Scenery sits slightly into the ground so it does not look like it floats.
      y: WORLD.groundY - h - lift + (category === "scenery" ? h * 0.04 : 0),
      w,
      h,
      walk: category === "enemy" ? this.walkSpeed() : 0,
      speed: category === "scenery" ? LIVE.scenerySpeed : 1,
      score: category === "enemy" ? Math.round(SCORE.enemy * Math.max(1, h / rule.base)) : category === "pickup" ? LIVE.pickupScore : 0,
      el: wrap,
      done: false,
    };
    this.entities.push(e);
    play("summon");
    this.spawnTimer = Math.max(this.spawnTimer, LIVE.spawnerPause);
    return h / rule.base;
  }

  /** Pauses the game and magnifies the scene around the last live object (or the player), then resumes. */
  zoom() {
    if (this.paused || this.deadTimer > 0) return;
    // Target: the most recently summoned enemy that is on screen, otherwise the player.
    const W = this.viewWidth;
    const H = WORLD.height;
    const visible = (e: Entity) => !e.done && e.el.classList.contains("live") && e.x + e.w * 0.25 > 0 && e.x + e.w * 0.75 < W;
    const live = [...this.entities].reverse().find(visible);
    const box = live
      ? { x: live.x, y: live.y, w: live.w, h: live.h }
      : { x: PLAYER.x, y: WORLD.groundY - this.art.knight.h - this.py - 30, w: 80, h: 110 };
    const { fill, minScale, maxScale } = LIVE.zoom;
    const s = Math.min(maxScale, Math.max(minScale, (H * fill) / box.h));
    // Centre the target, then keep the view inside the world (no empty edges).
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const tx = clamp(W / 2 - (box.x + box.w / 2) * s, W - W * s, 0);
    const ty = clamp(H * 0.5 - (box.y + box.h / 2) * s, H - H * s, 0);
    this.paused = true;
    this.cameraEl.style.transformOrigin = "0 0";
    this.cameraEl.classList.add("zoomed");
    this.cameraEl.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    setTimeout(() => {
      this.cameraEl.style.transform = "";
      setTimeout(() => {
        this.cameraEl.classList.remove("zoomed");
        this.paused = false;
      }, 450);
    }, LIVE.zoom.hold * 1000);
  }

  private showBanner(text: string) {
    this.bannerEl.textContent = text;
    this.bannerEl.hidden = false;
    this.bannerEl.classList.remove("show");
    void this.bannerEl.offsetWidth; // restart the animation
    this.bannerEl.classList.add("show");
  }

  private finish(e: Entity, how: "defeated" | "collected", label: string) {
    e.done = true;
    this.bonus += e.score;
    play(how === "defeated" ? "defeat" : e.heal ? "heal" : "coin");
    if (how === "defeated") {
      this.stats.defeated++;
      this.wave.push(e.name ?? "monster");
      if (this.stats.defeated % 10 === 0) {
        this.onSlainMilestone?.(this.wave);
        this.wave = [];
      }
    }
    else if (e.heal) this.stats.hearts++;
    else this.stats.coins++;
    if (how === "defeated") this.levelStats.slain++;
    else if (!e.heal) this.levelStats.treasure++;
    e.el.classList.add(how);
    const pop = el("div", e.heal ? "pop heal" : "pop", this.entitiesEl);
    pop.textContent = label;
    pop.style.transform = `translate(${e.x + e.w / 2}px, ${e.y}px)`;
    setTimeout(() => {
      e.el.remove();
      pop.remove();
      this.entities = this.entities.filter((x) => x !== e);
    }, 600);
  }

  private damage() {
    this.hearts -= 1;
    this.levelStats.hits++;
    this.onHeartLost?.(this.hearts);
    this.invulnerable = PLAYER.invulnerable;
    this.world.classList.remove("shake");
    void this.world.offsetWidth; // restart the animation
    this.world.classList.add("shake");
    play(this.hearts <= 0 ? "gameover" : "hit");
    if (this.hearts <= 0) {
      this.best = Math.max(this.best, this.score());
      this.deadTimer = RESTART_DELAY;
      this.showScoreScreen();
      this.overlayEl.hidden = false;
    }
  }

  /** Brief score screen after the last heart: this run's stats and the top runs in this browser. */
  private showScoreScreen() {
    const entry: ScoreEntry = {
      score: this.score(),
      time: Math.round(this.elapsed),
      level: this.level,
      player: this.mode === "manual" ? "Manual" : this.mode === "rules" ? "Rules" : "Gemini",
      at: Date.now(),
    };
    let list: ScoreEntry[] = [];
    try {
      list = JSON.parse(localStorage.getItem(SCORES_KEY) ?? "[]") as ScoreEntry[];
      if (!Array.isArray(list)) list = [];
    } catch {
      list = [];
    }
    list = [...list, entry].sort((a, b) => b.score - a.score).slice(0, HIGH_SCORES);
    try {
      localStorage.setItem(SCORES_KEY, JSON.stringify(list));
    } catch {
      // storage unavailable: the list lasts for this screen only
    }
    const rows = list
      .map(
        (s, i) =>
          `<tr${s.at === entry.at ? ' class="me"' : ""}><td>${i + 1}.</td><td>${s.score}</td><td>${s.player}</td><td>${formatTime(
            s.time,
          )}</td><td>LV ${s.level}</td></tr>`,
      )
      .join("");
    const rank = list.findIndex((s) => s.at === entry.at);
    this.overlayEl.innerHTML = `
      <div class="title">Thou art slain</div>
      <div class="run">Score ${entry.score} · ${formatTime(entry.time)} · Level ${entry.level} · ${entry.player}</div>
      <div class="small">${this.stats.defeated} enemies slain · ${this.stats.coins} treasures · ${this.stats.hearts} hearts</div>
      ${rank === 0 && list.length > 1 ? '<div class="best">New best!</div>' : ""}
      <table class="scores">${rows}</table>`;
    this.onRunEnd?.({ score: entry.score, time: entry.time, level: entry.level, player: entry.player as "Manual" | "Rules" | "Gemini" });
  }

  /** Adds a Hall of Fame block to the open score screen (text only, no markup from outside). */
  showHallOfFame(title: string, rows: { name: string; score: number; player: string; me?: boolean }[]) {
    if (this.overlayEl.hidden) return;
    const box = el("div", "hall", this.overlayEl);
    el("div", "hall-title", box).textContent = title;
    const table = el("table", "scores", box);
    rows.forEach((r, i) => {
      const tr = el("tr", r.me ? "me" : "", table);
      for (const text of [`${i + 1}.`, String(r.score), r.name, r.player]) el("td", "", tr).textContent = text;
    });
  }

  private reset() {
    for (const e of this.entities) e.el.remove();
    this.entitiesEl.replaceChildren();
    this.sceneryEl.replaceChildren();
    this.entities = [];
    this.distance = 0;
    this.bonus = 0;
    this.stats = { defeated: 0, coins: 0, hearts: 0 };
    this.levelStats = { slain: 0, treasure: 0, hits: 0 };
    this.wave = [];
    this.hearts = PLAYER.hearts;
    this.py = this.vy = 0;
    this.onGround = true;
    this.standingOn = null;
    this.elapsed = 0;
    this.level = 1;
    this.attackT = -1;
    this.invulnerable = 0;
    this.spawnTimer = 1;
    this.overlayEl.hidden = true;
    this.onLevelStart?.(1, null);
  }

  private score() {
    return Math.floor(this.distance / SCORE.metre) * SCORE.perMetre + this.bonus;
  }

  // ---- rendering ----

  private render() {
    for (const { layer, el: e } of this.layers) {
      const tile = layer.cols * PIXEL;
      e.style.backgroundPositionX = `${-Math.round((this.distance * layer.speed) % tile)}px`;
    }

    this.playerEl.style.transform = `translateY(${WORLD.groundY - this.art.knight.h - this.py}px)`;
    this.rigEl.classList.toggle("running", this.onGround && this.deadTimer <= 0);
    this.playerEl.style.opacity = this.invulnerable > 0 && Math.floor(this.invulnerable * 12) % 2 === 0 ? "0.35" : "1";

    let angle: number = PLAYER.weaponRestAngle;
    if (this.attackT >= 0) {
      const t = this.attackT / PLAYER.attackTime;
      const eased = 1 - (1 - t) ** 3;
      angle = PLAYER.weaponSwing.from + (PLAYER.weaponSwing.to - PLAYER.weaponSwing.from) * eased;
    }
    this.weaponEl.style.transform = `rotate(${angle}deg) scale(${this.weaponScale})`;

    for (const e of this.entities) {
      if (!e.done) e.el.style.transform = `translate(${Math.round(e.x)}px, ${Math.round(e.y)}px)`;
    }

    if (this.shown.hearts !== this.hearts) {
      this.shown.hearts = this.hearts;
      this.heartsEl.replaceChildren();
      for (let i = 0; i < PLAYER.hearts; i++) {
        const s = i < this.hearts ? this.art.heart : this.art.heartEmpty;
        img(s.url, s.w, s.h, "heart", this.heartsEl);
      }
    }
    const score = this.score();
    const time = formatTime(this.elapsed);
    const scoreKey = `${score}/${this.level}/${time}`;
    if (this.shown.score !== scoreKey) {
      this.shown.score = scoreKey;
      this.scoreEl.innerHTML = `SCORE ${String(score).padStart(6, "0")}<br><span>BEST ${String(
        Math.max(this.best, score),
      ).padStart(6, "0")}</span><br><span class="level">LEVEL ${this.level}</span><br><span class="time">TIME ${time}</span>`;
    }
    const r = this.remote;
    const readout =
      this.mode === "manual"
        ? "MANUAL"
        : this.mode === "rules"
          ? `AI · rules · ${this.lastAction}`
          : `GEMINI · ${
              r.note === "idle" ? "run (idle)" : r.note === "fallback" || r.note === "rate limited" ? `${this.lastAction} (rules: ${r.note === "fallback" ? "fallback" : "rate limited"})` : `${this.lastAction} ${Math.round(r.prob * 100)}%`
            } · ${r.lastMs} ms · ${r.calls} calls${r.fallbacks ? ` · ${r.fallbacks} fallbacks` : ""}`;
    if (this.shown.action !== readout) {
      this.shown.action = readout;
      this.agentEl.textContent = readout;
    }
  }
}
