// Ember Banner — static game data: terrain, unit classes, chapters, boons.
// Everything balance-related lives here so world.js stays pure rules.

export const BOARD_W = 14;
export const BOARD_H = 10;

// Terrain keyed by the character used in chapter maps.
// cost: movement points to enter (Infinity = impassable)
// def: damage reduction for a defender standing here
// avoid: hit-chance penalty for attackers shooting into this tile
// hit: hit-chance bonus for a unit attacking from this tile
// heal: HP restored at the start of the owner's phase
export const TERRAIN = {
  ".": { name: "Plains", cost: 1, def: 0, avoid: 0, hit: 0, heal: 0 },
  "=": { name: "Road", cost: 1, def: 0, avoid: 0, hit: 0, heal: 0 },
  "F": { name: "Forest", cost: 2, def: 1, avoid: 20, hit: 0, heal: 0 },
  "H": { name: "Highland", cost: 2, def: 1, avoid: 10, hit: 15, heal: 0 },
  "M": { name: "Peak", cost: Infinity, def: 0, avoid: 0, hit: 0, heal: 0 },
  "~": { name: "River", cost: Infinity, def: 0, avoid: 0, hit: 0, heal: 0 },
  "G": { name: "Gatehouse", cost: 2, def: 2, avoid: 15, hit: 0, heal: 4 },
};

// Unit classes. range is [min, max] in Manhattan tiles.
// magic attacks ignore terrain defence; healers restore instead of harming.
export const CLASSES = {
  banner:  { name: "Banneret",  glyph: "⚑", hp: 30, atk: 10, def: 5, mov: 5, range: [1, 1], hit: 90, crit: 10, lord: true },
  blade:   { name: "Blade",     glyph: "⚔", hp: 24, atk: 10, def: 5, mov: 5, range: [1, 1], hit: 88, crit: 12 },
  archer:  { name: "Longbow",   glyph: "➶", hp: 18, atk: 9,  def: 2, mov: 5, range: [2, 3], hit: 86, crit: 15 },
  rider:   { name: "Outrider",  glyph: "♞", hp: 22, atk: 9,  def: 3, mov: 8, range: [1, 1], hit: 86, crit: 10 },
  mage:    { name: "Embermage", glyph: "✦", hp: 17, atk: 11, def: 1, mov: 5, range: [1, 2], hit: 84, crit: 8, magic: true },
  cleric:  { name: "Mender",    glyph: "✚", hp: 18, atk: 8,  def: 2, mov: 5, range: [1, 2], hit: 100, crit: 0, healer: true },
  brute:   { name: "Brute",     glyph: "♟", hp: 24, atk: 9, def: 3, mov: 4, range: [1, 1], hit: 80, crit: 5 },
  raider:  { name: "Raider",    glyph: "♞", hp: 19, atk: 7,  def: 2, mov: 7, range: [1, 1], hit: 82, crit: 8 },
  bowman:  { name: "Bowman",    glyph: "➶", hp: 16, atk: 7,  def: 1, mov: 5, range: [2, 3], hit: 82, crit: 10 },
  hexer:   { name: "Hexer",     glyph: "✦", hp: 15, atk: 9, def: 1, mov: 5, range: [1, 2], hit: 80, crit: 5, magic: true },
  warlord: { name: "Warlord",   glyph: "♜", hp: 36, atk: 12, def: 5, mov: 5, range: [1, 1], hit: 86, crit: 12, boss: true },
};

// The player's starting company. Names are original to Ember Banner.
export const ROSTER = [
  { cls: "banner", name: "Serah", x: 1, y: 4 },
  { cls: "blade", name: "Tomas", x: 2, y: 3 },
  { cls: "blade", name: "Ilya", x: 2, y: 5 },
  { cls: "archer", name: "Wren", x: 1, y: 2 },
  { cls: "rider", name: "Kestrel", x: 1, y: 7 },
  { cls: "mage", name: "Ondine", x: 0, y: 5 },
  { cls: "cleric", name: "Mira", x: 0, y: 3 },
];

