// Creature families: monsters built from a template (breed x tier) instead of written out one by one.
// The slimes are the first family built this way; the wolves share the abilities, pack and boss parts.
// The design and how to add the next family: docs-creature-system.md. game.js merges MONSTERS_MORE
// into MONSTERS; server/creatures.js runs the abilities.

// ---------- abilities: names and bestiary text (the server runs them) ----------
export const ABILITIES = {
  mend:    { name: 'Mend', text: 'Every 6 seconds in a fight it heals 8% of its health.' },
  soak:    { name: 'Soak', text: 'Some hits soak you: for 4 seconds everything you do is slower.' },
  split:   { name: 'Split', text: 'When it dies it splits into two smaller water slimes.' },
  harden:  { name: 'Harden', text: 'Every 10 seconds it hardens and takes half damage for 3 seconds.' },
  quake:   { name: 'Quake', text: 'Shakes the ground: everyone beside it is dazed and bruised.' },
  pebbles: { name: 'Pebbles', text: 'Throws pebbles from up to 3 tiles away.' },
  evasive: { name: 'Evasive', text: 'Slips aside from a quarter of melee hits. Arrows find it easily.' },
  gust:    { name: 'Gust', text: 'Every 8 seconds it blows its target 2 tiles away.' },
  zephyr:  { name: 'Zephyr', text: 'Slices with wind from up to 3 tiles away.' },
  burn:    { name: 'Burn', text: 'Some hits set you burning: 1 damage a second for 3 seconds.' },
  flare:   { name: 'Flare', text: 'Every 8 seconds it flares and scorches everyone beside it.' },
  erupt:   { name: 'Erupt', text: 'When it dies it bursts and scorches everyone beside it.' },
  surge:   { name: 'Surge', text: 'Below a third of its health it attacks much faster.' },
  flee:    { name: 'Skittish', text: 'Never fights back. It runs from whoever hits it.' },
  glitter: { name: 'Glitter', text: 'Glitters away after a minute if nobody pops it.' },
  forms:   { name: 'Forms', text: 'Shifts between water, fire, earth and air. Its form sets its weakness and what its hits do.' },
  brood:   { name: 'Brood', text: 'Calls slimes of its current form to help, up to six at a time.' },
  gelwave: { name: 'Gel wave', text: 'Every 7 seconds a wave of gel hits everyone within 2 tiles.' },
  pack:    { name: 'Pack', text: 'When it picks a fight, its packmates nearby join in.' },
  maul:    { name: 'Maul', text: 'Some bites make you bleed: 1 damage a second for 3 seconds.' },
  howl:    { name: 'Howl', text: 'Howls to call grey wolves to its side.' },
};

// ---------- the slimes ----------
// col: the jelly, dark to light (six colours). spellMul: what spells do to it. tr: [tier, ability] unlocks.
export const SLIME_ELEMENTS = {
  water: { name: 'Water', off: 0, hp: 1.1, def: 1, rune: 'tide_rune',
    col: ['#0a2a5a', '#103e86', '#1c64b8', '#3a94e0', '#7cc4f8', '#d8f0ff'],
    spellMul: { leaf_strike: 1.5, earth_blast: 1.5, tide_wave: 0.5, frost_bolt: 0.5 },
    tr: [[2, 'mend'], [3, 'soak'], [4, 'split']] },
  earth: { name: 'Earth', off: 1, hp: 1.2, def: 1.3, rune: 'earth_rune',
    col: ['#2a1c0c', '#4a3216', '#6e4e24', '#987038', '#c49a5a', '#ecd29a'],
    spellMul: { ember_burst: 1.5, earth_blast: 0.5, leaf_strike: 0.5 },
    tr: [[2, 'harden'], [3, 'quake'], [4, 'pebbles']] },
  air: { name: 'Air', off: 2, hp: 0.8, def: 0.9, rune: 'leaf_rune', weak: 'ranged', fast: true,
    col: ['#3a4a5e', '#5e7890', '#8cacc4', '#bcd8ea', '#e2f2fa', '#ffffff'],
    spellMul: {},
    tr: [[1, 'evasive'], [3, 'gust'], [4, 'zephyr']] },
  fire: { name: 'Fire', off: 3, hp: 1, def: 1, max: 1, rune: 'ember_rune',
    col: ['#4a0a04', '#8a1e08', '#d0400e', '#f47a1e', '#ffb84a', '#fff0b0'],
    spellMul: { tide_wave: 1.5, frost_bolt: 1.5, ember_burst: 0.5 },
    tr: [[2, 'burn'], [3, 'flare'], [4, 'erupt']] },
};
export const SLIME_EL_ORDER = ['water', 'earth', 'air', 'fire'];
export const SLIME_TIERS = [null,
  { prefix: 'Little',  base: 2,  size: 0.75, speed: 6, aggro: 0 },
  { prefix: '',        base: 8,  size: 0.9,  speed: 6, aggro: 0 },
  { prefix: 'Big',     base: 14, size: 1.05, speed: 5, aggro: 3 },
  { prefix: 'Great',   base: 20, size: 1.2,  speed: 5, aggro: 3 },
  { prefix: 'Ancient', base: 27, size: 1.4,  speed: 4, aggro: 4 },
];
export const ELITE_CHANCE = 0.07;
export const GOLD_CHANCE = 0.015;
export const GOLD_SECONDS = 60;
export const prismChance = (tier) => 0.02 + 0.01 * tier;

