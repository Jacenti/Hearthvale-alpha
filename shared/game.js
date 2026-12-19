// Game rules shared by the server and the browser: items, skills, the XP curve and what each skill needs.
// Tune pacing here: XP_BASE and XP_GROWTH set the curve, the tables below set rewards and speed.

import { MONSTERS_MORE } from './creatures.js';
export const MAX_LEVEL = 30;
const XP_BASE = 50;       // XP from level 1 to 2
const XP_GROWTH = 1.15;   // each level needs 15% more than the last

// XP_TABLE[L] = total XP needed to reach level L (about 18,900 for level 30).
export const XP_TABLE = (() => {
  const t = [0, 0];
  let total = 0;
  for (let L = 1; L < MAX_LEVEL; L++) { total += Math.round(XP_BASE * XP_GROWTH ** (L - 1)); t[L + 1] = total; }
  return t;
})();

export function levelFor(xp) {
  let L = 1;
  while (L < MAX_LEVEL && xp >= XP_TABLE[L + 1]) L++;
  return L;
}

export const SKILLS = [
  ['woodcutting', 'Woodcutting'], ['mining', 'Mining'], ['fishing', 'Fishing'], ['thieving', 'Thieving'],
  ['cooking', 'Cooking'], ['smithing', 'Smithing'], ['crafting', 'Crafting'], ['runecrafting', 'Runecrafting'], ['pyre', 'Pyre Offering'],
  ['offense', 'Offense'], ['defense', 'Defense'], ['ranged', 'Ranged'], ['magic', 'Magic'], ['summoning', 'Summoning'], ['health', 'Health'],
];
export const SKILL_NAME = Object.fromEntries(SKILLS);

export const BAG_SLOTS = 28;
export const STACK = 5;   // items per bag slot, until satchels raise it

// stack: most per bag slot (defaults to STACK). The bank holds any amount of anything.
// tool: which job it does; tier: 0 crude, 1 copper (each tier gathers faster); use: skill level needed to use it.
// slot: where it is worn (head, body, legs, cape, weapon). need: [skill, level] to wear it.
export const ITEMS = {
  coins:       { name: 'Coins', stack: 1e9 },
  crude_axe:   { name: 'Crude axe', stack: 1, tool: 'axe', tier: 0 },
  crude_rod:   { name: 'Crude fishing rod', stack: 1, tool: 'rod', tier: 0 },
  crude_pickaxe: { name: 'Crude pickaxe', stack: 1, tool: 'pick', tier: 0 },
  copper_axe:  { name: 'Copper axe', stack: 1, tool: 'axe', tier: 1, use: 5 },
  copper_pickaxe: { name: 'Copper pickaxe', stack: 1, tool: 'pick', tier: 1, use: 5 },
  copper_rod:  { name: 'Copper fishing rod', stack: 1, tool: 'rod', tier: 1, use: 5 },
  copper_ore:  { name: 'Copper ore' },
  rune_essence: { name: 'Rune essence', stack: 50 },
  summon_reagent: { name: 'Summoning reagent', stack: 50 },   // sold only by Magus Corvane in Port Saltmere: a gold sink
  copper_bar:  { name: 'Copper bar' },
  copper_axe_head: { name: 'Copper axe head' },
  copper_pick_head: { name: 'Copper pickaxe head' },
  copper_hook: { name: 'Copper hook' },
  copper_arrowtips: { name: 'Copper arrowtips', stack: 100 },
  oak_handle:  { name: 'Oak handle' },
  oak_rod:     { name: 'Oak rod' },
  oak_shafts:  { name: 'Oak arrow shafts', stack: 100 },
  copper_sword: { name: 'Copper sword', stack: 1, slot: 'weapon' },
  copper_helmet: { name: 'Copper helmet', stack: 1, slot: 'head' },
  copper_platebody: { name: 'Copper platebody', stack: 1, slot: 'body' },
  copper_platelegs: { name: 'Copper platelegs', stack: 1, slot: 'legs' },
  logs:        { name: 'Logs' },
  oak_logs:    { name: 'Oak logs' },
  willow_logs: { name: 'Willow logs' },
  raw_minnow:  { name: 'Raw minnow' },
  raw_perch:   { name: 'Raw perch' },
  raw_pike:    { name: 'Raw pike' },
  minnow:      { name: 'Minnow' },
  perch:       { name: 'Perch' },
  pike:        { name: 'Pike' },
  burnt_fish:  { name: 'Burnt fish' },
  slime_gel:   { name: 'Slime gel' },
  spider_silk: { name: 'Spider silk' },
  leaf_rune:   { name: 'Leaf rune', stack: 1e9 },
  earth_rune:  { name: 'Earth rune', stack: 1e9 },
  frost_rune:  { name: 'Frost rune', stack: 1e9 },
  // Stage 5: the outer lands
  tide_rune:   { name: 'Tide rune', stack: 1e9 },
  ember_rune:  { name: 'Ember rune', stack: 1e9 },
  frost_ore:   { name: 'Frost-iron ore' },
  frost_bar:   { name: 'Frost-iron bar' },
  frost_axe_head: { name: 'Frost-iron axe head' },
  frost_pick_head: { name: 'Frost-iron pickaxe head' },
  frost_axe:   { name: 'Frost-iron axe', stack: 1, tool: 'axe', tier: 2, use: 20 },
  frost_pickaxe: { name: 'Frost-iron pickaxe', stack: 1, tool: 'pick', tier: 2, use: 20 },
  frost_sword: { name: 'Frost-iron sword', stack: 1, slot: 'weapon' },
  frost_helmet: { name: 'Frost-iron helmet', stack: 1, slot: 'head' },
  frost_platebody: { name: 'Frost-iron platebody', stack: 1, slot: 'body' },
  frost_platelegs: { name: 'Frost-iron platelegs', stack: 1, slot: 'legs' },
  rimecrest_helm: { name: 'Rimecrest helm', stack: 1, slot: 'head' },
  pine_logs:   { name: 'Pine logs' },
  boar_hide:   { name: 'Boar hide' },
  wolf_pelt:   { name: 'Wolf pelt' },
  frost_shard: { name: 'Frost shard' },
  raw_meat:    { name: 'Raw meat' },
  cooked_meat: { name: 'Cooked meat' },
  bread:       { name: 'Bread' },
  sprite_pouch: { name: 'Moss sprite pouch', summon: 'sprite' },
  wolf_pouch:  { name: 'Wolf pup pouch', summon: 'wolf' },
  wisp_pouch:  { name: 'Frost wisp pouch', summon: 'wisp' },
  // Stage 6: archery, stealth leathers and the pyres
  bowstring:   { name: 'Bowstring', stack: 50 },
  oak_shortbow: { name: 'Oak shortbow', stack: 1, slot: 'weapon', need: ['ranged', 1] },
  willow_recurve: { name: 'Willow recurve', stack: 1, slot: 'weapon', need: ['ranged', 10] },
  pine_longbow: { name: 'Pine longbow', stack: 1, slot: 'weapon', need: ['ranged', 20] },
  copper_arrows: { name: 'Copper arrows', stack: 1000 },
  frost_arrowtips: { name: 'Frost-iron arrowtips', stack: 100 },
  frost_arrows: { name: 'Frost-iron arrows', stack: 1000 },
  serpent_scale: { name: 'Serpent scale' },
  harpy_feather: { name: 'Harpy feather' },
  hunter_hood:   { name: "Hunter's hood", stack: 1, slot: 'head', need: ['ranged', 1] },
  hunter_jerkin: { name: "Hunter's jerkin", stack: 1, slot: 'body', need: ['ranged', 1] },
  hunter_chaps:  { name: "Hunter's chaps", stack: 1, slot: 'legs', need: ['ranged', 1] },
  nightstalker_hood:   { name: 'Nightstalker hood', stack: 1, slot: 'head', need: ['ranged', 10] },
  nightstalker_jerkin: { name: 'Nightstalker jerkin', stack: 1, slot: 'body', need: ['ranged', 10] },
  nightstalker_chaps:  { name: 'Nightstalker chaps', stack: 1, slot: 'legs', need: ['ranged', 10] },
  shadowscale_hood:   { name: 'Shadowscale hood', stack: 1, slot: 'head', need: ['ranged', 20] },
  shadowscale_jerkin: { name: 'Shadowscale jerkin', stack: 1, slot: 'body', need: ['ranged', 20] },
  shadowscale_chaps:  { name: 'Shadowscale chaps', stack: 1, slot: 'legs', need: ['ranged', 20] },
  duskfeather_cloak:  { name: 'Duskfeather cloak', stack: 1, slot: 'cape', need: ['ranged', 15] },
  // Stage 7: the ember tier, from the Ashen Reach
  ashwood_logs: { name: 'Ashwood logs' },
  ember_ore:   { name: 'Ember ore' },
  ember_bar:   { name: 'Ember bar' },
  ember_axe_head: { name: 'Ember axe head' },
  ember_pick_head: { name: 'Ember pickaxe head' },
  ember_axe:   { name: 'Ember axe', stack: 1, tool: 'axe', tier: 3, use: 25 },
  ember_pickaxe: { name: 'Ember pickaxe', stack: 1, tool: 'pick', tier: 3, use: 25 },
  ember_sword: { name: 'Ember-steel sword', stack: 1, slot: 'weapon', need: ['offense', 25] },
  ember_helmet: { name: 'Ember-steel helmet', stack: 1, slot: 'head', need: ['defense', 25] },
  ember_platebody: { name: 'Ember-steel platebody', stack: 1, slot: 'body', need: ['defense', 25] },
  ember_platelegs: { name: 'Ember-steel platelegs', stack: 1, slot: 'legs', need: ['defense', 25] },
  ember_arrowtips: { name: 'Ember arrowtips', stack: 100 },
  ember_arrows: { name: 'Ember arrows', stack: 1000 },
  ashwood_bow: { name: 'Ashwood warbow', stack: 1, slot: 'weapon', need: ['ranged', 25] },
  drake_hide:  { name: 'Drake hide' },
  drake_hood:   { name: 'Drakehide hood', stack: 1, slot: 'head', need: ['ranged', 25] },
  drake_jerkin: { name: 'Drakehide jerkin', stack: 1, slot: 'body', need: ['ranged', 25] },
  drake_chaps:  { name: 'Drakehide chaps', stack: 1, slot: 'legs', need: ['ranged', 25] },
  demon_cloth: { name: 'Demon cloth' },
  demon_horn:  { name: 'Demon horn' },
  embercloth_hood:  { name: 'Embercloth hood', stack: 1, slot: 'head', need: ['magic', 25] },
  embercloth_robe:  { name: 'Embercloth robe', stack: 1, slot: 'body', need: ['magic', 25] },
  embercloth_skirt: { name: 'Embercloth skirt', stack: 1, slot: 'legs', need: ['magic', 25] },
  imp_pouch:   { name: 'Ember imp pouch', summon: 'imp' },
};
// What things are worth in Port Saltmere's shops. Shops sell at this price and buy back at SELL_RATE.
export const VALUE = {
  crude_axe: 6, crude_rod: 6, crude_pickaxe: 6, copper_axe: 60, copper_pickaxe: 60, copper_rod: 60,
  copper_ore: 4, rune_essence: 5, summon_reagent: 15, copper_bar: 10, copper_axe_head: 18, copper_pick_head: 18, copper_hook: 16,
  copper_arrowtips: 1, oak_handle: 12, oak_rod: 12, oak_shafts: 1, copper_sword: 40, copper_helmet: 40,
  copper_platebody: 80, copper_platelegs: 60, logs: 2, oak_logs: 6, willow_logs: 12, raw_minnow: 2, raw_perch: 6,
  raw_pike: 12, minnow: 4, perch: 10, pike: 18, burnt_fish: 0, slime_gel: 3, spider_silk: 8, leaf_rune: 3,
  earth_rune: 5, frost_rune: 9, tide_rune: 7, ember_rune: 12, frost_ore: 20, frost_bar: 45, frost_axe_head: 90,
  frost_pick_head: 90, frost_axe: 260, frost_pickaxe: 260, frost_sword: 200, frost_helmet: 200, frost_platebody: 400,
  frost_platelegs: 300, rimecrest_helm: 1500, pine_logs: 20, boar_hide: 10, wolf_pelt: 18, frost_shard: 25,
  raw_meat: 3, cooked_meat: 7, bread: 6, sprite_pouch: 10, wolf_pouch: 30, wisp_pouch: 50,
  bowstring: 8, oak_shortbow: 30, willow_recurve: 120, pine_longbow: 400, copper_arrows: 2, frost_arrowtips: 4,
  frost_arrows: 6, serpent_scale: 30, harpy_feather: 22, hunter_hood: 25, hunter_jerkin: 60, hunter_chaps: 45,
  nightstalker_hood: 70, nightstalker_jerkin: 160, nightstalker_chaps: 120, shadowscale_hood: 160,
  shadowscale_jerkin: 380, shadowscale_chaps: 280, duskfeather_cloak: 300,
  // Stage 7: the ember tier
  ashwood_logs: 32, ember_ore: 34, ember_bar: 75, ember_axe_head: 150, ember_pick_head: 150, ember_axe: 420,
  ember_pickaxe: 420, ember_sword: 340, ember_helmet: 330, ember_platebody: 680, ember_platelegs: 500,
  ember_arrowtips: 7, ember_arrows: 10, ashwood_bow: 650, drake_hide: 45, drake_hood: 240, drake_jerkin: 560,
  drake_chaps: 420, demon_cloth: 50, demon_horn: 90, embercloth_hood: 260, embercloth_robe: 600,
  embercloth_skirt: 450, imp_pouch: 110,
};
export const SELL_RATE = 1 / 3;   // shops pay a third of what a thing is worth
export const sellPrice = (id) => (VALUE[id] ? Math.max(1, Math.floor(VALUE[id] * SELL_RATE)) : 0);
export const SHOPS = {
  general: { name: 'General store', keeper: 'Shopkeeper Wenna', stock: ['crude_axe', 'crude_pickaxe', 'crude_rod', 'rune_essence', 'bread', 'oak_handle', 'oak_rod'] },
  fish:    { name: 'Fish market', keeper: 'Fishmonger Brask', stock: ['minnow', 'perch', 'pike', 'cooked_meat', 'raw_perch', 'raw_pike'] },
  fletch:  { name: "Rowan's fletchery", keeper: 'Fletcher Rowan', stock: ['bowstring', 'oak_shafts', 'copper_arrowtips', 'copper_arrows', 'oak_shortbow'] },
  reagents: { name: "Corvane's reagents", keeper: 'Magus Corvane', stock: ['summon_reagent'],
    greet: 'Life is only lightning and the right powders. Coins first, questions never.' },
};
export const stackOf = (id) => ITEMS[id]?.stack ?? STACK;

