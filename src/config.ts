/** Tunable numbers for the game, in one place. Units: px and seconds. */
/** Logical world size. The visible width grows with wide windows (up to maxWidth); the height is fixed. */
export const WORLD = { width: 1280, maxWidth: 2560, height: 720, groundY: 576 } as const;

/** Size of one art pixel on screen. */
export const PIXEL = 5;

export const PHYSICS = {
  scrollSpeed: 300,
  gravity: 2200,
  jumpSpeed: 900,
  step: 1 / 120,
} as const;

export const PLAYER = {
  x: 256,
  hearts: 3,
  invulnerable: 1.2,
  attackTime: 0.3,
  attackCooldown: 0.1,
  /** Reach of the weapon in front of the player's hitbox, and how far the swing arc extends above and below it. */
  reach: 80,
  reachAbove: 30,
  /** Weapon size slider range (1 = normal). The reach scales with it. */
  weaponScale: { min: 0.5, max: 6, step: 0.1 },
  reachBelow: 60,
  /** Hitbox inside the 80x80 body sprite. */
  hitbox: { x: 18, y: 12, w: 46, h: 66 },
  /** Hat: bottom-centre point on the body sprite. */
  hatAnchor: { x: 40, y: 24 },
  /** Weapon: grip pivot on the body sprite (the hand). */
  handAnchor: { x: 70, y: 48 },
  weaponRestAngle: 25,
  weaponSwing: { from: -40, to: 130 },
} as const;

export const SPAWN = {
  minGap: 1.04,
  maxGap: 2.17,
  /** Relative spawn chances. Hearts (restore one heart) only spawn while the player has lost at least one. */
  weights: { enemy: 0.4, hazard: 0.33, pickup: 0.2, platform: 0.14, heart: 0.07 },
  enemyWalkSpeed: 60,
  /** Floating platforms: width in tiles (8 art px each) and top height above the ground. */
  platformTiles: { min: 5, max: 8 },
  platformHeight: { min: 110, max: 150 },
  /** Chance of a hazard under a platform. */
  hazardUnderPlatform: 0.4,
} as const;

/** Every `interval` seconds the level goes up: shorter gaps, fewer pickups, faster enemies. */
export const DIFFICULTY = {
  interval: 30,
  gapFactorPerLevel: 0.08,
  minGapFactor: 0.6,
  pickupFactorPerLevel: 0.1,
  minPickupFactor: 0.5,
  walkSpeedPerLevel: 10,
} as const;

export const SCORE = { perMetre: 1, metre: 50, coin: 10, gem: 50, enemy: 100 } as const;

export const AGENT = {
  decisionInterval: 0.1,
  /** Safety margin (px) at both ends of the computed jump window. */
  jumpMargin: 6,
  /** Summoned hazards are narrowed until a jump clears them with at least this much room (px). */
  hazardSlack: 30,
  /** Remote decision model (Gemini): minimum time between requests (s), and no request while nothing is this close (px). */
  remoteInterval: 0.35,
  remoteIdleDistance: 600,
  /** Initial guess of the request round trip (s); the measured average replaces it. */
  remoteLatency: 0.35,
  /** A threat closer than this is reported as "nearest" even when a pickup is closer. */
  threatFocus: 160,
  /** Attack when an enemy's gap is below reach + this lead. */
  attackLead: 60,
  /** Jump for pickups whose bottom is higher than this above the player's feet... */
  pickupJumpElevation: 70,
  /** ...when their gap is inside this window. */
  pickupJumpWindow: { min: -20, max: 70 },
} as const;

export const HITBOX_SHRINK = 0.8;
/** Seconds the score screen shows before the next run starts. */
export const RESTART_DELAY = 3.5;
/** Entries kept in the high-score list (per browser). */
export const HIGH_SCORES = 5;

export interface Theme {
  name: string;
  sky: string[];
  cloud: string;
  cloudShade: string;
  mountain: string;
  mountainShade: string;
  snow: string;
  hill: string;
  hillShade: string;
  castle: string;
  castleShade: string;
  castleLight: string;
  roof: string;
  tree: string;
  treeShade: string;
  grass: string;
  grassLight: string;
  grassDark: string;
  dirt: string;
  dirtDark: string;
  stone: string;
  /** Draw stars instead of clouds. */
  stars?: boolean;
}