export const slimeKey = (el, tier, elite = false) => `slime_${el}_${tier}${elite ? '_e' : ''}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function slimeEntry(el, tier, elite) {
  const E = SLIME_ELEMENTS[el], T = SLIME_TIERS[tier];
  const L = T.base + E.off + (elite ? 3 : 0);
  const hp = Math.round((5 + L * 1.6 + L * L * 0.03) * E.hp * (elite ? 1.7 : 1));
  const abil = E.tr.filter(([t]) => tier >= t).map(([, a]) => a);
  if (tier >= 5) abil.push('surge');
  const name = T.prefix ? `${T.prefix} ${el} slime` : `${cap(el)} slime`;
  const gel = (tier >= 3 ? 2 : 1) * (elite ? 2 : 1);
  const M = {
    name: elite ? `Elite ${name.charAt(0).toLowerCase() + name.slice(1)}` : name,
    level: L, hp,
    att: Math.round(L * 0.85) + 1 + (elite ? 3 : 0),
    def: Math.round(L * 0.75 * E.def) + (elite ? 3 : 0),
    max: 1 + Math.floor(L / 7) + (E.max || 0) + (elite ? 1 : 0),
    speed: T.speed, aggro: elite ? Math.max(3, T.aggro) : T.aggro, roam: 3, respawn: 20 + tier * 5,
    family: 'slime', el, tier, elite: elite || undefined, abil, spellMul: E.spellMul,
    drops: [
      { id: 'slime_gel', chance: 1, n: gel },
      { id: 'coins', chance: 0.7, n: [Math.ceil(L / 2) * (elite ? 2 : 1), Math.ceil(L * 1.5) * (elite ? 2 : 1)] },
      { id: E.rune, chance: 0.35, n: [1, tier * 2] },
      { id: 'prism_gel', chance: elite ? 0.15 : prismChance(tier), n: 1 },
    ],
  };
  if (E.weak) M.weak = E.weak;
  if (E.fast) M.fast = true;
  if (abil.includes('pebbles') || abil.includes('zephyr')) M.reach = 3;
  if (elite) M.base = slimeKey(el, tier);
  return M;
}

export const MONSTERS_MORE = {};
for (const el of SLIME_EL_ORDER) for (let tier = 1; tier <= 5; tier++) {
  MONSTERS_MORE[slimeKey(el, tier)] = slimeEntry(el, tier, false);
  MONSTERS_MORE[slimeKey(el, tier, true)] = slimeEntry(el, tier, true);
}
Object.assign(MONSTERS_MORE, {
  golden_slime: { name: 'Golden slime', level: 12, hp: 70, att: 1, def: 22, max: 1, speed: 8, aggro: 0, roam: 6, respawn: 99999,
    family: 'slime', gold: true, flee: true, fast: true, abil: ['flee', 'glitter'],
    drops: [{ id: 'coins', chance: 1, n: [150, 400] }, { id: 'prism_gel', chance: 1, n: [1, 2] }, { id: 'slime_gel', chance: 1, n: 5 }] },
  slime_overlord: { name: 'Slime Overlord', level: 36, hp: 650, att: 32, def: 28, max: 9, speed: 6, aggro: 5, roam: 3, respawn: 300,
    boss: true, family: 'slime', abil: ['forms', 'brood', 'gelwave'],
    drops: [{ id: 'coins', chance: 1, n: [120, 300] }, { id: 'prism_gel', chance: 1, n: [3, 5] }, { id: 'slime_gel', chance: 1, n: 6 },
      { id: 'overlord_crown', chance: 0.08, n: 1 }] },
  // ---------- the wolves of the Howlwood ----------
  wolf_pup: { name: 'Wolf pup', level: 8, hp: 18, att: 7, def: 6, max: 2, speed: 5, aggro: 0, roam: 3, respawn: 20,
    family: 'wolf', pack: true, abil: ['pack'],
    drops: [{ id: 'raw_meat', chance: 0.4, n: 1 }, { id: 'coins', chance: 0.5, n: [2, 8] }] },
  timber_wolf: { name: 'Timber wolf', level: 21, hp: 44, att: 19, def: 16, max: 5, speed: 5, aggro: 4, roam: 4, respawn: 30,
    family: 'wolf', pack: true, abil: ['pack'],
    drops: [{ id: 'wolf_pelt', chance: 1, n: 1 }, { id: 'raw_meat', chance: 0.6, n: 1 }, { id: 'wolf_fang', chance: 0.25, n: 1 },
      { id: 'coins', chance: 0.7, n: [10, 24] }] },
  dire_wolf: { name: 'Dire wolf', level: 27, hp: 66, att: 25, def: 22, max: 7, speed: 5, aggro: 4, roam: 3, respawn: 40,
    family: 'wolf', pack: true, abil: ['pack', 'maul'],
    drops: [{ id: 'wolf_pelt', chance: 1, n: 1 }, { id: 'wolf_fang', chance: 0.6, n: [1, 2] }, { id: 'raw_meat', chance: 1, n: 1 },
      { id: 'coins', chance: 0.8, n: [16, 40] }] },
  wolf_alpha: { name: 'Greymaw the Alpha', level: 34, hp: 300, att: 30, def: 27, max: 8, speed: 5, aggro: 5, roam: 3, respawn: 240,
    boss: true, family: 'wolf', pack: true, abil: ['pack', 'howl', 'maul'],
    drops: [{ id: 'coins', chance: 1, n: [80, 200] }, { id: 'wolf_fang', chance: 1, n: [3, 5] }, { id: 'wolf_pelt', chance: 1, n: 2 },
      { id: 'alpha_pelt', chance: 0.35, n: 1 }] },
});

// The Overlord's forms, in order, and how often it shifts (seconds) above and below half health.
export const OVERLORD = { forms: ['water', 'fire', 'earth', 'air'], shift: [15, 10], brood: { every: 20, n: [2, 4], max: 6 },
  wave: { every: 7, range: 2, dmg: [3, 8] } };
export const ALPHA = { howl: { every: 18, n: 2, max: 4 } };

// ---------- the prismatic slime staff ----------
// Spells cast with it also strike extra monsters near the target. Upgrades belong to the player.
export const STAFF = {
  radius: 1, targets: 2, splash: 0.7, vsSlime: 1.25,
  up: {
    radius:  { name: 'Reach',   max: 3, text: '+1 tile around the target', cost: [[2, 500], [4, 1500], [6, 4000]] },
    targets: { name: 'Targets', max: 3, text: '+1 extra monster struck',   cost: [[2, 500], [4, 1500], [6, 4000]] },
    speed:   { name: 'Speed',   max: 2, text: 'casts 1 tick faster',       cost: [[3, 1000], [6, 3000]] },
  },
};
export const staffOf = (s) => ({ radius: STAFF.radius + (s?.radius || 0), targets: STAFF.targets + (s?.targets || 0), speed: s?.speed || 0 });

// ---------- the bestiary ----------
// Families in the order the Beasts tab lists them. 'other' catches every creature without one.
export const FAMILIES = { slime: 'Slimes', wolf: 'Wolves', other: 'Other creatures' };
export const BESTIARY_STUDY = 10;   // kills that reveal every ability
// The type a variant counts as for abilities (elites share their plain kind's abilities).
export const baseOf = (type, M) => (M && M.base) || type;