// Gathering: every ROLL_TICKS ticks (0.8 s) the player has a chance to get one item.
// chance = base + 1% per level above the requirement, capped at 40%. About 4 s per item at first, 2-3 s later.
export const ROLL_TICKS = 4;
export const gatherChance = (level, req, base = 0.18) => Math.min(0.4, base + 0.01 * (level - req));

// Trees and rocks: the first "min" items are guaranteed. After that, each item has a "fall" chance
// of being the last, so a lucky run can fill the whole bag. regrow: seconds until it's back.
export const TREES = {
  tree:   { name: 'Tree',   level: 1,  xp: 6,  item: 'logs',        min: 10, fall: 0.03, regrow: 20 },
  oak:    { name: 'Oak',    level: 10, xp: 12, item: 'oak_logs',    min: 10, fall: 0.03, regrow: 30 },
  willow: { name: 'Willow', level: 20, xp: 20, item: 'willow_logs', min: 10, fall: 0.03, regrow: 40 },
  pine:   { name: 'Pine',   level: 25, xp: 30, item: 'pine_logs',   min: 10, fall: 0.04, regrow: 50 },
  ashwood: { name: 'Ashwood', level: 25, xp: 36, item: 'ashwood_logs', min: 8, fall: 0.04, regrow: 60 },
};

// A fishing spot gives whichever fish your level allows, picked at random.
export const FISH = [
  { item: 'raw_minnow', level: 1,  xp: 6 },
  { item: 'raw_perch',  level: 10, xp: 12 },
  { item: 'raw_pike',   level: 20, xp: 20 },
];
// A fishing spot follows the same rule as trees and rocks, then goes quiet until the fish return.
export const FISH_SPOT = { name: 'Fishing spot', min: 10, fall: 0.03, regrow: 30 };

// Cooking: one fish every COOK_TICKS. Burn chance falls to zero at the "safe" level.
export const COOK_TICKS = 4;
export const COOKING = {
  raw_minnow: { out: 'minnow', level: 1,  xp: 6,  safe: 12 },
  raw_perch:  { out: 'perch',  level: 10, xp: 12, safe: 22 },
  raw_pike:   { out: 'pike',   level: 20, xp: 20, safe: 30 },
  raw_meat:   { out: 'cooked_meat', level: 5, xp: 10, safe: 18 },
};
export function burnChance(level, c) {
  if (level >= c.safe) return 0;
  return 0.45 * (c.safe - level) / (c.safe - c.level);
}

// ---------- bag helpers (a bag is an array of BAG_SLOTS entries: null or { id, n }) ----------
export function emptyBag() { return Array(BAG_SLOTS).fill(null); }

export function roomFor(bag, id) {
  const max = stackOf(id);
  let room = 0;
  for (const s of bag) {
    if (!s) room += max;
    else if (s.id === id) room += max - s.n;
  }
  return room;
}

// Adds up to n; returns how many went in. Tops up partial stacks first.
export function addItem(bag, id, n = 1) {
  const max = stackOf(id);
  let left = n;
  for (const s of bag) {
    if (left <= 0) break;
    if (s && s.id === id && s.n < max) { const k = Math.min(max - s.n, left); s.n += k; left -= k; }
  }
  for (let i = 0; i < bag.length && left > 0; i++) {
    if (!bag[i]) { const k = Math.min(max, left); bag[i] = { id, n: k }; left -= k; }
  }
  return n - left;
}

// Moves the stack in slot a onto slot b: the two swap places, or the same item tops up the stack it lands on.
export function moveSlot(bag, a, b) {
  const s = bag[a], t = bag[b];
  if (a === b || !s) return false;
  if (t && t.id === s.id && t.n < stackOf(t.id)) {
    const k = Math.min(stackOf(t.id) - t.n, s.n);
    t.n += k; s.n -= k;
    if (!s.n) bag[a] = null;
  } else { bag[a] = t; bag[b] = s; }
  return true;
}