export const THEMES: Record<string, Theme> = {
  grass: {
    name: "Grass",
    sky: ["#3c7fd0", "#5a9ae0", "#7cb4ec", "#a2cdf2", "#c8e2f4"],
    cloud: "#ffffff",
    cloudShade: "#b9d6ee",
    mountain: "#7d82b8",
    mountainShade: "#5c5f96",
    snow: "#eef2ff",
    hill: "#4f9a4c",
    hillShade: "#3a7a3e",
    castle: "#9a96a4",
    castleShade: "#6e6a78",
    castleLight: "#c4c0cc",
    roof: "#b0303a",
    tree: "#2f7a3a",
    treeShade: "#1f5a2e",
    grass: "#5cc04a",
    grassLight: "#a6e868",
    grassDark: "#2e7a34",
    dirt: "#8a5a32",
    dirtDark: "#5e3a20",
    stone: "#a89c88",
  },
  lava: {
    name: "Lava",
    sky: ["#2a0a12", "#4a1018", "#7a1c1c", "#b23a1a", "#e8641e"],
    cloud: "#6a5a60",
    cloudShade: "#3e3036",
    mountain: "#3a2630",
    mountainShade: "#24161e",
    snow: "#ff8a1e",
    hill: "#4a2a2a",
    hillShade: "#321a1c",
    castle: "#4b4756",
    castleShade: "#2e2b36",
    castleLight: "#6e6a78",
    roof: "#ff8a1e",
    tree: "#3a2a2a",
    treeShade: "#22161a",
    grass: "#5a3a3a",
    grassLight: "#ff8a1e",
    grassDark: "#2e1a1e",
    dirt: "#3a2428",
    dirtDark: "#1e1216",
    stone: "#e8331e",
  },
  candy: {
    name: "Candy",
    sky: ["#f8a8d0", "#fbbcdc", "#fdd0e6", "#fee2ef", "#fff0f6"],
    cloud: "#ffffff",
    cloudShade: "#f8c8e0",
    mountain: "#c89ae8",
    mountainShade: "#a274cc",
    snow: "#fffaf0",
    hill: "#8ce0c0",
    hillShade: "#5cc0a0",
    castle: "#ffd0e0",
    castleShade: "#f0a0c0",
    castleLight: "#fff0f6",
    roof: "#ff5aa0",
    tree: "#ff8ac0",
    treeShade: "#e0609e",
    grass: "#ff9ac8",
    grassLight: "#ffffff",
    grassDark: "#e0609e",
    dirt: "#8a4a2a",
    dirtDark: "#5e2e18",
    stone: "#7ad8ff",
  },
  space: {
    name: "Space",
    sky: ["#05040e", "#0a0820", "#120e30", "#1c1444", "#2a1c5a"],
    cloud: "#ffffff",
    cloudShade: "#8a86c8",
    mountain: "#4a4670",
    mountainShade: "#34304e",
    snow: "#c8c4f0",
    hill: "#3a3a5a",
    hillShade: "#2a2a44",
    castle: "#8a96b0",
    castleShade: "#5a6480",
    castleLight: "#c0cae0",
    roof: "#6ae0ff",
    tree: "#5a3a8a",
    treeShade: "#3a2462",
    grass: "#9a98b0",
    grassLight: "#d8d6ea",
    grassDark: "#5e5c74",
    dirt: "#6e6c84",
    dirtDark: "#46445a",
    stone: "#a8a6c0",
    stars: true,
  },
};

/** Target sizes for generated sprites, per slot (screen px). */
export const SLOTS = {
  hat: { w: 72, maxW: 84, maxH: 72 },
  weapon: { h: 96, maxW: 56, maxH: 96 },
  pickup: { h: 44, maxW: 48, maxH: 48 },
  /** Live-spawned objects are loaded at this height, then resized per category (see LIVE). */
  spawn: { h: 100, maxW: 1000, maxH: 100 },
} as const;

/**
 * Live-spawned objects: base height per category, multiplied by a random factor
 * (0.5x to 3x) when "random size" is on, then clamped to the category's limits.
 */
export const LIVE = {
  sizeFactor: { min: 0.5, max: 3.5 },
  enemy: { base: 90, minH: 40, maxH: 340, maxW: 480 },
  hazard: { base: 70, minH: 30, maxH: 150, maxW: 120 },
  pickup: { base: 56, minH: 40, maxH: 100, maxW: 100 },
  scenery: { base: 160, minH: 60, maxH: 480, maxW: 640 },
  scenerySpeed: 0.5,
  pickupScore: 30,
  /** Pause the built-in spawner for this long after a live object appears. */
  spawnerPause: 0.9,
  /** Zoom: the target fills about `fill` of the view height, magnified between minScale and maxScale. */
  zoom: { fill: 0.6, minScale: 1.5, maxScale: 4, hold: 2.5 },
} as const;
/** A weapon wider than this ratio is turned upright (its right end becomes the grip). */
export const WEAPON_ROTATE_RATIO = 1.3;
/** Grip position on an upright generated weapon, as a fraction of its height. */
export const WEAPON_GRIP_Y = 0.86;
/** Client timeout for one sprite request (generation can take a minute). */
export const SPRITE_TIMEOUT_MS = 130_000;
