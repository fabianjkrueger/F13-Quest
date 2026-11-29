/** Built-in pixel-art sprites: palette plus rows of characters. */
import { pixelSprite, type Palette, type PixelSprite } from "./pixelart";

export const PALETTE: Palette = {
  k: "#1a1424", // outline
  s: "#f2c094", // skin
  S: "#c47e5a", // skin shadow
  W: "#ffffff",
  a: "#dce2ec", // steel light
  A: "#8a93a8", // steel mid
  r: "#c0303a", // red
  R: "#7a1c28", // red dark
  y: "#ffd23f", // gold
  Y: "#fff2a0", // gold light
  o: "#c88a12", // gold dark
  b: "#8a5a32", // brown
  B: "#4a2c18", // brown dark
  g: "#5cc04a", // green
  G: "#2e7a34", // green dark
  l: "#a6e868", // green light
  p: "#9a62d8", // purple
  P: "#5a3890", // purple dark
  f: "#ff8a1e", // flame orange
  h: "#e8331e", // flame red
  n: "#ece4d2", // bone
  N: "#a89c88", // bone shadow
  x: "#a4a0ae", // stone light
  c: "#76727f", // stone
  C: "#4b4756", // stone dark
};

const KNIGHT = [
  "................",
  "................",
  ".....kkkkkk.....",
  "....kssssssk....",
  "....ksssskssk...",
  "....kSssssssk...",
  ".....kSSSSkk....",
  "....kAaaaaaAk...",
  "...kAarrrrraAk..",
  "...kaArrrrrAkssk",
  "...kAkyyyyykkkk.",
  "....kRrrrrRk....",
  "....kRrkkRrk....",
  "....kAak.kaAk...",
  "....kbbk.kbbk...",
  "...kbbbk.kbbbk..",
];

const HELMET = [
  ".kRRk.......",
  "..kRRk......",
  "...kkkkkk...",
  "..kaaaaaYk..",
  ".kaaaaaaaak.",
  ".kAAAAAAAAk.",
  ".kkkkkkkkkk.",
];

const SWORD = [
  "..kk..",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  "kyyyyk",
  ".kbBk.",
  ".kbBk.",
  ".kbBk.",
  ".kyyk.",
  "..kk..",
];
/** Grip pivot inside the sword sprite, in art pixels. */
export const SWORD_GRIP = { x: 3, y: 12.5 };

const COIN = [
  "..kkkk..",
  ".kyyyyk.",
  "kyYyyyok",
  "kyYyyyok",
  "kyYyyyok",
  "kyyyyyok",
  ".kooook.",
  "..kkkk..",
];

const GEM = [
  "..kkkk..",
  ".kWppPk.",
  "kWpppPPk",
  "kpppPPPk",
  ".kppPPk.",
  "..kpPk..",
  "...kk...",
];

const HEART = [
  ".kk...kk.",
  "kWrk.krrk",
  "krrrkrrrk",
  "krrrrrrrk",
  ".krrrrRk.",
  "..krrRk..",
  "...kRk...",
  "....k....",
];

const SLIME = [
  "......kkkk......",
  "....kkggggkk....",
  "...kgggggglgk...",
  "..kggggggglllk..",
  ".kggggggggglgk..",
  ".kgWkgWkgggggk..",
  ".kgWkgWkgggggGk.",
  "kggggggggggggGGk",
  "kgGGggggggggGGGk",
  "kGGGGGGGGGGGGGGk",
  ".kkkkkkkkkkkkkk.",
];

const GOBLIN = [
  ".....kkkk.....",
  "kk..kggggk..kk",
  "kgkkgggggGkkgk",
  ".kggWkgWkggGk.",
  "..kgggggggGk..",
  "..kgkkkkkgGk..",
  "...kgggggGk...",
  "..kbbbbbbbBk..",
  ".kgkbbbbbbBkgk",
  ".kgkbbbbbbBkgk",
  "..kkyyyyyyykk.",
  "...kBbbbbbBk..",
  "...kgk..kgk...",
  "...kgk..kgk...",
  "..kkGk.kkGk...",
];

const SKELETON = [
  "...kkkkk....",
  "..knnnnnk...",
  ".knnnnnnnk..",
  ".knkknkknk..",
  ".knkknkknk..",
  ".knnnnnnnk..",
  "..knknknk...",
  "...kkkkk....",
  "....knk.....",
  "..knnnnnk...",
  ".kNkNknNkNk.",
  ".kNknnnnkNk.",
  "...knnnk....",
  "...kNkNk....",
  "...kNkNk....",
  "..kNk.kNk...",
];