// The bank's items in the order its owner arranged them. Anything not in `order` follows, in the usual
// order of ITEMS. An item that is taken out completely keeps its place in `order` for when it comes back.
const ITEM_POS = new Map();
export function bankIds(bank, order = []) {
  if (!ITEM_POS.size) Object.keys(ITEMS).forEach((id, i) => ITEM_POS.set(id, i));
  const placed = new Set(order);
  return [...order.filter((id) => Object.hasOwn(bank, id)),
    ...Object.keys(bank).filter((id) => !placed.has(id)).sort((a, b) => ITEM_POS.get(a) - ITEM_POS.get(b))];
}
// Swaps two bank items: returns the new order, or null if either isn't in the bank
export function swapBank(bank, order, a, b) {
  if (a === b || typeof a !== 'string' || typeof b !== 'string' || !Object.hasOwn(bank, a) || !Object.hasOwn(bank, b)) return null;
  const out = [...order, ...bankIds(bank, order).filter((id) => !order.includes(id))];
  const i = out.indexOf(a), j = out.indexOf(b);
  out[i] = b; out[j] = a;
  return out;
}

export function countItem(bag, id) {
  let n = 0;
  for (const s of bag) if (s && s.id === id) n += s.n;
  return n;
}

// Removes up to n; returns how many came out. Takes from the last slots first.
export function removeItem(bag, id, n = 1) {
  let left = n;
  for (let i = bag.length - 1; i >= 0 && left > 0; i--) {
    const s = bag[i];
    if (s && s.id === id) {
      const k = Math.min(s.n, left);
      s.n -= k; left -= k;
      if (!s.n) bag[i] = null;
    }
  }
  return n - left;
}

export const hasTool = (bag, tool) => bag.some((s) => s && ITEMS[s.id]?.tool === tool);

// The best tool of a kind in the bag that this skill level can use. null if none at all;
// { id, tier, tooLow } where tooLow names a better tool that the level isn't high enough for.
export function bestTool(bag, tool, level) {
  let best = null, tooLow = null;
  for (const s of bag) {
    const it = s && ITEMS[s.id];
    if (!it || it.tool !== tool) continue;
    if ((it.use || 1) > level) { tooLow = s.id; continue; }
    if (!best || it.tier > ITEMS[best].tier) best = s.id;
  }
  return best ? { id: best, tier: ITEMS[best].tier } : tooLow ? { id: null, tooLow } : null;
}
export const TIER_BONUS = 0.08;   // each tool tier adds 8% to the chance per roll

// ---------- mining ----------
// Same rule as trees: "min" guaranteed, then "fall" chance per ore to run dry; regrow in seconds.
export const ROCKS = {
  copper:  { name: 'Copper rock',  level: 1, xp: 6, item: 'copper_ore',   min: 10, fall: 0.03, regrow: 30 },
  essence: { name: 'Essence rock', level: 1, xp: 4, item: 'rune_essence', min: 120, fall: 0.004, regrow: 20 },   // a deep deposit: mine for a long while before it runs dry
  frost:   { name: 'Frost-iron rock', level: 20, xp: 26, item: 'frost_ore', min: 8, fall: 0.04, regrow: 60 },
  ember:   { name: 'Ember rock', level: 25, xp: 34, item: 'ember_ore', min: 8, fall: 0.04, regrow: 70 },
};

// ---------- making things ----------
// Furnace smelting works like cooking: it smelts all the ore in the bag.
// Anvil and bench recipes are picked from a menu. "in" is used up, "out" is made.
export const MAKE_TICKS = 5;   // one item per second
export const RECIPES = {
  copper_bar:       { station: 'furnace', skill: 'smithing', level: 1,  xp: 6,  in: { copper_ore: 1 }, out: 1 },
  copper_arrowtips: { station: 'anvil',   skill: 'smithing', level: 1,  xp: 8,  in: { copper_bar: 1 }, out: 10 },
  copper_axe_head:  { station: 'anvil',   skill: 'smithing', level: 5,  xp: 15, in: { copper_bar: 1 }, out: 1 },
  copper_pick_head: { station: 'anvil',   skill: 'smithing', level: 5,  xp: 15, in: { copper_bar: 1 }, out: 1 },
  copper_hook:      { station: 'anvil',   skill: 'smithing', level: 5,  xp: 15, in: { copper_bar: 1 }, out: 1 },
  copper_sword:     { station: 'anvil',   skill: 'smithing', level: 6,  xp: 30, in: { copper_bar: 2 }, out: 1 },
  copper_helmet:    { station: 'anvil',   skill: 'smithing', level: 7,  xp: 30, in: { copper_bar: 2 }, out: 1 },
  copper_platelegs: { station: 'anvil',   skill: 'smithing', level: 8,  xp: 45, in: { copper_bar: 3 }, out: 1 },
  copper_platebody: { station: 'anvil',   skill: 'smithing', level: 9,  xp: 60, in: { copper_bar: 4 }, out: 1 },
  copper_axe:       { station: 'anvil',   skill: 'smithing', level: 5,  xp: 5,  in: { copper_axe_head: 1, oak_handle: 1 }, out: 1 },
  copper_pickaxe:   { station: 'anvil',   skill: 'smithing', level: 5,  xp: 5,  in: { copper_pick_head: 1, oak_handle: 1 }, out: 1 },
  copper_rod:       { station: 'anvil',   skill: 'smithing', level: 5,  xp: 5,  in: { copper_hook: 1, oak_rod: 1 }, out: 1 },
  oak_handle:       { station: 'bench',   skill: 'crafting', level: 1,  xp: 10, in: { oak_logs: 1 }, out: 1 },
  oak_rod:          { station: 'bench',   skill: 'crafting', level: 1,  xp: 10, in: { oak_logs: 1 }, out: 1 },
  oak_shafts:       { station: 'bench',   skill: 'crafting', level: 1,  xp: 8,  in: { oak_logs: 1 }, out: 15 },
  frost_bar:        { station: 'furnace', skill: 'smithing', level: 20, xp: 16, in: { frost_ore: 1 }, out: 1 },
  frost_axe_head:   { station: 'anvil',   skill: 'smithing', level: 21, xp: 40, in: { frost_bar: 1 }, out: 1 },
  frost_pick_head:  { station: 'anvil',   skill: 'smithing', level: 21, xp: 40, in: { frost_bar: 1 }, out: 1 },
  frost_axe:        { station: 'anvil',   skill: 'smithing', level: 21, xp: 10, in: { frost_axe_head: 1, oak_handle: 1 }, out: 1 },
  frost_pickaxe:    { station: 'anvil',   skill: 'smithing', level: 21, xp: 10, in: { frost_pick_head: 1, oak_handle: 1 }, out: 1 },
  frost_sword:      { station: 'anvil',   skill: 'smithing', level: 22, xp: 80, in: { frost_bar: 2 }, out: 1 },
  frost_helmet:     { station: 'anvil',   skill: 'smithing', level: 23, xp: 80, in: { frost_bar: 2 }, out: 1 },
  frost_platelegs:  { station: 'anvil',   skill: 'smithing', level: 24, xp: 120, in: { frost_bar: 3 }, out: 1 },
  frost_platebody:  { station: 'anvil',   skill: 'smithing', level: 25, xp: 160, in: { frost_bar: 4 }, out: 1 },
  // Summoning pouches: creatures put back together at the summoning laboratory in Oakwild
  sprite_pouch:     { station: 'obelisk', skill: 'summoning', level: 1,  xp: 14, in: { slime_gel: 1, summon_reagent: 1 }, out: 1 },
  wolf_pouch:       { station: 'obelisk', skill: 'summoning', level: 10, xp: 32, in: { wolf_pelt: 1, summon_reagent: 1 }, out: 1 },
  wisp_pouch:       { station: 'obelisk', skill: 'summoning', level: 20, xp: 55, in: { frost_shard: 1, summon_reagent: 1 }, out: 1 },
  // Archery: strings, bows and arrows at the crafting bench; frost-iron arrowtips at the anvil
  bowstring:        { station: 'bench',   skill: 'crafting', level: 3,  xp: 8,  in: { spider_silk: 1 }, out: 1 },
  copper_arrows:    { station: 'bench',   skill: 'crafting', level: 2,  xp: 12, in: { oak_shafts: 10, copper_arrowtips: 10 }, out: 10 },
  oak_shortbow:     { station: 'bench',   skill: 'crafting', level: 5,  xp: 25, in: { oak_logs: 2, bowstring: 1 }, out: 1 },
  willow_recurve:   { station: 'bench',   skill: 'crafting', level: 15, xp: 50, in: { willow_logs: 2, bowstring: 1 }, out: 1 },
  frost_arrowtips:  { station: 'anvil',   skill: 'smithing', level: 20, xp: 20, in: { frost_bar: 1 }, out: 10 },
  frost_arrows:     { station: 'bench',   skill: 'crafting', level: 18, xp: 30, in: { oak_shafts: 10, frost_arrowtips: 10 }, out: 10 },
  pine_longbow:     { station: 'bench',   skill: 'crafting', level: 25, xp: 90, in: { pine_logs: 2, bowstring: 1 }, out: 1 },
  // Stealth leathers: boar hide, then wolf pelt, then serpent scale, stitched with spider silk
  hunter_hood:      { station: 'bench',   skill: 'crafting', level: 8,  xp: 30, in: { boar_hide: 1, spider_silk: 1 }, out: 1 },
  hunter_chaps:     { station: 'bench',   skill: 'crafting', level: 9,  xp: 45, in: { boar_hide: 2, spider_silk: 1 }, out: 1 },
  hunter_jerkin:    { station: 'bench',   skill: 'crafting', level: 10, xp: 60, in: { boar_hide: 3, spider_silk: 1 }, out: 1 },
  nightstalker_hood:   { station: 'bench', skill: 'crafting', level: 16, xp: 55, in: { wolf_pelt: 1, spider_silk: 1 }, out: 1 },
  nightstalker_chaps:  { station: 'bench', skill: 'crafting', level: 17, xp: 80, in: { wolf_pelt: 2, spider_silk: 1 }, out: 1 },
  nightstalker_jerkin: { station: 'bench', skill: 'crafting', level: 18, xp: 105, in: { wolf_pelt: 3, spider_silk: 1 }, out: 1 },
  duskfeather_cloak:   { station: 'bench', skill: 'crafting', level: 22, xp: 120, in: { harpy_feather: 3, wolf_pelt: 1, spider_silk: 2 }, out: 1 },
  shadowscale_hood:    { station: 'bench', skill: 'crafting', level: 24, xp: 90, in: { serpent_scale: 1, wolf_pelt: 1, spider_silk: 1 }, out: 1 },
  shadowscale_chaps:   { station: 'bench', skill: 'crafting', level: 25, xp: 130, in: { serpent_scale: 2, wolf_pelt: 1, spider_silk: 1 }, out: 1 },
  shadowscale_jerkin:  { station: 'bench', skill: 'crafting', level: 26, xp: 170, in: { serpent_scale: 3, wolf_pelt: 1, spider_silk: 1 }, out: 1 },
  // Stage 7: the ember tier. Ember ore smelts at the furnace and is shaped at the anvil (Smithing 25-30).
  ember_bar:        { station: 'furnace', skill: 'smithing', level: 25, xp: 22, in: { ember_ore: 1 }, out: 1 },
  ember_arrowtips:  { station: 'anvil',   skill: 'smithing', level: 25, xp: 28, in: { ember_bar: 1 }, out: 10 },
  ember_axe_head:   { station: 'anvil',   skill: 'smithing', level: 26, xp: 55, in: { ember_bar: 1 }, out: 1 },
  ember_pick_head:  { station: 'anvil',   skill: 'smithing', level: 26, xp: 55, in: { ember_bar: 1 }, out: 1 },
  ember_axe:        { station: 'anvil',   skill: 'smithing', level: 26, xp: 14, in: { ember_axe_head: 1, oak_handle: 1 }, out: 1 },
  ember_pickaxe:    { station: 'anvil',   skill: 'smithing', level: 26, xp: 14, in: { ember_pick_head: 1, oak_handle: 1 }, out: 1 },
  ember_sword:      { station: 'anvil',   skill: 'smithing', level: 27, xp: 110, in: { ember_bar: 2 }, out: 1 },
  ember_helmet:     { station: 'anvil',   skill: 'smithing', level: 28, xp: 110, in: { ember_bar: 2 }, out: 1 },
  ember_platelegs:  { station: 'anvil',   skill: 'smithing', level: 29, xp: 165, in: { ember_bar: 3 }, out: 1 },
  ember_platebody:  { station: 'anvil',   skill: 'smithing', level: 30, xp: 220, in: { ember_bar: 4 }, out: 1 },
  ember_arrows:     { station: 'bench',   skill: 'crafting', level: 24, xp: 40, in: { oak_shafts: 10, ember_arrowtips: 10 }, out: 10 },
  ashwood_bow:      { station: 'bench',   skill: 'crafting', level: 28, xp: 120, in: { ashwood_logs: 2, bowstring: 1 }, out: 1 },
  drake_hood:       { station: 'bench',   skill: 'crafting', level: 26, xp: 110, in: { drake_hide: 1, spider_silk: 1 }, out: 1 },
  drake_chaps:      { station: 'bench',   skill: 'crafting', level: 27, xp: 160, in: { drake_hide: 2, spider_silk: 1 }, out: 1 },
  drake_jerkin:     { station: 'bench',   skill: 'crafting', level: 28, xp: 210, in: { drake_hide: 3, spider_silk: 1 }, out: 1 },
  embercloth_hood:  { station: 'bench',   skill: 'crafting', level: 25, xp: 100, in: { demon_cloth: 1, spider_silk: 1 }, out: 1 },
  embercloth_skirt: { station: 'bench',   skill: 'crafting', level: 26, xp: 150, in: { demon_cloth: 2, spider_silk: 1 }, out: 1 },
  embercloth_robe:  { station: 'bench',   skill: 'crafting', level: 27, xp: 200, in: { demon_cloth: 3, spider_silk: 1 }, out: 1 },
  imp_pouch:        { station: 'obelisk', skill: 'summoning', level: 28, xp: 85, in: { demon_horn: 1, ember_rune: 1, summon_reagent: 1 }, out: 1 },
};
export const recipesAt = (station) => Object.entries(RECIPES).filter(([, r]) => r.station === station);