// Three chapters. Enemy stats scale slightly each chapter via `boost`.
export const CHAPTERS = [
  {
    title: "Chapter I — Ashes on the Ford",
    brief: "Raiders hold the river crossing. Rout them all; keep Serah standing.",
    boost: 0,
    map: [
      "....F...~~..F.",
      "..F.....~~....",
      "....HH..~~.F..",
      ".F...H..==....",
      "......F.==..G.",
      "..F.....==....",
      "....F...~~.F..",
      ".H......~~....",
      "....F...~~..H.",
      "..F.....~~....",
    ],
    enemies: [
      { cls: "brute", name: "Brute", x: 10, y: 4 },
      { cls: "brute", name: "Brute", x: 11, y: 6 },
      { cls: "raider", name: "Raider", x: 10, y: 2 },
      { cls: "raider", name: "Raider", x: 11, y: 8 },
      { cls: "bowman", name: "Bowman", x: 12, y: 4 },
      { cls: "bowman", name: "Bowman", x: 12, y: 7 },
    ],
  },
  {
    title: "Chapter II — The Pinewood Ambush",
    brief: "Hexers lurk in the pines. Forests blunt arrows and blades alike — use them.",
    boost: 1,
    map: [
      "FF...F....F.FF",
      "F..F...MM...F.",
      "...F..MMMM.F..",
      ".F....MM...F..",
      "....F......GG.",
      "..F....F......",
      ".F..HH....F.F.",
      "....HH..F.....",
      "F......F...F..",
      "FF..F.....F.FF",
    ],
    enemies: [
      { cls: "brute", name: "Brute", x: 9, y: 4 },
      { cls: "brute", name: "Brute", x: 10, y: 6 },
      { cls: "raider", name: "Raider", x: 8, y: 2 },
      { cls: "raider", name: "Raider", x: 9, y: 8 },
      { cls: "bowman", name: "Bowman", x: 11, y: 3 },
      { cls: "bowman", name: "Bowman", x: 12, y: 7 },
      { cls: "hexer", name: "Hexer", x: 11, y: 5 },
      { cls: "hexer", name: "Hexer", x: 12, y: 2 },
    ],
  },
  {
    title: "Chapter III — The Warlord's Gate",
    brief: "Varg the Warlord holds the gatehouse. Break his guard and bring him down.",
    boost: 2,
    map: [
      "..F...MM...F..",
      "....F.MM..F...",
      ".H......==....",
      "...F....==.F..",
      ".....HH.==.GG.",
      "..F..HH.==.GG.",
      "....F...==....",
      ".F......==.H..",
      "....F...MM....",
      "..H.....MM..F.",
    ],
    enemies: [
      { cls: "brute", name: "Gate Guard", x: 10, y: 3 },
      { cls: "brute", name: "Gate Guard", x: 10, y: 6 },
      { cls: "raider", name: "Raider", x: 9, y: 1 },
      { cls: "raider", name: "Raider", x: 9, y: 8 },
      { cls: "bowman", name: "Bowman", x: 12, y: 2 },
      { cls: "bowman", name: "Bowman", x: 12, y: 7 },
      { cls: "hexer", name: "Hexer", x: 11, y: 4 },
      { cls: "warlord", name: "Varg", x: 12, y: 5 },
    ],
  },
];

// Between chapters the company chooses one boon.
export const BOONS = [
  { id: "ember", name: "Ember Blessing", text: "Every ally gains +2 Attack for the rest of the campaign." },
  { id: "rations", name: "Iron Rations", text: "Every ally gains +6 Max HP and heals 6 now." },
  { id: "boots", name: "Swift Boots", text: "Every ally gains +1 Movement for the rest of the campaign." },
];

export const CONTROLS = [
  "Click a blue unit, then a highlighted tile to move.",
  "After moving, click a red-ringed enemy to attack (or an ally to heal).",
  "Arrow keys / WASD move the cursor · Enter confirms · Esc cancels.",
  "E ends your phase · Tab cycles to the next ready unit · R restarts.",
];