const SPIKES = [
  "...kk......kk...",
  "..kaAk....kaAk..",
  "..kaAk....kaAk..",
  ".kaaAAk..kaaAAk.",
  ".kaaAAk..kaaAAk.",
  "kaaaAAAkkaaaAAAk",
  "kaaaAAAkkaaaAAAk",
  "kCCCCCCCCCCCCCCk",
];

const CAMPFIRE = [
  ".....k......",
  "....khk.....",
  "....khk..k..",
  "...khfhk.khk",
  "..khffhkkhfk",
  "..khfyfhkhfk",
  ".khfyyyfhhfk",
  ".khfyYyfhfk.",
  ".khffyyffhk.",
  "..khfffffk..",
  "kBbkkkkkkbBk",
  "kbBbbBbbBbbk",
  ".kkBbbbbBkk.",
  "..kkkkkkkk..",
];

const BOULDER = [
  "....kkkkk.....",
  "..kkxxxcckk...",
  ".kxxxcccccck..",
  ".kxxcccccccck.",
  "kxcccccccccCk.",
  "kcccccCccccCCk",
  "kccccCCcccccCk",
  "kcccccccccCCCk",
  "kCccccccCCCCCk",
  ".kCCCCCCCCCCk.",
  "..kkkkkkkkkk..",
];

const QUESTION = [
  ".kkkkkkk.",
  "kWWWWWWWk",
  "kWWkkkWWk",
  "kWWWWkWWk",
  "kWWWkkWWk",
  "kWWWkWWWk",
  "kWWWWWWWk",
  "kWWWkWWWk",
  ".kkkkkkk.",
  "...kWk...",
  "....k....",
];

const EMPTY_HEART_PALETTE: Palette = { ...PALETTE, W: "#5a5468", r: "#3a3446", R: "#2a2434" };

export interface Art {
  knight: PixelSprite;
  helmet: PixelSprite;
  sword: PixelSprite;
  coin: PixelSprite;
  gem: PixelSprite;
  heart: PixelSprite;
  heartEmpty: PixelSprite;
  heartPickup: PixelSprite;
  slime: PixelSprite;
  goblin: PixelSprite;
  skeleton: PixelSprite;
  spikes: PixelSprite;
  campfire: PixelSprite;
  boulder: PixelSprite;
  question: PixelSprite;
}

export function buildArt(): Art {
  return {
    knight: pixelSprite(KNIGHT, PALETTE),
    helmet: pixelSprite(HELMET, PALETTE),
    sword: pixelSprite(SWORD, PALETTE),
    coin: pixelSprite(COIN, PALETTE),
    gem: pixelSprite(GEM, PALETTE),
    heart: pixelSprite(HEART, PALETTE, 4),
    heartEmpty: pixelSprite(HEART, EMPTY_HEART_PALETTE, 4),
    heartPickup: pixelSprite(HEART, PALETTE),
    slime: pixelSprite(SLIME, PALETTE),
    goblin: pixelSprite(GOBLIN, PALETTE),
    skeleton: pixelSprite(SKELETON, PALETTE),
    spikes: pixelSprite(SPIKES, PALETTE),
    campfire: pixelSprite(CAMPFIRE, PALETTE),
    boulder: pixelSprite(BOULDER, PALETTE),
    question: pixelSprite(QUESTION, PALETTE, 4),
  };
}

/** A floating ledge, grass on top of stone bricks, `tiles` x 8 art pixels wide. */
export function platformSprite(tiles: number): PixelSprite {
  const w = tiles * 8;
  const row = (f: (c: number) => string, edge = "k", end = edge) =>
    Array.from({ length: w }, (_, c) => (c === 0 || c === w - 1 ? (c === 0 ? edge : end) : f(c))).join("");
  const rows = [
    row(() => "k", "."),
    row((c) => (c % 3 === 0 ? "l" : "g")),
    row((c) => (c % 5 === 2 ? "G" : "g")),
    row((c) => (c % 4 === 1 ? "g" : "G")),
    row((c) => (c % 4 === 0 ? "C" : "x")),
    row(() => "C"),
    row((c) => (c % 4 === 2 ? "C" : "c")),
    row(() => "k", "."),
  ];
  return pixelSprite(rows, PALETTE);
}