export const GEAR_SLOTS = ['head', 'body', 'legs', 'cape', 'weapon'];

// ---------- runecrafting ----------
// Using an altar binds every rune essence in the bag into that altar's runes at once.
// xp is per essence. Runes stack without limit.
export const BIND_STACK = 50;   // runecrafting: essence bound per game tick
export const ALTARS = {
  verdant: { name: 'Verdant altar', level: 1,  xp: 5,  rune: 'leaf_rune' },
  stone:   { name: 'Stone altar',   level: 10, xp: 8,  rune: 'earth_rune' },
  tide:    { name: 'Tide altar',    level: 14, xp: 10, rune: 'tide_rune' },
  frost:   { name: 'Frost altar',   level: 18, xp: 12, rune: 'frost_rune' },
  ember:   { name: 'Ember altar',   level: 24, xp: 15, rune: 'ember_rune' },
};

// ---------- quests ----------
export const QUEST_FRESH = {
  key: 'fresh',
  name: 'A Fresh Start',
  giver: 'Elder Maren',
  need: { logs: 3, fish: 3, cooked: 3 },
  reward: { coins: 25, xp: { woodcutting: 50, fishing: 50, cooking: 50 } },
};
// The Cinder Door: Lamplighter Hask in Port Saltmere opens the small door in the Emberwall
// that leads to the Ember altar. Bring the things in "need" (checked in the bag when you hand them in).
export const QUEST_CINDER = {
  key: 'cinder',
  name: 'The Cinder Door',
  giver: 'Lamplighter Hask',
  need: { frost_shard: 3, pine_logs: 3 },
  reward: { coins: 80, xp: { runecrafting: 200, thieving: 60 } },
};
// Steady Aim: Fletcher Rowan in Oakwild lends you a bow. Bring down 3 boars with arrows and bring 2 hides.
export const QUEST_FLETCH = {
  key: 'fletch',
  name: 'Steady Aim',
  giver: 'Fletcher Rowan',
  kills: 3,
  need: { boar_hide: 2 },
  reward: { coins: 60, xp: { ranged: 250, crafting: 100 } },
};
// Embers of Favour: Pyrekeeper Odran in the Emberwall teaches you to feed the pyres of the old gods.
export const QUEST_PYRE = {
  key: 'pyre',
  name: 'Embers of Favour',
  giver: 'Pyrekeeper Odran',
  need: { logs: 10, oak_logs: 5 },   // offered on the pyres, counted as you burn them
  reward: { coins: 50, xp: { pyre: 200 }, blessSecs: 600 },
};
export function freshDone(q) {
  return q && q.stage === 1 && q.logs >= 3 && q.fish >= 3 && q.cooked >= 3 && q.banked;
}

// ---------- combat ----------
// You swing once a second. Health comes back slowly on its own; cooked fish heals at once.
export const ATTACK_TICKS = 5;
export const REGEN_TICKS = 50;              // 1 health every 10 seconds
// Defense sets most of your health; each Health level past 1 adds one more (10 at level 1, up to 97 at 30 and 30).
export const maxHpFor = (defenseLevel, healthLevel = 1) => 8 + defenseLevel * 2 + (healthLevel - 1);
export const FOOD = { minnow: 3, perch: 6, pike: 9, cooked_meat: 5, bread: 4 };
// Worn gear bonuses. acc: easier to hit, str: harder hits, def: harder to be hit.
// racc/rstr: the same for arrows. sneak: aggressive monsters notice you that many tiles later,
// and your first arrow at a monster that hasn't noticed you is a sure, heavy hit.
export const GEAR_STATS = {
  hunter_hood: { def: 1, racc: 2 },
  hunter_jerkin: { def: 2, racc: 3 },
  hunter_chaps: { def: 1, racc: 2 },
  nightstalker_hood: { def: 2, racc: 3, sneak: 1 },
  nightstalker_jerkin: { def: 4, racc: 4, rstr: 1 },
  nightstalker_chaps: { def: 3, racc: 3 },
  shadowscale_hood: { def: 3, racc: 5, sneak: 1 },
  shadowscale_jerkin: { def: 6, racc: 6, rstr: 2 },
  shadowscale_chaps: { def: 4, racc: 5, rstr: 1 },
  duskfeather_cloak: { def: 1, racc: 3, sneak: 2 },
  copper_sword: { acc: 4, str: 2 },
  copper_helmet: { def: 2 },
  copper_platebody: { def: 5 },
  copper_platelegs: { def: 3 },
  frost_sword: { acc: 9, str: 5 },
  frost_helmet: { def: 4 },
  frost_platebody: { def: 10 },
  frost_platelegs: { def: 6 },
  rimecrest_helm: { def: 6, acc: 3 },
  // Stage 7: ember-steel plate, drakehide leathers and embercloth robes.
  // macc/mdmg: easier to land a spell, and a bigger biggest spell hit.
  ember_sword: { acc: 13, str: 8 },
  ember_helmet: { def: 6 },
  ember_platebody: { def: 14 },
  ember_platelegs: { def: 9 },
  drake_hood: { def: 4, racc: 7, sneak: 1 },
  drake_jerkin: { def: 8, racc: 8, rstr: 3 },
  drake_chaps: { def: 6, racc: 7, rstr: 2 },
  embercloth_hood: { def: 2, macc: 5, mdmg: 1 },
  embercloth_robe: { def: 4, macc: 8, mdmg: 2 },
  embercloth_skirt: { def: 3, macc: 6, mdmg: 1 },
};
export function gearStats(gear) {
  const t = { acc: 0, str: 0, def: 0, racc: 0, rstr: 0, sneak: 0, macc: 0, mdmg: 0, gather: 0, accPct: 0, fireCut: 0 };
  for (const id of Object.values(gear || {})) {
    const s = GEAR_STATS[id];
    if (s) for (const k in t) t[k] += s[k] || 0;
  }
  return t;
}
export const maxHitFor = (offense, str) => 1 + Math.floor((offense + str * 4) / 8);
// Chance an attack lands, from the attacker's accuracy against the defender's defence.
export const hitChance = (att, def) => Math.max(0.1, Math.min(0.95, 0.55 + (att - def) * 0.03));
export const XP_PER_DAMAGE = { offense: 4, defense: 2 };
// Health: XP for every point of damage you deal (any style) or take from a hit: half of what Offense gets.
export const HEALTH_XP_PER_DAMAGE = XP_PER_DAMAGE.offense / 2;
// Combat level: one number for every fighting skill. Defense and Health count a quarter each, your best attack
// style (Offense, Ranged or Magic) four tenths, Summoning a tenth: 1 when new, 30 with them all at 30.
export function combatLevel(xp) {
  const L = (k) => levelFor((xp && xp[k]) || 0);
  return Math.max(1, Math.floor((L('defense') + L('health')) * 0.25 + Math.max(L('offense'), L('ranged'), L('magic')) * 0.4 + L('summoning') * 0.1));
}
// Aggressive monsters leave you alone once your combat level is more than this far above theirs
// (bosses never do). They still fight back if you attack them.
export const AGGRO_GAP = 8;
export const ignoresYou = (M, cb) => !M.boss && cb > M.level + AGGRO_GAP;
// Areas where a kind of monster that is aggressive elsewhere only fights back (and calls no packmates):
// Oakwild's grey wolves leave you be unless you attack them first.
export const CALM_IN = { oakwild: ['wolf'] };
export const calmIn = (type, zone) => !!CALM_IN[zone]?.includes(type);
// Special attack: the orb fills with each hit you land and fires on its own at 100%:
// a sure hit for one and a half times your best damage.
export const SPEC_PER_HIT = 20;

// level: shown to players. att/def/max: accuracy, defence, biggest hit. speed: ticks between attacks.
// aggro: tiles away it notices you and attacks first (0 = only fights back). roam: tiles from home it wanders.
// drops: chance and amount (a number or [min, max]). respawn: seconds.
// perch: never moves (out on the water or up a ledge), so only arrows and spells reach it.
// reach: attacks from that many tiles away. weak: 'ranged' means arrows land far more easily.
export const MONSTERS = {
  slime: { name: 'Slime', level: 2, hp: 6, att: 1, def: 1, max: 1, speed: 6, aggro: 0, roam: 3, respawn: 15,
    drops: [{ id: 'slime_gel', chance: 1, n: 1 }, { id: 'coins', chance: 0.5, n: [1, 6] }] },
  spider: { name: 'Cave spider', level: 7, hp: 16, att: 6, def: 5, max: 2, speed: 6, aggro: 3, roam: 3, respawn: 25,
    drops: [{ id: 'spider_silk', chance: 1, n: 1 }, { id: 'coins', chance: 0.6, n: [3, 12] }] },
  boar: { name: 'Wild boar', level: 12, hp: 26, att: 10, def: 9, max: 3, speed: 6, aggro: 0, roam: 4, respawn: 25,
    drops: [{ id: 'boar_hide', chance: 1, n: 1 }, { id: 'raw_meat', chance: 0.8, n: 1 }, { id: 'coins', chance: 0.6, n: [6, 16] }] },
  wolf: { name: 'Grey wolf', level: 16, hp: 32, att: 14, def: 12, max: 4, speed: 5, aggro: 4, roam: 4, respawn: 30,
    drops: [{ id: 'wolf_pelt', chance: 1, n: 1 }, { id: 'raw_meat', chance: 0.5, n: 1 }, { id: 'coins', chance: 0.6, n: [8, 20] }] },
  ice_spirit: { name: 'Ice spirit', level: 22, hp: 40, att: 19, def: 17, max: 5, speed: 6, aggro: 3, roam: 3, respawn: 30,
    drops: [{ id: 'frost_shard', chance: 1, n: 1 }, { id: 'coins', chance: 0.7, n: [12, 30] }] },
  frost_giant: { name: 'Frost giant', level: 30, hp: 120, att: 26, def: 24, max: 8, speed: 8, aggro: 4, roam: 2, respawn: 180,
    drops: [{ id: 'coins', chance: 1, n: [40, 90] }, { id: 'frost_ore', chance: 1, n: 3 }, { id: 'frost_shard', chance: 1, n: 2 },
      { id: 'rimecrest_helm', chance: 0.08, n: 1 }] },
  reef_serpent: { name: 'Reef serpent', level: 18, hp: 36, att: 16, def: 14, max: 4, speed: 7, aggro: 0, roam: 0, respawn: 40,
    perch: true, reach: 5,
    drops: [{ id: 'serpent_scale', chance: 1, n: 1 }, { id: 'raw_pike', chance: 0.5, n: 1 }, { id: 'coins', chance: 0.7, n: [10, 26] }] },
  frost_harpy: { name: 'Frost harpy', level: 20, hp: 30, att: 18, def: 30, max: 4, speed: 5, aggro: 4, roam: 4, respawn: 30,
    weak: 'ranged',
    drops: [{ id: 'harpy_feather', chance: 1, n: 1 }, { id: 'coins', chance: 0.7, n: [10, 24] }] },
  // Stage 7: the Ashen Reach. Hounds roam the south, drakes the middle, demons the deep north.
  ash_hound: { name: 'Ash hound', level: 20, hp: 38, att: 18, def: 15, max: 5, speed: 5, aggro: 4, roam: 4, respawn: 30,
    drops: [{ id: 'raw_meat', chance: 0.6, n: 1 }, { id: 'coins', chance: 0.7, n: [10, 26] }] },
  drake: { name: 'Ash drake', level: 26, hp: 60, att: 23, def: 21, max: 7, speed: 6, aggro: 3, roam: 3, respawn: 45,
    drops: [{ id: 'drake_hide', chance: 1, n: 1 }, { id: 'coins', chance: 0.8, n: [16, 40] }] },
  fire_demon: { name: 'Fire demon', level: 28, hp: 70, att: 26, def: 34, max: 8, speed: 6, aggro: 4, roam: 3, respawn: 50,
    weak: 'ranged',
    drops: [{ id: 'demon_cloth', chance: 1, n: 1 }, { id: 'demon_horn', chance: 0.15, n: 1 }, { id: 'ember_rune', chance: 0.5, n: [2, 6] },
      { id: 'coins', chance: 0.8, n: [20, 50] }] },
};
// What a monster's defence counts as against an attack style it is weak to.
export const WEAK_DEF = 0.4;

// ---------- archery ----------
// Wield a bow and keep arrows in your bag: you shoot from "range" tiles away, one arrow a shot.
// The best arrows your Ranged level allows go first. About half the arrows you shoot at a monster
// are gathered back up when it falls.
export const BOWS = {
  oak_shortbow:   { range: 5, acc: 4,  str: 1 },
  willow_recurve: { range: 6, acc: 9,  str: 3 },
  pine_longbow:   { range: 7, acc: 15, str: 5 },
  ashwood_bow:    { range: 7, acc: 20, str: 7 },
};
export const ARROWS = {
  ember_arrows:  { level: 25, str: 6, col: '#ff7a30' },
  frost_arrows:  { level: 15, str: 4, col: '#9ad4ff' },
  copper_arrows: { level: 1,  str: 2, col: '#d07a36' },
};
export const RANGED_XP_PER_DAMAGE = 4;
export const ARROW_RECOVER = 0.5;
export const rangedMaxHit = (ranged, str) => 1 + Math.floor((ranged + str * 4) / 8);

// ---------- pyre offering ----------
// Feed logs to a pyre of the old gods. Each log gives Pyre Offering XP and adds time to that god's
// blessing (up to BLESS_MAX seconds). The blessing's strength is the best wood burned while it lasts.
// Aunra of the Hearth grants wisdom: more XP in every other skill.
// Vell of the Wind grants swiftness: a chance for each action (a swing, a chop, a cast) to come a beat sooner.
export const PYRE_TICKS = 4;
export const BLESS_MAX = 1800;
export const PYRE_WOOD = {
  ashwood_logs: { level: 28, xp: 60, secs: 75, tier: 5 },
  pine_logs:   { level: 24, xp: 45, secs: 60, tier: 4 },
  willow_logs: { level: 16, xp: 28, secs: 45, tier: 3 },
  oak_logs:    { level: 8,  xp: 16, secs: 30, tier: 2 },
  logs:        { level: 1,  xp: 8,  secs: 20, tier: 1 },
};
export const WOOD_TIER = ['', 'plain', 'oak', 'willow', 'pine', 'ashwood'];
export const GODS = {
  aunra: { name: 'Aunra of the Hearth', gift: 'wisdom', xp: [0, 0.05, 0.1, 0.15, 0.2, 0.25] },
  vell:  { name: 'Vell of the Wind', gift: 'swiftness', haste: [0, 0.15, 0.25, 0.35, 0.5, 0.6] },
};
export function blessText(b) {
  if (!b || !GODS[b.god]) return '';
  const G = GODS[b.god];
  return G.xp ? `+${Math.round(G.xp[b.tier] * 100)}% XP in other skills` : `${Math.round(G.haste[b.tier] * 100)}% chance of quicker actions`;
}
export const totalLevel = (xp) => SKILLS.reduce((t, [k]) => t + levelFor((xp && xp[k]) || 0), 0);

// ---------- summoning ----------
// Use a pouch to call a creature that fights beside you for SUMMON_SECONDS. It attacks whatever you attack.
// att: accuracy, max: biggest hit, every: ticks between its attacks.
export const SUMMON_SECONDS = 180;
export const SUMMON_XP_PER_DAMAGE = 2;
export const SUMMONS = {
  sprite: { name: 'Moss sprite', level: 1,  att: 8,  max: 2, every: 6 },
  wolf:   { name: 'Wolf pup',    level: 10, att: 16, max: 4, every: 5 },
  wisp:   { name: 'Frost wisp',  level: 20, att: 24, max: 6, every: 5 },
  // vs: damage multiplier against particular monsters
  imp:    { name: 'Ember imp',   level: 28, att: 32, max: 10, every: 5, vs: { cinder_wyrm: 1.5 } },
};

// ---------- thieving ----------
// Pickpocket people in Port Saltmere for coins, or take goods from market stalls.
// Getting caught stuns you for STUN_SECONDS and stings a little (never enough to kill you).
export const STUN_SECONDS = 4;
export const THIEVE = {
  sailor:        { name: 'Sailor',         level: 1,  xp: 8,  coins: [2, 8] },
  merchant:      { name: 'Merchant',       level: 10, xp: 18, coins: [8, 20] },
  harbourmaster: { name: 'Harbourmaster',  level: 20, xp: 32, coins: [20, 45] },
  bakery:        { name: 'Bakery stall',   level: 5,  xp: 12, item: 'bread',    regrow: 6 },
  fishstall:     { name: 'Fish stall',     level: 15, xp: 24, item: 'raw_pike', regrow: 10 },
};
export const thieveChance = (level, req) => Math.min(0.95, 0.65 + 0.025 * (level - req));

// ---------- magic ----------
// Pick a spell in the Spells tab, then attack as usual: you cast from up to SPELL_RANGE tiles away,
// using up the runes each cast. With no spell picked (or no runes left) you fight with your weapon.
export const SPELL_RANGE = 5;
export const SPELLS = {
  leaf_strike: { name: 'Leaf strike', level: 1,  runes: { leaf_rune: 1 }, max: 3, col: '#7ad050' },
  earth_blast: { name: 'Earth blast', level: 10, runes: { earth_rune: 1, leaf_rune: 1 }, max: 6, col: '#c89a58' },
  tide_wave:   { name: 'Tide wave',   level: 14, runes: { tide_rune: 1, leaf_rune: 1 }, max: 7, col: '#4ab0e8' },
  frost_bolt:  { name: 'Frost bolt',  level: 18, runes: { frost_rune: 1, earth_rune: 1 }, max: 9, col: '#9ad4ff' },
  ember_burst: { name: 'Ember burst', level: 24, runes: { ember_rune: 1, frost_rune: 1 }, max: 12, col: '#ff7a30' },
};
export const MAGIC_XP_PER_DAMAGE = 4;
export const hasRunes = (bag, sp) => Object.entries(sp.runes).every(([id, n]) => countItem(bag, id) >= n);

// What a death costs in each area (the design doc's rules). gentle: nothing lost.
// medium: your bag drops where you fell and waits 5 minutes for you; worn gear stays on.
export const DEATH = { hearthvale: 'gentle', copperdeep: 'medium', oakwild: 'medium', saltmere: 'medium', emberwall: 'medium', frostspire: 'medium',
  ashen: 'harsh', lair: 'harsh' };   // stage 7: bag AND worn gear drop in a pile (server/pvp.js)
export const GRAVE_SECONDS = 300;

// ---------- stage 7: Embers of the Wyrm (the quest line and the Cinder Wyrm) ----------
// Captain Isolde Brack on the Saltmere docks tells of a wyrm asleep under the Ashen Reach.
// 1. Pickpocket the noble in the plaza for the old map (Thieving 18).
// 2. Smith a frost-iron ward at an anvil (Smithing 15, and Runecrafting 18 to bind the frost runes into it).
//    Carried in the bag it halves the wyrm's fire.
// 3. Three seals in the Ashen Reach: from a drake, a fire demon and a locked ruin chest.
// 4. The seals open the crater door at the top of the Reach. Behind it sleeps the Cinder Wyrm.
export const QUEST_WYRM = {
  key: 'wyrm',
  name: 'Embers of the Wyrm',
  giver: 'Captain Isolde Brack',
  seals: ['seal_drake', 'seal_demon', 'seal_chest'],
  reward: { coins: 400, xp: { offense: 800, defense: 800, thieving: 300, smithing: 300 } },
};
Object.assign(ITEMS, {
  wyrm_map:    { name: 'Old wyrm map', stack: 1 },
  frost_ward:  { name: 'Frost-iron ward', stack: 1 },
  seal_drake:  { name: 'Drake seal', stack: 1 },
  seal_demon:  { name: 'Demon seal', stack: 1 },
  seal_chest:  { name: 'Ruin seal', stack: 1 },
  wyrmscale_blade: { name: 'Wyrmscale blade', stack: 1, slot: 'weapon', need: ['offense', 27] },
  wyrmscale_helm:  { name: 'Wyrmscale helm', stack: 1, slot: 'head', need: ['defense', 27] },
  wyrm_scale:  { name: 'Cinder wyrm scale' },
  wyrm_heart:  { name: 'Smouldering wyrm heart', stack: 1 },
});
Object.assign(VALUE, {
  wyrm_map: 0, frost_ward: 300, seal_drake: 0, seal_demon: 0, seal_chest: 0,
  wyrmscale_blade: 2400, wyrmscale_helm: 2000, wyrm_scale: 150, wyrm_heart: 5000,
});
Object.assign(GEAR_STATS, {
  wyrmscale_blade: { acc: 14, str: 9 },
  wyrmscale_helm: { def: 9, acc: 2, str: 1 },
});
// need: a second skill level the recipe asks for (the ward binds frost runes into the iron)
Object.assign(RECIPES, {
  frost_ward: { station: 'anvil', skill: 'smithing', level: 15, xp: 120, need: ['runecrafting', 18], in: { frost_bar: 2, frost_rune: 10 }, out: 1 },
});
// The noble in the Saltmere plaza: rich pockets, and while the quest asks for it, the old map.
Object.assign(THIEVE, {
  noble: { name: 'Noble', level: 18, xp: 36, coins: [25, 55] },
});
// The ward halves fire damage while it is in your bag.
export const WARD_CUT = 0.5;
// Locked ruin chests in the Ashen Reach: Thieving 25 to pick the lock; they refill after "regrow" seconds.
export const RUIN_CHEST = {
  level: 25, xp: 60, regrow: 120,
  loot: [
    { id: 'coins', chance: 1, n: [40, 110] },
    { id: 'ember_ore', chance: 0.6, n: [1, 3] },
    { id: 'ember_rune', chance: 0.5, n: [5, 15] },
    { id: 'frost_bar', chance: 0.25, n: 1 },
    { id: 'wyrm_scale', chance: 0.05, n: 1 },
  ],
};
// The Cinder Wyrm and the whelps it calls. Phases: below 66% health it breathes fire on everyone near it,
// below 33% it calls ember whelps and slams the ground. Frost bolts burn it badly; its own fire does nothing to it.
// boss: big monster rules (doesn't heal while anyone still fights it). fire: its hits are fire (the ward cuts them).
Object.assign(MONSTERS, {
  cinder_wyrm: { name: 'Cinder Wyrm', level: 42, hp: 700, att: 34, def: 36, max: 11, speed: 6, aggro: 6, roam: 3, respawn: 240,
    boss: true, fire: true, frostWeak: true,
    drops: [{ id: 'coins', chance: 1, n: [300, 600] }, { id: 'ember_rune', chance: 1, n: [20, 40] }, { id: 'wyrm_scale', chance: 1, n: [1, 3] }] },
  ember_whelp: { name: 'Ember whelp', level: 22, hp: 28, att: 20, def: 16, max: 4, speed: 5, aggro: 8, roam: 8, respawn: 99999,
    fire: true,
    drops: [{ id: 'coins', chance: 0.8, n: [5, 20] }] },
});
export const WYRM = {
  breath: { range: 4, dmg: [8, 16], every: [0, 0, 7, 5] },   // seconds between breaths in each phase (phase 2 and 3)
  slam: { dmg: [4, 9], every: 8 },                            // phase 3: hits everyone next to it (not fire)
  whelps: 2,
  // Rolled for everyone near the wyrm when it falls
  uniques: [
    { id: 'wyrmscale_blade', chance: 0.1 },
    { id: 'wyrmscale_helm', chance: 0.1 },
    { id: 'wyrm_heart', chance: 0.02 },
  ],
  frostBonus: 1.5,   // frost bolt damage against it (the ember imp's bonus lives in SUMMONS.imp.vs)
};

// ---------- stage 8: together, and past level 30 ----------
// The Deeps under Copperdeep: glowcaps, deep crystal, gloam crawlers, stone sentinels and the Gloam Warden.
Object.assign(ITEMS, {
  glowcap:      { name: 'Glowcap' },
  glowcap_stew: { name: 'Glowcap stew' },
  deep_crystal: { name: 'Deep crystal' },
  // Charms: worn in the charm slot, each with one small perk (see GEAR_STATS: gather, accPct, fireCut)
  charm_root:   { name: 'Rootsong charm', stack: 1, slot: 'charm' },
  charm_keen:   { name: 'Keeneye charm', stack: 1, slot: 'charm' },
  charm_cinder: { name: 'Cinderguard charm', stack: 1, slot: 'charm' },
});
GEAR_SLOTS.push('charm');
Object.assign(VALUE, { glowcap: 12, glowcap_stew: 40, deep_crystal: 90, charm_root: 1500, charm_keen: 1500, charm_cinder: 1500 });
Object.assign(GEAR_STATS, {
  charm_root: { gather: 0.06 },    // +6% chance on every gathering roll
  charm_keen: { accPct: 0.05 },    // +5% chance to hit, with any weapon or spell
  charm_cinder: { fireCut: 0.3 },  // 30% less fire damage
});
Object.assign(COOKING, { glowcap: { out: 'glowcap_stew', level: 24, xp: 30, safe: 34 } });
Object.assign(FOOD, { glowcap_stew: 12 });
Object.assign(ROCKS, { deepcrystal: { name: 'Deep crystal', level: 28, xp: 42, item: 'deep_crystal', min: 6, fall: 0.05, regrow: 80 } });
// Glowcap clusters: click to pick a handful; the cluster grows back after "regrow" seconds.
export const GLOWCAP = { n: [2, 4], xp: 6, regrow: 45 };
Object.assign(MONSTERS, {
  gloam_crawler: { name: 'Gloam crawler', level: 30, hp: 72, att: 27, def: 26, max: 7, speed: 5, aggro: 4, roam: 4, respawn: 40,
    drops: [{ id: 'glowcap', chance: 0.6, n: [1, 2] }, { id: 'deep_crystal', chance: 0.1, n: 1 }, { id: 'coins', chance: 0.8, n: [18, 44] }] },
  stone_sentinel: { name: 'Stone sentinel', level: 34, hp: 110, att: 30, def: 38, max: 9, speed: 7, aggro: 3, roam: 2, respawn: 60,
    drops: [{ id: 'deep_crystal', chance: 1, n: 1 }, { id: 'earth_rune', chance: 0.6, n: [8, 20] }, { id: 'coins', chance: 0.9, n: [24, 60] }] },
  gloam_warden: { name: 'Gloam Warden', level: 38, hp: 520, att: 34, def: 34, max: 10, speed: 6, aggro: 5, roam: 3, respawn: 180,
    boss: true,
    drops: [{ id: 'coins', chance: 1, n: [200, 420] }, { id: 'deep_crystal', chance: 1, n: [2, 4] }, { id: 'glowcap', chance: 1, n: [3, 6] }] },
});
DEATH.deeps1 = DEATH.deeps2 = DEATH.deeps3 = 'medium';
// The Gloam Warden: every few seconds a pulse of dark hits everyone near it; under half health it pulses
// faster and calls a stone sentinel's worth of shards down on whoever stands furthest away.
export const WARDEN = {
  pulse: { range: 3, dmg: [4, 9], every: [0, 6, 4] },   // seconds between pulses in phase 1 and 2
  shards: { dmg: [6, 12], every: 7 },                   // phase 2: the player furthest away (within 8 tiles)
  charms: ['charm_root', 'charm_keen', 'charm_cinder'],
  charmChance: 0.25,                                     // rolled for everyone near it when it falls
};

// ---------- the Hearth Board: daily jobs, Hearth tokens and cosmetics ----------
// Each day every player gets 3 jobs, picked to suit their levels. A job is either "get" (gather, cook
// or make that many of an item) or "kill" (defeat that many of a monster). skill: the level that
// decides whether it is offered ('combat' is the best of Offense, Ranged and Magic).
export const JOBS = [
  { kind: 'get', key: 'logs', skill: 'woodcutting', level: 1, n: [15, 25], verb: 'Chop' },
  { kind: 'get', key: 'oak_logs', skill: 'woodcutting', level: 10, n: [15, 25], verb: 'Chop' },
  { kind: 'get', key: 'willow_logs', skill: 'woodcutting', level: 20, n: [12, 20], verb: 'Chop' },
  { kind: 'get', key: 'ashwood_logs', skill: 'woodcutting', level: 25, n: [10, 16], verb: 'Chop' },
  { kind: 'get', key: 'copper_ore', skill: 'mining', level: 1, n: [15, 25], verb: 'Mine' },
  { kind: 'get', key: 'frost_ore', skill: 'mining', level: 20, n: [10, 16], verb: 'Mine' },
  { kind: 'get', key: 'ember_ore', skill: 'mining', level: 25, n: [10, 15], verb: 'Mine' },
  { kind: 'get', key: 'deep_crystal', skill: 'mining', level: 28, n: [6, 10], verb: 'Mine' },
  { kind: 'get', key: 'raw_minnow', skill: 'fishing', level: 1, n: [15, 25], verb: 'Catch' },
  { kind: 'get', key: 'raw_perch', skill: 'fishing', level: 10, n: [15, 22], verb: 'Catch' },
  { kind: 'get', key: 'raw_pike', skill: 'fishing', level: 20, n: [12, 20], verb: 'Catch' },
  { kind: 'get', key: 'minnow', skill: 'cooking', level: 1, n: [15, 25], verb: 'Cook' },
  { kind: 'get', key: 'perch', skill: 'cooking', level: 10, n: [15, 22], verb: 'Cook' },
  { kind: 'get', key: 'pike', skill: 'cooking', level: 20, n: [15, 20], verb: 'Cook' },
  { kind: 'get', key: 'glowcap_stew', skill: 'cooking', level: 24, n: [8, 12], verb: 'Cook' },
  { kind: 'get', key: 'copper_bar', skill: 'smithing', level: 1, n: [10, 20], verb: 'Smelt' },
  { kind: 'get', key: 'frost_bar', skill: 'smithing', level: 20, n: [8, 14], verb: 'Smelt' },
  { kind: 'get', key: 'ember_bar', skill: 'smithing', level: 25, n: [8, 12], verb: 'Smelt' },
  { kind: 'get', key: 'glowcap', skill: 'combat', level: 24, n: [12, 20], verb: 'Pick' },
  { kind: 'kill', key: 'slime', skill: 'combat', level: 1, n: [6, 10] },
  { kind: 'kill', key: 'spider', skill: 'combat', level: 5, n: [5, 8] },
  { kind: 'kill', key: 'boar', skill: 'combat', level: 10, n: [5, 8] },
  { kind: 'kill', key: 'wolf', skill: 'combat', level: 14, n: [5, 8] },
  { kind: 'kill', key: 'ice_spirit', skill: 'combat', level: 20, n: [5, 8] },
  { kind: 'kill', key: 'ash_hound', skill: 'combat', level: 18, n: [5, 8] },
  { kind: 'kill', key: 'drake', skill: 'combat', level: 24, n: [4, 6] },
  { kind: 'kill', key: 'fire_demon', skill: 'combat', level: 26, n: [4, 6] },
  { kind: 'kill', key: 'gloam_crawler', skill: 'combat', level: 28, n: [4, 6] },
  { kind: 'kill', key: 'stone_sentinel', skill: 'combat', level: 30, n: [3, 5] },
];
export const JOBS_PER_DAY = 3;
export const JOB_ALL_BONUS = 2;   // extra tokens for finishing all three in a day
// What a job pays: coins and Hearth tokens, both growing with its level
export const jobPay = (j) => ({ coins: 30 + j.level * 8, tokens: 1 + Math.floor(j.level / 10) });
export const jobText = (j) => j.kind === 'kill'
  ? `Defeat ${j.n} ${MONSTERS[j.key].name.toLowerCase()}${j.n > 1 ? 's' : ''}`
  : `${j.verb} ${j.n} ${ITEMS[j.key].name.toLowerCase()}`;
// Cosmetics bought with Hearth tokens. dye: tints your armour (or tunic). title: shown over your name.
// follower: a small creature that trots after you (it doesn't fight).
export const COSMETICS = {
  dye_crimson:  { kind: 'dye', name: 'Crimson dye', cost: 5, col: ['#5a1418', '#8e2228', '#c43a3a'] },
  dye_forest:   { kind: 'dye', name: 'Forest dye', cost: 5, col: ['#16341c', '#265a2c', '#3e8a44'] },
  dye_midnight: { kind: 'dye', name: 'Midnight dye', cost: 5, col: ['#141432', '#242a5a', '#3e4a8e'] },
  dye_saffron:  { kind: 'dye', name: 'Saffron dye', cost: 7, col: ['#6a4a08', '#b8901a', '#f0c840'] },
  dye_frost:    { kind: 'dye', name: 'Frost dye', cost: 7, col: ['#3a6a98', '#8ac0e8', '#e0f4ff'] },
  title_steady: { kind: 'title', name: 'the Steadfast', cost: 4 },
  title_friend: { kind: 'title', name: 'Hearthfriend', cost: 4 },
  title_lamp:   { kind: 'title', name: 'Lantern-bearer', cost: 8 },
  title_delver: { kind: 'title', name: 'Deepdelver', cost: 12 },
  fol_fox:      { kind: 'follower', name: 'Ember fox kit', cost: 15 },
  fol_toad:     { kind: 'follower', name: 'Moss toad', cost: 12 },
  fol_moth:     { kind: 'follower', name: 'Glow moth', cost: 15 },
};

// Dyes colour helmets, body and leg armour that players can make. Rare pieces that only drop (the Rimecrest
// helm, the Wyrmscale helm, the Overlord's crown) have no recipe, and always keep their own colours.
export const dyeable = (id) => Object.hasOwn(RECIPES, id);

// ---------- mastery past level 30 ----------
// XP keeps counting after 30. Reaching 30 in a skill unlocks a title; every further 50,000 XP is a star.
export const MASTERY_STAR_XP = 50000;
export const masteryStars = (xp) => (xp >= XP_TABLE[MAX_LEVEL] ? Math.floor((xp - XP_TABLE[MAX_LEVEL]) / MASTERY_STAR_XP) : 0);
export const MASTERY_TITLES = {
  woodcutting: 'Timberwright', mining: 'Stonebreaker', fishing: 'Tidecaller', thieving: 'Shadowpalm',
  cooking: 'Hearthcook', smithing: 'Anvilheart', crafting: 'Fineweaver', runecrafting: 'Runebinder', pyre: 'Flamekeeper',
  offense: 'Bladesworn', defense: 'Ironhide', ranged: 'Farshot', magic: 'Spellwright', summoning: 'Beastcaller', health: 'Lifeblood',
};
// The name of any title id: a bought one, or "m_<skill>" for a mastery title
export const titleName = (id) => (id && id.startsWith('m_') ? MASTERY_TITLES[id.slice(2)] : COSMETICS[id]?.name) || '';

// ---------- the Gelmire slimes and the Howlwood wolves (shared/creatures.js, docs-creature-system.md) ----------
// Every slime is built from an element and a tier; elites and golden slimes are rolled on respawn.
Object.assign(MONSTERS.slime, { family: 'slime' });
Object.assign(MONSTERS.wolf, { family: 'wolf', pack: true, abil: ['pack'] });
Object.assign(MONSTERS, MONSTERS_MORE);
Object.assign(ITEMS, {
  prism_gel:      { name: 'Prism gel' },
  prism_staff:    { name: 'Prismatic slime staff', stack: 1, slot: 'weapon', need: ['magic', 20] },
  overlord_crown: { name: "Overlord's crown", stack: 1, slot: 'head', need: ['magic', 25] },
  wolf_fang:      { name: 'Wolf fang' },
  alpha_pelt:     { name: 'Alpha pelt' },
  alpha_cloak:    { name: 'Alpha cloak', stack: 1, slot: 'cape', need: ['offense', 22] },
});
Object.assign(VALUE, { prism_gel: 120, prism_staff: 900, overlord_crown: 2500, wolf_fang: 35, alpha_pelt: 400, alpha_cloak: 1200 });
Object.assign(GEAR_STATS, {
  prism_staff: { macc: 6, mdmg: 2, acc: 3, str: 1 },
  overlord_crown: { def: 5, macc: 6, mdmg: 1 },
  alpha_cloak: { def: 3, acc: 3, str: 2 },
});
Object.assign(RECIPES, {
  prism_staff: { station: 'bench', skill: 'crafting', level: 20, xp: 150, in: { prism_gel: 5, slime_gel: 10, willow_logs: 2 }, out: 1 },
  alpha_cloak: { station: 'bench', skill: 'crafting', level: 24, xp: 180, in: { alpha_pelt: 1, wolf_fang: 4 }, out: 1 },
});
DEATH.gelmire = 'medium';
DEATH.howlwood = 'medium';

// ---------- tools you can wear ----------
// Axes, pickaxes and fishing rods have their own gear slots, so carrying them costs no bag space.
// A tool works the same from the bag or from its slot (toolsOf gathers both).
export const TOOL_SLOTS = ['axe', 'pick', 'rod'];
GEAR_SLOTS.push(...TOOL_SLOTS);
for (const it of Object.values(ITEMS)) if (it.tool && TOOL_SLOTS.includes(it.tool)) it.slot = it.tool;
export const toolsOf = (p) => [...(p.bag || []), ...TOOL_SLOTS.map((s) => (p.gear?.[s] ? { id: p.gear[s], n: 1 } : null))];
export const TOOL_SKILL = { axe: 'woodcutting', pick: 'mining', rod: 'fishing' };

// ---------- categories for the anvil and crafting bench windows ----------
export const MAKE_CATS = [['parts', 'Parts'], ['tools', 'Tools'], ['weapons', 'Weapons'], ['ammo', 'Arrows'], ['armour', 'Armour'], ['capes', 'Capes'], ['quest', 'Quest']];
export function recipeCategory(id) {
  const it = ITEMS[id], r = RECIPES[id];
  if (r?.need || VALUE[id] === 0 || id === 'frost_ward') return 'quest';
  if (it.tool) return 'tools';
  if (it.slot === 'weapon') return 'weapons';
  if (it.slot === 'cape') return 'capes';
  if (['head', 'body', 'legs', 'charm'].includes(it.slot)) return 'armour';
  if (ARROWS[id] || id.endsWith('_arrowtips')) return 'ammo';
  return 'parts';
}

// ---------- what things are worth: by how hard they are to come by ----------
// Every item gets a rarity and a worth worked out from where it comes from, so new items price themselves:
//  - gathered things: by the level needed (common)
//  - drops: by the monster's level and how often it drops (per kill); a boss, an elite or a golden
//    slime makes a drop rarer still. Worn things that only drop are worth double.
//  - made things (smelted, cooked, crafted, runes): their materials plus a little for the work
// The easiest way to get something sets its rarity and worth. Starter goods the shops stock, quest
// items and things with no source above (charms, wyrm gear) keep the hand-set worth from VALUE.
export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary'];
export const RARITY = {};
{
  const lvBase = (L) => 3 + 1.2 * L + 0.08 * L * L;
  const MULT = [1, 2, 5, 12, 30];
  const avgN = (n) => (Array.isArray(n) ? (n[0] + n[1]) / 2 : n ?? 1);
  const tierOf = (e) => (e >= 0.5 ? 0 : e >= 0.15 ? 1 : e >= 0.04 ? 2 : e >= 0.01 ? 3 : 4);
  const worth = {};
  const put = (id, x, t) => {
    if (!ITEMS[id]) return;
    x = Math.max(1, Math.round(x));
    if (worth[id] == null || x < worth[id]) { worth[id] = x; RARITY[id] = t; }
  };
  for (const t of Object.values(TREES)) put(t.item, lvBase(t.level), 0);
  for (const r of Object.values(ROCKS)) put(r.item, r.item === 'rune_essence' ? 2 : lvBase(r.level), 0);
  for (const f of FISH) put(f.item, lvBase(f.level), 0);
  for (const M of Object.values(MONSTERS)) {
    const bump = (M.boss ? 1 : 0) + (M.base ? 1 : 0) + (M.flee ? 2 : 0);   // bosses, elites and the golden slime are rare finds
    for (const d of M.drops || []) {
      if (d.id === 'coins') continue;
      const t = Math.min(4, tierOf(d.chance * avgN(d.n)) + bump);
      put(d.id, lvBase(M.level) * MULT[t] * (ITEMS[d.id]?.slot ? 2 : 1), t);
    }
  }
  for (let pass = 0; pass < 6; pass++) {
    for (const [raw, c] of Object.entries(COOKING)) if (worth[raw]) put(c.out, worth[raw] * 1.3 + 1, RARITY[raw]);
    for (const a of Object.values(ALTARS)) put(a.rune, 3 + a.level * 0.5, 0);
    for (const [id, r] of Object.entries(RECIPES)) {
      const ks = Object.keys(r.in);
      if (ks.some((k) => worth[k] == null && VALUE[k] == null)) continue;
      const sum = ks.reduce((a, k) => a + (worth[k] ?? VALUE[k]) * r.in[k], 0);
      put(id, (sum * 1.2 + r.level * 0.5) / r.out, Math.max(...ks.map((k) => RARITY[k] ?? 0)));
    }
  }
  const keep = new Set(Object.values(SHOPS).flatMap((sh) => sh.stock));
  for (const [id, x] of Object.entries(worth)) if (!keep.has(id) && VALUE[id] !== 0) VALUE[id] = x;
  for (const id of Object.keys(ITEMS)) if (RARITY[id] == null) RARITY[id] = VALUE[id] >= 1000 ? 3 : 0;
}

// ---------- noted items ----------
// Anything that stacks only a few to a slot can be taken out of the bank as notes: one slot holds
// any number of them. A note can't be used (worn, eaten, crafted with); it is only for carrying,
// selling and listing on the market board. Bank it to turn it back into the real thing.
export const NOTE_STACK = 1_000_000;
for (const [id, it] of Object.entries({ ...ITEMS })) {
  if (id === 'coins' || it.noted || it.noTrade || VALUE[id] === 0 || stackOf(id) >= 1000) continue;
  ITEMS[id + '_note'] = { name: it.name + ' (noted)', stack: NOTE_STACK, noted: id };
  RARITY[id + '_note'] = RARITY[id];
  if (VALUE[id] != null) VALUE[id + '_note'] = VALUE[id];
}
export const notedOf = (id) => (ITEMS[id + '_note']?.noted === id ? id + '_note' : null);
export const unnote = (id) => ITEMS[id]?.noted || id;
// The form to hand n of an item over in: the real thing if it fits in one go, else notes.
export function deliverAs(bag, id, n) {
  const note = notedOf(id);
  if (!note) return id;
  if (n <= stackOf(id) && roomFor(bag, id) >= n) return id;
  return roomFor(bag, note) >= n ? note : id;
}
export const roomForAny = (bag, id) => Math.max(roomFor(bag, id), notedOf(id) ? roomFor(bag, notedOf(id)) : 0);
