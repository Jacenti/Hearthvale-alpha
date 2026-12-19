// Hearthvale town map, shared by the server (movement, collision) and the client (drawing).
// Generated from a fixed seed, so both sides always build the same map.

export const TILE = 16;
export const W = 48;
export const H = 36;
export const T = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, FLOWER: 4, DOCK: 5, PLAZA: 6, FORGE: 7, DIRT: 8, CLIFF: 9, SNOW: 10, ASH: 11, LAVA: 12, DEEP: 13 };

// Areas of the world. Each is its own W x H map; walking onto an exit tile moves you to another one.
// Hearthvale's west road leads to Oakwild, the east road to Port Saltmere, the north road to the
// Emberwall, and from there a trail runs east up to Frostspire.
export const ZONES = {
  hearthvale: 'Hearthvale', copperdeep: 'Copperdeep', oakwild: 'Oakwild',
  saltmere: 'Port Saltmere', emberwall: 'The Emberwall', frostspire: 'Frostspire',
  ashen: 'The Ashen Reach',
  gelmire: 'The Gelmire', howlwood: 'The Howlwood',
  lair: "Cinder Wyrm's lair",
  deeps1: 'The Deeps: Glowcap Hollow', deeps2: 'The Deeps: Crystal Galleries', deeps3: "The Deeps: Warden's Hall",
};
const BUILDERS = {
  hearthvale: () => buildHearthvale(), copperdeep: () => buildCopperdeep(), oakwild: () => buildOakwild(),
  saltmere: () => buildSaltmere(), emberwall: () => buildEmberwall(), frostspire: () => buildFrostspire(),
  ashen: () => buildAshen(),
  gelmire: () => buildGelmire(), howlwood: () => buildHowlwood(),
  lair: () => buildLair(),
  deeps1: () => buildDeeps(1), deeps2: () => buildDeeps(2), deeps3: () => buildDeeps(3),
};
export function buildMap(zone = 'hearthvale') {
  return decorate(thinTrees((BUILDERS[zone] || BUILDERS.hearthvale)()));
}

// ---------- the node overhaul: fewer, bigger trees; ore and fish gathered into one spot each ----------
// A fixed hash of a tile, 0..1, so thinning never touches the random sequence the maps are built from.
function hash01(x, y, salt = 0) {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(salt + 7, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
// Trees are now big landmark trees, so only about one in five stays. Kept trees are spread apart and
// stand where their crown (about 5 tiles wide, 6 tall) hides no building, person, sign, exit or road,
// and fits on the map. Every
// kind of tree an area had is kept there. Only removes trees, so it never blocks a path.
export const TREE_KEEP = 0.2;
function thinTrees(m) {
  const trees = m.objs.filter((o) => o.kind === 'tree');
  if (!trees.length) return m;
  let salt = 0;
  for (const ch of m.zone) salt = (salt * 31 + ch.charCodeAt(0)) | 0;
  const busy = new Uint8Array(W * H);   // tiles holding anything but a tree, and the exits
  for (const o of m.objs) {
    if (o.kind === 'tree') continue;
    for (let y = o.y; y < o.y + (o.h || 1); y++) for (let x = o.x; x < o.x + (o.w || 1); x++) if (x >= 0 && y >= 0 && x < W && y < H) busy[y * W + x] = 1;
  }
  for (const e of m.exits) busy[e.y * W + e.x] = 1;
  const road = [T.PATH, T.PLAZA, T.DOCK];
  const hidesSomething = (t) => {
    if (t.y < 4) return true;   // its crown would stick up off the top of the map
    for (let y = t.y - 6; y <= t.y + 1; y++) for (let x = t.x - 2; x <= t.x + 2; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (busy[y * W + x] || (y < t.y && road.includes(m.g[y * W + x]))) return true;   // nor roads, so walkers stay in sight
    }
    return false;
  };
  const order = [...trees].sort((a, b) => hash01(a.x, a.y, salt) - hash01(b.x, b.y, salt));
  const target = Math.max(1, Math.round(trees.length * TREE_KEEP));
  const kept = new Set();
  const far = (t, d) => [...kept].every((k) => Math.max(Math.abs(k.x - t.x), Math.abs(k.y - t.y)) >= d);
  // At least two of every kind (or all of them, if fewer), so each area keeps its woodcutting
  for (const type of new Set(trees.map((t) => t.type))) {
    const ofType = order.filter((t) => t.type === type);
    const want = Math.min(2, ofType.length);
    for (const strict of [true, false]) for (const t of ofType) {
      if ([...kept].filter((k) => k.type === type).length >= want) break;
      if (!kept.has(t) && (!strict || (!hidesSomething(t) && far(t, 3)))) kept.add(t);
    }
  }
  for (const d of [4, 3, 2]) for (const t of order) {
    if (kept.size >= target) break;
    if (!kept.has(t) && !hidesSomething(t) && far(t, d)) kept.add(t);
  }
  for (let i = m.objs.length - 1; i >= 0; i--) {
    const o = m.objs[i];
    if (o.kind === 'tree' && !kept.has(o)) { m.objs.splice(i, 1); m.solid[o.y * W + o.x] = 0; }
  }
  return m;
}
// Up to n tiles gathered round (cx, cy), nearest first, each one apart from the others so a cluster
// can never wall off a path. ok(x, y) says whether a tile (and the ring round it) is free to use.
function clusterTiles(cx, cy, n, ok, avoid = []) {
  const cand = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 1.25) + hash01(x, y, cx * 64 + cy) * 1.1;
    if (d < 11) cand.push([d, x, y]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [, x, y] of cand) {
    if (out.length >= n) break;
    const near = (p) => Math.abs(p[0] - x) <= 1 && Math.abs(p[1] - y) <= 1;
    if (avoid.some(near) || out.some((p) => near([p.x, p.y]))) continue;
    if (ok(x, y)) out.push({ x, y });
  }
  return out;
}
export function exitAt(map, x, y) {
  return map.exits.find((e) => e.x === x && e.y === y) || null;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The lake sits across the bottom edge of the map.
export const LAKE = { cx: 24.5, cy: 32.5, rx: 10, ry: 4.2 };
export function lakeDist(x, y) {
  return ((x - LAKE.cx) / LAKE.rx) ** 2 + ((y - LAKE.cy) / LAKE.ry) ** 2;
}

function buildHearthvale() {
  const rnd = mulberry32(1337);
  const g = new Uint8Array(W * H);      // ground type per tile
  const solid = new Uint8Array(W * H);  // 1 = blocked by a building, tree, well or sign
  const objs = [];
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const set = (x, y, v) => { if (inb(x, y)) g[idx(x, y)] = v; };
  const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v); };
  const block = (x, y) => { if (inb(x, y)) solid[idx(x, y)] = 1; };

  // Lake and its sandy shore
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = lakeDist(x + 0.5, y + 0.5);
    if (d < 1) g[idx(x, y)] = T.WATER;
    else if (d < 1.55) g[idx(x, y)] = T.SAND;
  }

  // Town square and the four roads out of it
  rect(18, 12, 29, 21, T.PLAZA);
  rect(23, 0, 24, 11, T.PATH);   // north, toward the Emberwall
  rect(0, 16, 17, 17, T.PATH);   // west, toward Oakwild
  rect(30, 16, 47, 17, T.PATH);  // east, toward Port Saltmere
  rect(23, 22, 24, 27, T.PATH);  // south, toward Mirren Pond
  rect(23, 28, 24, 31, T.DOCK);  // fishing dock
  // Trail southwest to Copperdeep: off the west road, down through the forest, out the left edge.
  rect(4, 18, 5, 30, T.PATH);
  rect(0, 29, 3, 30, T.PATH);
  const exits = [
    { x: 0, y: 29, to: 'copperdeep', tx: 45, ty: 15 },
    { x: 0, y: 30, to: 'copperdeep', tx: 45, ty: 16 },
    { x: 0, y: 16, to: 'oakwild', tx: 45, ty: 16 },
    { x: 0, y: 17, to: 'oakwild', tx: 45, ty: 17 },
    { x: 47, y: 16, to: 'saltmere', tx: 2, ty: 16 },
    { x: 47, y: 17, to: 'saltmere', tx: 2, ty: 17 },
    { x: 23, y: 0, to: 'emberwall', tx: 23, ty: 33 },
    { x: 24, y: 0, to: 'emberwall', tx: 24, ty: 33 },
  ];

  // Buildings: footprint is blocked; the door sits on the bottom row.
  const building = (style, x, y, w, h, door, extra = {}) => {
    objs.push({ kind: 'building', style, x, y, w, h, door, ...extra });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) block(xx, yy);
    if (door != null) set(x + door, y + h, T.PATH);
  };
  // Things players click to use. act says what happens; verb and name make the hover label.
  const station = (kind, act, verb, name, x, y, w = 1, h = 1) => {
    objs.push({ kind, act, verb, name, x, y, w, h });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) block(xx, yy);
  };

  // Bank: grand double door in the middle, a teller window on each side.
  building('bank', 20, 6, 8, 5, null, { tellers: [1, 6] });
  rect(20, 11, 27, 11, T.PATH);
  // Each teller covers two rows so clicking their face or the counter both work.
  station('npc', 'banker', 'Talk to', 'Banker', 21, 9, 1, 2);
  station('npc', 'banker', 'Talk to', 'Banker', 26, 9, 1, 2);

  // Smithy: an open workshop with a forge yard in front holding the furnace and anvil.
  building('smithy', 10, 10, 6, 3, null);
  rect(10, 13, 16, 15, T.FORGE);
  station('furnace', 'furnace', 'Use', 'Furnace', 11, 13, 3, 2);
  station('anvil', 'anvil', 'Use', 'Anvil', 15, 13, 2, 2);

  building('cook', 32, 11, 5, 4, 2);
  station('range', 'cook', 'Cook at', 'Cooking range', 37, 14, 2, 1);

  // Elder Maren stands in the square near where new players arrive; she gives the first quest.
  station('person', 'elder', 'Talk to', 'Elder Maren', 20, 14);
  // Crafting bench between the forge yard and the square
  station('bench', 'bench', 'Use', 'Crafting bench', 17, 15);
  building('house', 11, 19, 4, 3, null);
  building('house', 33, 19, 4, 3, null);
  building('house', 13, 5, 4, 3, null);
  building('house', 31, 5, 4, 3, null);

  // Well in the middle of the square
  objs.push({ kind: 'well', x: 23, y: 16 });
  block(23, 16); block(24, 16);

  // Signposts at the edge of town
  const sign = (x, y, label) => { objs.push({ kind: 'sign', x, y, label }); block(x, y); };
  sign(6, 15, 'Oakwild');
  sign(41, 15, 'Port Saltmere');
  sign(25, 3, 'Emberwall');
  sign(25, 26, 'Mirren Pond');
  sign(6, 19, 'Copperdeep');
  sign(35, 23, 'Greenmead');

  // Trees: dense forest to the west, lighter woods elsewhere, a few in town.
  const nearRoad = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (inb(xx, yy) && (g[idx(xx, yy)] !== T.GRASS || solid[idx(xx, yy)])) return true;
    }
    return false;
  };
  // Willows grow by the lake, oaks toward Oakwild in the west, plain trees everywhere else.
  // The type comes from a hash of the position so the random sequence (and the map) stays the same.
  const TREE_NAMES = { tree: 'Tree', oak: 'Oak', willow: 'Willow' };
  const tree = (x, y) => {
    const h = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 100;
    const type = lakeDist(x + 0.5, y + 0.5) < 3 ? 'willow' : (x < 9 && h < 55) || h < 12 ? 'oak' : 'tree';
    objs.push({ kind: 'tree', type, act: 'chop', verb: 'Chop', name: TREE_NAMES[type], x, y, w: 1, h: 1, v: Math.floor(rnd() * 4) });
    block(x, y);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd();
    if (g[idx(x, y)] !== T.GRASS || solid[idx(x, y)]) continue;
    const inTown = x >= 9 && x <= 38 && y >= 3 && y <= 26;
    if (inTown || nearRoad(x, y)) continue;
    const density = x < 7 ? 0.5 : (y < 4 ? 0.3 : 0.14);
    if (r < density) tree(x, y);
  }
  for (const [x, y] of [[19, 9], [28, 9], [17, 13], [30, 13], [17, 21], [30, 21]]) {
    if (!solid[idx(x, y)] && g[idx(x, y)] === T.GRASS) tree(x, y);
  }

  // Fishing spots: one shoal of fish gathered round the end of the dock.
  for (const [x, y] of [[22, 29], [22, 30], [25, 30]]) {
    if (g[idx(x, y)] !== T.WATER) continue;
    const shore = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && g[idx(x + dx, y + dy)] !== T.WATER && !solid[idx(x + dx, y + dy)]);
    if (shore) objs.push({ kind: 'spot', act: 'fish', verb: 'Fish at', name: 'Fishing spot', x, y, w: 1, h: 1 });
  }

  // Wildflowers on open grass
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[idx(x, y)] === T.GRASS && !solid[idx(x, y)] && rnd() < 0.05) g[idx(x, y)] = T.FLOWER;
  }

  // Tidecall Isle: a speck of sand in Mirren Pond holding the Tide altar. Ferryman Ossel rows you over
  // from the end of the dock; a rowing boat on the island brings you back.
  for (let y = 31; y < H; y++) for (let x = 25; x < 34; x++) {
    const d = ((x + 0.5 - 28) / 2.3) ** 2 + ((y + 0.5 - 33.2) / 1.45) ** 2;
    if (d < 1) g[idx(x, y)] = d < 0.4 ? T.GRASS : T.SAND;
  }
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].kind === 'spot' && g[idx(objs[i].x, objs[i].y)] !== T.WATER) objs.splice(i, 1);
  station('folk', 'ferry', 'Talk to', 'Ferryman Ossel', 24, 31);
  Object.assign(objs[objs.length - 1], { look: 9, to: { x: 27, y: 33 } });
  station('boat', 'ferry', 'Row back', 'Rowing boat', 26, 33);
  Object.assign(objs[objs.length - 1], { to: { x: 23, y: 30 } });
  station('altar', 'altar', 'Use', 'Tide altar', 28, 32);
  objs[objs.length - 1].type = 'tide';

  // Stage 8: the Hearth Board, at the east side of the square (daily jobs, Hearth tokens, cosmetics)
  place(objs, solid, { kind: 'hboard', act: 'hboard', verb: 'Read', name: 'Hearth Board', x: 27, y: 13 });
  // The looking glass beside it, where heroes change their looks (shared/looks.js)
  place(objs, solid, { kind: 'mirror', act: 'mirror', verb: 'Use', name: 'Looking glass', x: 29, y: 13 });

  // The Gelmire (the slime marsh) lies past Greenmead, out of the east edge below the Saltmere road
  rect(44, 31, 47, 32, T.PATH);
  for (let i = objs.length - 1; i >= 0; i--) { const o = objs[i]; if (o.x >= 44 && o.y >= 30 && o.y <= 33) { objs.splice(i, 1); solid[idx(o.x, o.y)] = 0; } }
  for (let y = 30; y <= 33; y++) for (let x = 44; x < W; x++) solid[idx(x, y)] = 0;
  exits.push({ x: 47, y: 31, to: 'gelmire', tx: 2, ty: 17 }, { x: 47, y: 32, to: 'gelmire', tx: 2, ty: 18 });
  objs.push({ kind: 'sign', x: 44, y: 30, label: 'Gelmire' }); block(44, 30);
  // Greenmead: slimes on the open meadow south-east of town
  const mobs = [[38, 24], [43, 25], [41, 28], [45, 29], [38, 32], [42, 33]].map(([x, y]) => ({ type: 'slime', x, y }));
  return { zone: 'hearthvale', g, solid, objs, exits, mobs, spawn: { x: 21, y: 18 } };
}

// Copperdeep: a quarry bowl cut into the rock, entered from the east. Copper rocks everywhere,
// essence rocks in the far west, and the mouth of the deeper tunnels (for a later stage).
function buildCopperdeep() {
  const rnd = mulberry32(4242);
  const g = new Uint8Array(W * H).fill(T.CLIFF);
  const solid = new Uint8Array(W * H);
  const objs = [];
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const set = (x, y, v) => { if (inb(x, y)) g[idx(x, y)] = v; };
  const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v); };

  // The bowl: an uneven oval of dirt, wobbling at the edges
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const a = Math.atan2(y - 18, x - 23);
    const wob = 1 + Math.sin(a * 3 + 1.3) * 0.08 + Math.sin(a * 7) * 0.05;
    if (((x - 23) / 19) ** 2 + ((y - 18) / 13) ** 2 < wob) set(x, y, T.DIRT);
  }
  // Rough edges: bite a few cliff tiles into the rim
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (g[idx(x, y)] !== T.DIRT) continue;
    const nearCliff = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[idx(x + dx, y + dy)] === T.CLIFF);
    if (nearCliff && rnd() < 0.18) set(x, y, T.CLIFF);
  }
  // Entrance from the east: grass and a path out to the trail
  rect(40, 12, 47, 19, T.GRASS);
  rect(30, 15, 47, 16, T.PATH);
  const exits = [
    { x: 47, y: 15, to: 'hearthvale', tx: 2, ty: 29 },
    { x: 47, y: 16, to: 'hearthvale', tx: 2, ty: 30 },
  ];

  const station = (kind, act, verb, name, x, y, w = 1, h = 1, extra = {}) => {
    objs.push({ kind, act, verb, name, x, y, w, h, ...extra });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) solid[idx(xx, yy)] = 1;
  };
  objs.push({ kind: 'sign', x: 41, y: 14, label: 'Copperdeep' });
  solid[idx(41, 14)] = 1;

  // Mouth of the deeper tunnels in the west wall
  rect(4, 16, 6, 18, T.DIRT);
  station('cave', 'deeps', 'Enter', 'Tunnel mouth', 4, 15, 2, 2);   // stage 8: opens onto the Deeps

  // Rocks: keep a clear tile all around each one so paths never get sealed off
  const free = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (!inb(xx, yy) || g[idx(xx, yy)] !== T.DIRT || solid[idx(xx, yy)]) return false;
    }
    return true;
  };
  const NAMES = { copper: 'Copper rock', essence: 'Essence rock' };
  const rock = (type, x, y) => station('rock', 'mine', 'Mine', NAMES[type], x, y, 1, 1, { type, v: Math.floor(rnd() * 3) });
  // One quarry face south of the path: copper rocks, with the essence rocks on its west side.
  const spiders = [[10, 10], [11, 20], [7, 24], [13, 13]];
  const quarry = clusterTiles(30, 23, 11, (x, y) => free(x, y) && !(y >= 13 && y <= 18 && x > 26), spiders);
  quarry.sort((a, b) => a.x - b.x || a.y - b.y);
  quarry.forEach(({ x, y }, i) => rock(i < 4 ? 'essence' : 'copper', x, y));

  // Timber props and lanterns around the bowl, on the cliff edge
  for (const [x, y] of [[13, 6], [31, 6], [9, 27], [34, 29], [20, 31]]) {
    objs.push({ kind: 'lantern', x, y });
  }

  // The Stone altar stands by the tunnel mouth, where the deep rock comes up to the surface
  objs.push({ kind: 'altar', type: 'stone', act: 'altar', verb: 'Use', name: 'Stone altar', x: 7, y: 19, w: 1, h: 1 });
  solid[19 * W + 7] = 1;
  // Cave spiders creep out of the tunnel into the west end of the quarry
  const mobs = [[10, 10], [11, 20], [7, 24], [13, 13]].map(([x, y]) => ({ type: 'spider', x, y }));
  return { zone: 'copperdeep', g, solid, objs, exits, mobs, spawn: { x: 45, y: 15 } };
}

// The nearest open tile of the given ground kinds to (x, y), searching outward. Used to put monster
// homes and people on open ground without disturbing the random layout.
function openNear(g, solid, x, y, kinds) {
  for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const xx = x + dx, yy = y + dy;
    if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
    if (kinds.includes(g[yy * W + xx]) && !solid[yy * W + xx]) return { x: xx, y: yy };
  }
  return { x, y };
}
// A thing that stands on one tile and blocks it.
function place(objs, solid, o) { objs.push({ w: 1, h: 1, ...o }); solid[o.y * W + o.x] = 1; }

// ---------- the outer areas ----------
// Shared tools for a fresh W x H area filled with one kind of ground.
function blankArea(seed, fill) {
  const rnd = mulberry32(seed);
  const g = new Uint8Array(W * H).fill(fill);
  const solid = new Uint8Array(W * H);
  const objs = [];
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const set = (x, y, v) => { if (inb(x, y)) g[idx(x, y)] = v; };
  const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v); };
  const block = (x, y) => { if (inb(x, y)) solid[idx(x, y)] = 1; };
  const sign = (x, y, label) => { objs.push({ kind: 'sign', x, y, label }); block(x, y); };
  const building = (style, x, y, w, h) => {
    objs.push({ kind: 'building', style, x, y, w, h, door: null });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) block(xx, yy);
  };
  // True when every tile within r of (x, y) is open ground of one of the given kinds.
  const clear = (x, y, kinds, r = 1) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (!inb(xx, yy) || !kinds.includes(g[idx(xx, yy)]) || solid[idx(xx, yy)]) return false;
    }
    return true;
  };
  // A tree: trees, oaks and pines can all be chopped.
  const NAMES = { tree: 'Tree', oak: 'Oak', pine: 'Pine' };
  const tree = (x, y, type) => {
    const o = { kind: 'tree', type, x, y, w: 1, h: 1, v: Math.floor(rnd() * 4) };
    if (NAMES[type]) Object.assign(o, { act: 'chop', verb: 'Chop', name: NAMES[type] });
    objs.push(o); block(x, y);
  };
  return { rnd, g, solid, objs, idx, set, rect, sign, building, clear, tree };
}

// Oakwild: a deep oak forest west of town. The road runs in from the east; a narrow trail
// leads north to a hidden glade where the Verdant altar will stand.
function buildOakwild() {
  const A = blankArea(5151, T.GRASS);
  const { rnd, g, solid, idx, rect, set, sign, tree, clear } = A;
  rect(6, 16, 47, 17, T.PATH);
  rect(12, 10, 13, 15, T.PATH);
  const GX = 12.5, GY = 6.5, GR = 4.2;
  const inGlade = (x, y) => (x + 0.5 - GX) ** 2 + (y + 0.5 - GY) ** 2 < GR * GR;
  for (let y = 1; y < 13; y++) for (let x = 6; x < 20; x++) if (inGlade(x, y)) set(x, y, T.GRASS);
  // The road ends in a small clearing at the west end
  rect(2, 14, 6, 19, T.GRASS);
  const nearPath = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy));
      if (g[idx(xx, yy)] === T.PATH) return true;
    }
    return false;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd(), kind = rnd();
    const nearGlade = (x + 0.5 - GX) ** 2 + (y + 0.5 - GY) ** 2 < (GR + 1.8) ** 2;
    if (nearGlade || (x <= 7 && y >= 13 && y <= 20) || x >= 44 || nearPath(x, y)) continue;
    if (!clear(x, y, [T.GRASS], 0)) continue;
    if (r < 0.3) tree(x, y, kind < 0.7 ? 'oak' : 'tree');
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd();
    if (g[idx(x, y)] !== T.GRASS || solid[idx(x, y)]) continue;
    if (r < (inGlade(x, y) ? 0.3 : 0.03)) g[idx(x, y)] = T.FLOWER;
  }
  const objs = A.objs;
  objs.push({ kind: 'altar', type: 'verdant', act: 'altar', verb: 'Use', name: 'Verdant altar', x: 12, y: 6, w: 1, h: 1 });
  solid[6 * W + 12] = 1;
  sign(44, 15, 'Oakwild');
  sign(14, 14, 'Glade');
  // The summoning laboratory stands in the clearing where the road ends: a slab three tiles wide between two coils
  place(objs, solid, { kind: 'obelisk', act: 'obelisk', verb: 'Use', name: 'Summoning laboratory', x: 2, y: 15, w: 3 });
  solid[15 * W + 3] = solid[15 * W + 4] = 1;
  // Fletcher Rowan keeps a little archery camp across the clearing (stage 6)
  place(objs, solid, { kind: 'folk', look: 18, act: 'fletcher', verb: 'Talk to', name: 'Fletcher Rowan', x: 3, y: 18 });
  place(objs, solid, { kind: 'target', verb: 'Look at', act: 'target', name: 'Straw target', x: 2, y: 19 });
  const exits = [
    { x: 47, y: 16, to: 'hearthvale', tx: 2, ty: 16 },
    { x: 47, y: 17, to: 'hearthvale', tx: 2, ty: 17 },
    // the wolf trail west into the Howlwood, out of the clearing where the road ends
    { x: 0, y: 16, to: 'howlwood', tx: 45, ty: 16 },
    { x: 0, y: 17, to: 'howlwood', tx: 45, ty: 17 },
  ];
  rect(0, 16, 1, 17, T.PATH);
  for (let i = objs.length - 1; i >= 0; i--) { const o = objs[i]; if (o.x <= 1 && o.y >= 15 && o.y <= 18) { objs.splice(i, 1); solid[o.y * W + o.x] = 0; } }
  // Boars root about the woods south of the road; wolves hunt the deep forest to the north.
  const open = [T.GRASS, T.FLOWER];
  const mobs = [
    ...[[20, 24], [28, 27], [36, 24], [24, 31], [33, 32]].map(([x, y]) => ({ type: 'boar', ...openNear(g, solid, x, y, open) })),
    ...[[26, 5], [33, 8], [38, 4], [29, 11]].map(([x, y]) => ({ type: 'wolf', ...openNear(g, solid, x, y, open) })),
  ];
  return { zone: 'oakwild', g, solid, objs: A.objs, exits, mobs, spawn: { x: 45, y: 16 } };
}

// The Gelmire: a slime marsh east of Greenmead. Little slimes of all four elements gather by the
// west entrance; each element has a corner, the slimes growing bigger the deeper in you go:
// air on the windy north-west meadow, fire in the north-east ash vents, water in the south-west
// pools, earth in the south-east mud. The Slime Overlord wallows in its pool in the east.
function buildGelmire() {
  const A = blankArea(7311, T.GRASS);
  const { rnd, g, solid, idx, rect, set, sign, clear } = A;
  const objs = A.objs;
  const blob = (cx, cy, rx, ry, v, edge) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + (rnd() - 0.5) * 0.25;
      if (d < 1) set(x, y, v);
      else if (edge !== undefined && d < 1.7 && x >= 0 && y >= 0 && x < W && y < H && g[idx(x, y)] === T.GRASS) set(x, y, edge);
    }
  };
  // The four corners: ground first, then the pools and vents that block the way
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd();
    if (x >= 12 && x <= 22 && y <= 14) { if (r < 0.25) set(x, y, T.FLOWER); }
    else if (x >= 26 && y <= 12) set(x, y, r < 0.85 ? T.ASH : T.DIRT);
    else if (x >= 12 && x <= 22 && y >= 21) set(x, y, r < 0.3 ? T.SAND : T.GRASS);
    else if (x >= 26 && x <= 37 && y >= 21) set(x, y, r < 0.8 ? T.DIRT : T.GRASS);
    else if (r < 0.06) set(x, y, T.DIRT);
  }
  for (const [cx, cy, rx, ry] of [[33, 3, 2.2, 1.4], [40, 10, 1.8, 1.2], [27, 5, 1.4, 1.1], [45, 7, 1.3, 1.6]]) blob(cx, cy, rx, ry, T.LAVA, T.ASH);
  for (const [cx, cy, rx, ry] of [[16, 30, 2.6, 1.6], [20, 23.5, 1.6, 1.2], [12.5, 26, 1.2, 1.6]]) blob(cx, cy, rx, ry, T.WATER, T.SAND);
  for (const [cx, cy, rx, ry] of [[17, 7, 1.2, 1], [13, 12, 1, 0.9]]) blob(cx, cy, rx, ry, T.CLIFF);
  // The Overlord's pool: a ring of glistening shore round a wide mudflat
  for (let y = 10; y <= 26; y++) for (let x = 36; x < W; x++) {
    const d = ((x + 0.5 - 42) / 5.6) ** 2 + ((y + 0.5 - 18) / 6) ** 2;
    if (d < 0.75) set(x, y, T.DIRT);
    else if (d < 1) set(x, y, T.SAND);
  }
  // Paths: the trail in from Greenmead runs east to the pool; a cross path joins the four corners
  rect(0, 17, 36, 18, T.PATH);
  rect(23, 2, 24, 33, T.PATH);
  rect(3, 12, 4, 23, T.PATH);
  // Reeds and gel-slick stones in the open marsh, never on paths or the pool
  for (let y = 1; y < H - 1; y++) for (let x = 6; x < W - 1; x++) {
    const r = rnd();
    if (x >= 35 && y >= 9 && y <= 27) continue;
    if (r < 0.045 && clear(x, y, [T.GRASS, T.FLOWER, T.DIRT, T.ASH, T.SAND])) A.tree(x, y, r < 0.02 ? 'tree' : 'oak');
  }
  sign(2, 15, 'Gelmire');
  sign(40, 11, "Overlord's pool");
  // Gelwright Pell studies slimes at the entrance and tunes prism staffs; her crafting bench stands beside her
  place(objs, solid, { kind: 'folk', look: 21, act: 'gelwright', verb: 'Talk to', name: 'Gelwright Pell', x: 6, y: 15 });
  place(objs, solid, { kind: 'bench', act: 'bench', verb: 'Use', name: 'Crafting bench', x: 8, y: 15 });
  const exits = [
    { x: 0, y: 17, to: 'hearthvale', tx: 45, ty: 31 },
    { x: 0, y: 18, to: 'hearthvale', tx: 45, ty: 32 },
  ];
  const open = [T.GRASS, T.FLOWER, T.DIRT, T.ASH, T.SAND];
  const S = (el, tier, pts) => pts.map(([x, y]) => ({ type: `slime_${el}_${tier}`, ...openNear(g, solid, x, y, open) }));
  const mobs = [
    ...S('water', 1, [[7, 22], [10, 24]]), ...S('earth', 1, [[9, 20], [12, 21]]),
    ...S('air', 1, [[7, 12], [10, 11]]), ...S('fire', 1, [[9, 14], [12, 14]]),
    ...S('air', 2, [[15, 10], [19, 12]]), ...S('air', 3, [[15, 5], [20, 8]]), ...S('air', 4, [[13, 2], [18, 3]]), ...S('air', 5, [[21, 4]]),
    ...S('fire', 2, [[28, 11], [31, 12]]), ...S('fire', 3, [[30, 8], [35, 9]]), ...S('fire', 4, [[37, 5], [42, 8]]), ...S('fire', 5, [[44, 3]]),
    ...S('water', 2, [[14, 22], [17, 21]]), ...S('water', 3, [[15, 26], [20, 27]]), ...S('water', 4, [[12, 32], [19, 33]]), ...S('water', 5, [[21, 31]]),
    ...S('earth', 2, [[27, 22], [31, 20]]), ...S('earth', 3, [[29, 26], [34, 24]]), ...S('earth', 4, [[30, 31], [36, 29]]), ...S('earth', 5, [[34, 33]]),
    { type: 'slime_overlord', x: 42, y: 18 },
  ];
  return { zone: 'gelmire', g, solid, objs, exits, mobs, spawn: { x: 2, y: 17 } };
}

// The Howlwood: a dark pine forest west of Oakwild, wolf country. Pups play near the Oakwild trail,
// grey and timber wolves hunt the middle, dire wolves the far west, and Greymaw the Alpha keeps a
// rocky den in the snowy north-west.
function buildHowlwood() {
  const A = blankArea(4242, T.GRASS);
  const { rnd, g, solid, idx, rect, set, sign, clear, tree } = A;
  const objs = A.objs;
  // Snow drifts deepen to the north and west
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cold = (1 - y / H) * 0.6 + (1 - x / W) * 0.5 + (rnd() - 0.5) * 0.3;
    if (cold > 0.75) set(x, y, T.SNOW);
    else if (rnd() < 0.05) set(x, y, T.DIRT);
  }
  // The den: a ring of rock with one way in from the south
  const DX = 9, DY = 6;
  for (let y = DY - 5; y <= DY + 5; y++) for (let x = DX - 6; x <= DX + 6; x++) {
    const d = ((x + 0.5 - DX - 0.5) / 5.5) ** 2 + ((y + 0.5 - DY - 0.5) / 4.5) ** 2;
    if (d < 0.7) set(x, y, T.DIRT);
    else if (d < 1.05 && !(x >= DX - 1 && x <= DX + 1 && y > DY)) set(x, y, T.CLIFF);
  }
  rect(0, 16, 47, 17, T.PATH);              // the trail from Oakwild
  rect(DX - 1, DY + 3, DX + 1, 15, T.PATH); // up to the den
  rect(28, 18, 29, 30, T.PATH);             // down to the hollow
  rect(24, 30, 34, 32, T.DIRT);
  const nearPath = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy));
      if (g[idx(xx, yy)] === T.PATH) return true;
    }
    return false;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (nearPath(x, y) || x >= 44 || (x >= 23 && x <= 35 && y >= 29)) continue;
    if (clear(x, y, [T.GRASS, T.SNOW, T.DIRT], 0) && rnd() < 0.22) tree(x, y, rnd() < 0.75 ? 'pine' : 'tree');
  }
  sign(44, 15, 'Howlwood');
  sign(DX + 2, 15, 'Den');
  const exits = [
    { x: 47, y: 16, to: 'oakwild', tx: 2, ty: 16 },
    { x: 47, y: 17, to: 'oakwild', tx: 2, ty: 17 },
  ];
  const open = [T.GRASS, T.SNOW, T.DIRT];
  const at = (type, pts) => pts.map(([x, y]) => ({ type, ...openNear(g, solid, x, y, open) }));
  const mobs = [
    ...at('wolf_pup', [[38, 13], [40, 20], [36, 21], [41, 12]]),
    ...at('wolf', [[31, 12], [33, 21], [30, 25], [34, 9]]),
    ...at('timber_wolf', [[22, 11], [20, 21], [25, 24], [18, 26]]),
    ...at('dire_wolf', [[12, 20], [8, 24], [14, 28], [6, 19], [27, 31]]),
    { type: 'wolf_alpha', x: DX, y: DY },
  ];
  return { zone: 'howlwood', g, solid, objs, exits, mobs, spawn: { x: 45, y: 16 } };
}

// Port Saltmere: a harbour town on the east coast: cobbled square, houses, two piers into the sea.
// The market board, duel arena and merchants come in later stages.
const SHORE = (y) => 37 + Math.round(Math.sin(y * 0.45) * 1.5 + Math.sin(y * 1.3) * 0.6);
function buildSaltmere() {
  const A = blankArea(7373, T.GRASS);
  const { rnd, g, solid, idx, rect, set, sign, building, tree, clear } = A;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = SHORE(y);
    if (x >= s) set(x, y, T.WATER);
    else if (x >= s - 2) set(x, y, T.SAND);
  }
  rect(0, 16, 15, 17, T.PATH);
  rect(14, 9, 32, 24, T.PLAZA);
  rect(33, 12, 35, 13, T.PLAZA);
  rect(33, 20, 35, 21, T.PLAZA);
  rect(36, 12, 44, 13, T.DOCK);   // north pier
  rect(36, 20, 44, 21, T.DOCK);   // south pier
  // A big hall on the north side of the square (the future market), houses around the rest
  building('house', 19, 3, 9, 5);
  rect(19, 8, 27, 8, T.PLAZA);
  building('house', 13, 4, 4, 3);
  building('house', 29, 4, 4, 3);
  building('house', 8, 9, 4, 3);
  building('house', 8, 21, 4, 3);
  building('cook', 16, 27, 5, 4);
  building('house', 26, 27, 4, 3);
  sign(17, 15, 'Port Saltmere');
  sign(33, 11, 'Docks');
  sign(28, 9, 'Market');
  for (let y = 0; y < H; y++) for (let x = 0; x < 12; x++) {
    const r = rnd();
    if (y >= 13 && y <= 20) continue;
    if (clear(x, y, [T.GRASS]) && r < 0.12) tree(x, y, 'tree');
  }
  // Fishing spots off the end of each pier: they work like the lake's
  for (const [x, y] of [[45, 12], [45, 13]]) {   // one shoal, off the end of the north pier
    if (g[idx(x, y)] === T.WATER) A.objs.push({ kind: 'spot', act: 'fish', verb: 'Fish at', name: 'Fishing spot', x, y, w: 1, h: 1 });
  }
  // The market: two shopkeepers in front of the hall, two stalls, and townsfolk to pickpocket.
  const objs = A.objs;
  place(objs, solid, { kind: 'folk', look: 13, act: 'shop', type: 'general', verb: 'Trade with', name: 'Shopkeeper Wenna', x: 21, y: 9 });
  place(objs, solid, { kind: 'folk', look: 5, act: 'shop', type: 'fish', verb: 'Trade with', name: 'Fishmonger Brask', x: 25, y: 9 });
  place(objs, solid, { kind: 'stall', act: 'thieve', type: 'bakery', verb: 'Steal from', name: 'Bakery stall', x: 16, y: 11 });
  place(objs, solid, { kind: 'stall', act: 'thieve', type: 'fishstall', verb: 'Steal from', name: 'Fish stall', x: 30, y: 11 });
  place(objs, solid, { kind: 'folk', look: 1, act: 'thieve', type: 'sailor', verb: 'Pickpocket', name: 'Sailor', x: 31, y: 19 });
  place(objs, solid, { kind: 'folk', look: 22, act: 'thieve', type: 'sailor', verb: 'Pickpocket', name: 'Sailor', x: 29, y: 14 });
  place(objs, solid, { kind: 'folk', look: 30, act: 'thieve', type: 'merchant', verb: 'Pickpocket', name: 'Merchant', x: 19, y: 19 });
  place(objs, solid, { kind: 'folk', look: 15, act: 'thieve', type: 'harbourmaster', verb: 'Pickpocket', name: 'Harbourmaster', x: 34, y: 10 });
  // Lamplighter Hask gives the Cinder Door quest
  place(objs, solid, { kind: 'folk', look: 7, act: 'hask', verb: 'Talk to', name: 'Lamplighter Hask', x: 15, y: 22 });
  duelArena(A);   // stage 7: the fenced duel arena in the south-east
  // Stage 7: the market board in front of the big hall, between the two shopkeepers.
  place(objs, solid, { kind: 'board', act: 'market', verb: 'Use', name: 'Market board', x: 23, y: 9 });
  // Stage 7 (Embers of the Wyrm): Captain Brack by the south pier, and Lady Vane, a noble with a map in her coat.
  place(objs, solid, { kind: 'folk', look: 9, dress: 'captain', act: 'captain', verb: 'Talk to', name: 'Captain Isolde Brack', x: 34, y: 22 });
  place(objs, solid, { kind: 'folk', look: 3, dress: 'noble', act: 'thieve', type: 'noble', verb: 'Pickpocket', name: 'Lady Vane', x: 24, y: 16 });
  // Magus Corvane sells summoning reagents on the south side of the square, his little frost wyrm curled beside him
  place(objs, solid, { kind: 'folk', look: 1, act: 'shop', type: 'reagents', verb: 'Trade with', name: 'Magus Corvane', x: 26, y: 22 });
  place(objs, solid, { kind: 'frostwyrm', name: 'Frost wyrmling', x: 27, y: 22 });
  const exits = [
    { x: 0, y: 16, to: 'hearthvale', tx: 45, ty: 16 },
    { x: 0, y: 17, to: 'hearthvale', tx: 45, ty: 17 },
  ];
  // How deep the sea is at a point, 0 at the shore to 1 far out: shades the water.
  const depth = (x, y) => Math.max(0, Math.min(1, (x - SHORE(Math.floor(y))) / 8));
  // Reef serpents surface between the piers (stage 6). They never leave the water: shoot them from a pier.
  const mobs = [[41, 16], [43, 17]].map(([x, y]) => ({ type: 'reef_serpent', x, y }));
  return { zone: 'saltmere', g, solid, objs: A.objs, exits, mobs, spawn: { x: 2, y: 16 }, depth };
}

// The Emberwall: open foothills north of town, ending at a great wall of black rock.
// Its gate into the Ashen Reach stays barred until the endgame stage. A trail runs east to Frostspire.
function buildEmberwall() {
  const A = blankArea(9191, T.GRASS);
  const { rnd, g, idx, rect, set, sign, tree, clear } = A;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (y < 12 + Math.sin(x * 0.4) * 1.5 + Math.sin(x * 1.1) * 0.8) set(x, y, T.ASH);
  }
  rect(0, 0, 47, 4, T.CLIFF);
  for (let x = 0; x < W; x++) if (rnd() < 0.4) set(x, 5, T.CLIFF);
  rect(22, 5, 25, 5, T.CLIFF);
  rect(23, 6, 24, 35, T.PATH);
  rect(25, 20, 47, 21, T.PATH);
  sign(25, 7, 'Ashen Reach: beware');
  sign(22, 31, 'Emberwall');
  sign(28, 19, 'Frostspire');
  for (let y = 6; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd();
    if (!clear(x, y, [T.GRASS, T.ASH])) continue;
    if (r < (g[idx(x, y)] === T.GRASS ? 0.12 : 0.03)) tree(x, y, 'tree');
  }
  // The Cinder door: a small door in the black wall west of the gate. Behind it, a hollow in the rock
  // holds the Ember altar. Lamplighter Hask's quest opens it for you.
  const objs = A.objs, solid = A.solid;
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i];
    if (o.kind === 'tree' && o.x >= 8 && o.x <= 12 && o.y >= 5 && o.y <= 8) { objs.splice(i, 1); solid[idx(o.x, o.y)] = 0; }
  }
  rect(8, 1, 12, 3, T.ASH);
  rect(9, 6, 11, 7, T.ASH);
  set(10, 4, T.ASH); set(10, 5, T.ASH);
  place(objs, solid, { kind: 'door', act: 'door', verb: 'Open', name: 'Cinder door', x: 10, y: 5, inside: { x: 10, y: 3 }, outside: { x: 10, y: 6 } });
  place(objs, solid, { kind: 'door', act: 'door', verb: 'Open', name: 'Cinder door', x: 10, y: 4, inside: { x: 10, y: 3 }, outside: { x: 10, y: 6 }, back: true });
  place(objs, solid, { kind: 'altar', type: 'ember', act: 'altar', verb: 'Use', name: 'Ember altar', x: 10, y: 1 });
  // The pyres of the old gods, in a scorched clearing west of the road (stage 6)
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i];
    if (o.kind === 'tree' && o.x >= 14 && o.x <= 22 && o.y >= 24 && o.y <= 33) { objs.splice(i, 1); solid[idx(o.x, o.y)] = 0; }
  }
  rect(15, 25, 21, 32, T.GRASS);
  rect(16, 26, 19, 31, T.ASH);
  sign(20, 25, 'Pyres');
  place(objs, solid, { kind: 'pyre', type: 'aunra', act: 'pyre', verb: 'Offer logs at', name: 'Pyre of Aunra', x: 17, y: 27 });
  place(objs, solid, { kind: 'pyre', type: 'vell', act: 'pyre', verb: 'Offer logs at', name: 'Pyre of Vell', x: 17, y: 30 });
  place(objs, solid, { kind: 'folk', look: 27, act: 'odran', verb: 'Talk to', name: 'Pyrekeeper Odran', x: 20, y: 28 });
  // The great gate in the wall opens into the Ashen Reach (stage 7). It warns before letting you through.
  for (const x of [23, 24]) {
    place(objs, solid, { kind: 'gate', act: 'gate', verb: 'Open', name: 'Ashen gate', x, y: 5, half: x === 23 ? 0 : 1, to: { to: 'ashen', tx: x, ty: 33 } });
  }
  const exits = [
    { x: 23, y: 35, to: 'hearthvale', tx: 23, ty: 2 },
    { x: 24, y: 35, to: 'hearthvale', tx: 24, ty: 2 },
    { x: 47, y: 20, to: 'frostspire', tx: 2, ty: 20 },
    { x: 47, y: 21, to: 'frostspire', tx: 2, ty: 21 },
  ];
  return { zone: 'emberwall', g, solid: A.solid, objs: A.objs, exits, mobs: [], spawn: { x: 23, y: 33 } };
}

// Frostspire: snowfields among the peaks, climbing to a summit in the north-east
// where the Frost altar will stand. Pine logs, ore, wolves and ice spirits come in a later slice.
function buildFrostspire() {
  const A = blankArea(2828, T.CLIFF);
  const { rnd, g, idx, rect, set, sign, tree, clear } = A;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const a = Math.atan2(y - 21, x - 20);
    const wob = 1 + Math.sin(a * 4 + 0.7) * 0.09 + Math.sin(a * 9) * 0.05;
    const valley = ((x - 20) / 19) ** 2 + ((y - 21) / 12) ** 2 < wob;
    const summit = ((x - 39) / 6) ** 2 + ((y - 7) / 5) ** 2 < 1;
    if (valley || summit) set(x, y, T.SNOW);
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const r = rnd();
    if (g[idx(x, y)] !== T.SNOW) continue;
    const nearCliff = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[idx(x + dx, y + dy)] === T.CLIFF);
    if (nearCliff && r < 0.15) set(x, y, T.CLIFF);
  }
  rect(0, 20, 8, 21, T.PATH);
  // Switchback trail up to the summit
  rect(28, 14, 29, 19, T.PATH);
  rect(29, 13, 35, 14, T.PATH);
  rect(34, 9, 35, 13, T.PATH);
  sign(4, 19, 'Frostspire');
  sign(30, 16, 'Summit');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = rnd();
    if (y >= 18 && y <= 23 && x < 10) continue;
    if (clear(x, y, [T.SNOW]) && r < 0.11) tree(x, y, 'pine');
  }
  const objs = A.objs, solid = A.solid;
  objs.push({ kind: 'altar', type: 'frost', act: 'altar', verb: 'Use', name: 'Frost altar', x: 39, y: 6, w: 1, h: 1 });
  solid[6 * W + 39] = 1;
  // Frost-iron breaks through the snow in one outcrop in the north of the valley
  for (const at of clusterTiles(17, 15, 5, (x, y) => clear(x, y, [T.SNOW]))) {
    place(objs, solid, { kind: 'rock', type: 'frost', act: 'mine', verb: 'Mine', name: 'Frost-iron rock', ...at, v: (at.x + at.y) % 3 });
  }
  const exits = [
    { x: 0, y: 20, to: 'emberwall', tx: 45, ty: 20 },
    { x: 0, y: 21, to: 'emberwall', tx: 45, ty: 21 },
  ];
  // Ice spirits drift over the valley; the frost giant guards the foot of the summit trail.
  const mobs = [
    ...[[18, 17], [23, 22], [15, 24], [28, 20], [21, 30]].map(([x, y]) => ({ type: 'ice_spirit', ...openNear(g, solid, x, y, [T.SNOW]) })),
    { type: 'frost_giant', ...openNear(g, solid, 33, 17, [T.SNOW]) },
    // Frost harpies wheel over the valley's edges (stage 6): hard to pin down with a blade, easy prey for arrows
    ...[[12, 12], [9, 28], [33, 28]].map(([x, y]) => ({ type: 'frost_harpy', ...openNear(g, solid, x, y, [T.SNOW]) })),
  ];
  return { zone: 'frostspire', g, solid: A.solid, objs: A.objs, exits, mobs, spawn: { x: 2, y: 20 } };
}

// The Ashen Reach (stage 7): a burnt waste beyond the Emberwall's great gate. Ash and black rock,
// pools and cracks of lava, charred ashwood and ember ore. Old ruins crumble in the west, and the
// crater of the Cinder Wyrm closes the north. Hounds hunt the south, drakes the middle, demons the deep north.
function buildAshen() {
  const A = blankArea(6161, T.ASH);
  const { rnd, g, solid, idx, rect, set, sign, clear } = A;
  const objs = A.objs;
  // Black rock along the edges, ragged on the inside
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = Math.min(x, W - 1 - x, y, H - 1 - y);
    if (e === 0 || (e === 1 && rnd() < 0.5)) set(x, y, T.CLIFF);
  }
  // The crater rim bulges down from the top; its doors face a small landing at the end of the trail
  for (let y = 0; y < 5; y++) for (let x = 0; x < W; x++) {
    if (((x - 23.5) / 9) ** 2 + ((y + 1) / 4.5) ** 2 < 1) set(x, y, T.CLIFF);
  }
  rect(22, 3, 25, 3, T.DIRT);
  // The trail from the gate up to the crater
  rect(23, 4, 24, 35, T.DIRT);
  // Lava: a few pools and a broken crack running east
  const pool = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1) set(x, y, T.LAVA);
    }
  };
  pool(36, 9, 3.5, 2.2); pool(10, 27, 3, 2); pool(38, 26, 2.5, 1.8); pool(30, 17, 2, 1.4); pool(17, 10.5, 1.6, 1.2);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    if (t > 0.42 && t < 0.58) continue;   // a gap to cross
    set(Math.round(29 + t * 15), Math.round(31 - t * 8 + Math.sin(t * 9) * 1.2), T.LAVA);
  }
  // The ruins: cracked paving inside a broken wall
  const inRuins = (x, y) => x >= 4 && x <= 14 && y >= 8 && y <= 16;
  for (let y = 9; y <= 15; y++) for (let x = 5; x <= 13; x++) if (rnd() < 0.65) set(x, y, T.PLAZA);
  // Outcrops of black rock and charred ashwood trees, away from the trail, the ruins and the crater landing
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const r = rnd(), v = rnd();
    if (Math.abs(x - 23.5) < 3.5 || inRuins(x, y) || (y < 6 && x > 18 && x < 29) || (y > 30 && Math.abs(x - 23.5) < 6)) continue;
    if (!clear(x, y, [T.ASH])) continue;
    if (r < 0.025) { set(x, y, T.CLIFF); if (v < 0.5) set(x + 1, y, T.CLIFF); }
    else if (r < 0.075) {
      objs.push({ kind: 'tree', type: 'ashwood', act: 'chop', verb: 'Chop', name: 'Ashwood', x, y, w: 1, h: 1, v: Math.floor(v * 4) });
      solid[idx(x, y)] = 1;
    }
  }
  // Broken walls around the ruins, with gaps to walk through
  for (let x = 4; x <= 14; x++) for (const y of [8, 16]) if (rnd() < 0.6 && x !== 9) place(objs, solid, { kind: 'ruin', x, y, v: (x * 3 + y) % 4 });
  for (let y = 9; y <= 15; y++) for (const x of [4, 14]) if (rnd() < 0.6 && y !== 12) place(objs, solid, { kind: 'ruin', x, y, v: (x + y * 3) % 4 });
  // Three locked chests left in the ruins (opened with Thieving)
  for (const [x, y] of [[6, 10], [12, 10], [9, 14]]) {
    set(x, y, T.PLAZA);
    place(objs, solid, { kind: 'chest', act: 'chest', type: 'ruin', verb: 'Pick the lock of', name: 'Locked chest', x, y });
  }
  // Ember ore breaks through the ash in one seam east of the trail, between the lava pools
  for (const at of clusterTiles(34, 14, 5, (x, y) => clear(x, y, [T.ASH]))) {
    place(objs, solid, { kind: 'rock', type: 'ember', act: 'mine', verb: 'Mine', name: 'Ember rock', ...at, v: (at.x + at.y) % 3 });
  }
  // The crater doors, set in the rim at the top of the trail
  for (const x of [23, 24]) place(objs, solid, { kind: 'door', act: 'crater', verb: 'Open', name: 'Crater door', x, y: 2 });
  sign(26, 32, 'Ashen Reach');
  sign(15, 12, 'Ruins');
  sign(26, 5, 'Crater');
  const exits = [
    { x: 23, y: 35, to: 'emberwall', tx: 23, ty: 7 },
    { x: 24, y: 35, to: 'emberwall', tx: 24, ty: 7 },
  ];
  const open = [T.ASH, T.DIRT];
  const mobs = [
    ...[[14, 30], [33, 31], [17, 25], [31, 24], [41, 31]].map(([x, y]) => ({ type: 'ash_hound', ...openNear(g, solid, x, y, open) })),
    ...[[12, 19], [36, 18], [20, 15], [41, 14]].map(([x, y]) => ({ type: 'drake', ...openNear(g, solid, x, y, open) })),
    ...[[15, 5], [32, 6], [39, 5], [9, 4]].map(([x, y]) => ({ type: 'fire_demon', ...openNear(g, solid, x, y, open) })),
  ];
  return { zone: 'ashen', g, solid, objs, exits, mobs, spawn: { x: 23, y: 33 } };
}

// ---------- stage 7: the Cinder Wyrm's lair (agent WYRM) ----------
// A lava cavern under the crater. A tunnel climbs in from the south (and back out to the Ashen Reach);
// a river of lava crosses the cave under one stone bridge, and the wyrm sleeps on a scorched rise in the north.
function buildLair() {
  const A = blankArea(4242, T.CLIFF);
  const { rnd, g, solid, idx, rect, set, sign } = A;
  const objs = A.objs;
  // The cave: a ragged bowl of ash
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const a = Math.atan2(y - 15, x - 24);
    const wob = 1 + Math.sin(a * 5 + 1.3) * 0.08 + Math.sin(a * 11) * 0.04 + (rnd() - 0.5) * 0.05;
    if (((x - 24) / 21) ** 2 + ((y - 15) / 12.5) ** 2 < wob) set(x, y, T.ASH);
  }
  // The tunnel in from the south
  rect(22, 26, 25, 35, T.ASH);
  rect(23, 25, 24, 35, T.DIRT);
  // A river of lava across the cave, and pools in the corners
  for (let x = 1; x < W - 1; x++) {
    const yc = 20 + Math.round(Math.sin(x * 0.35) * 1.2);
    for (let y = yc; y <= yc + 1; y++) if (g[idx(x, y)] === T.ASH) set(x, y, T.LAVA);
  }
  const pool = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 && g[idx(x, y)] === T.ASH) set(x, y, T.LAVA);
    }
  };
  pool(10, 10, 3, 2.2); pool(38, 9, 3.2, 2); pool(11, 25, 2.5, 1.6); pool(37, 25, 2.6, 1.6); pool(6, 16, 1.6, 2.4); pool(42, 16, 1.6, 2.4);
  // The stone bridge, and the path up to the wyrm's rise
  rect(22, 17, 25, 25, T.DIRT);
  const den = { x: 24, y: 9 };
  for (let y = 4; y <= 14; y++) for (let x = 17; x <= 31; x++) {
    if (((x - den.x) / 6.5) ** 2 + ((y - den.y) / 4.5) ** 2 < 1) set(x, y, T.FORGE);
  }
  // Pillars of black rock, away from the bridge, the tunnel and the den
  for (let y = 3; y < 28; y++) for (let x = 3; x < W - 3; x++) {
    const r = rnd();
    if (g[idx(x, y)] !== T.ASH || Math.abs(x - 23.5) < 4 || ((x - den.x) / 9) ** 2 + ((y - den.y) / 6.5) ** 2 < 1) continue;
    if (r < 0.03) set(x, y, T.CLIFF);
  }
  sign(26, 30, 'Lair');
  const exits = [
    { x: 23, y: 35, to: 'ashen', tx: 23, ty: 4 },
    { x: 24, y: 35, to: 'ashen', tx: 24, ty: 4 },
  ];
  const mobs = [{ type: 'cinder_wyrm', ...den }];
  return { zone: 'lair', g, solid, objs, exits, mobs, spawn: { x: 23, y: 32 } };
}

// ---------- stage 8: the Deeps, three floors under Copperdeep ----------
// Chambers of dark stone joined by tunnels. Each floor is entered from the east edge and leads on from
// the west edge; the third floor ends in the Gloam Warden's hall. Glowcaps grow on the first floor,
// deep crystal breaks through the walls of the second.
export const DEEPS_ENTRY = { to: 'deeps1', tx: 45, ty: 17 };   // where the Copperdeep tunnel mouth leads
function buildDeeps(floor) {
  const A = blankArea(8080 + floor * 101, T.CLIFF);
  const { rnd, g, solid, idx, set, sign, clear } = A;
  const objs = A.objs;
  const keep = new Uint8Array(W * H);   // tunnel middles: nothing may be placed on or beside them
  const room = (cx, cy, rx, ry) => {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const a = Math.atan2(y - cy, x - cx);
      const wob = 1 + Math.sin(a * 3 + cx) * 0.1 + Math.sin(a * 7 + cy) * 0.06;
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < wob) set(x, y, T.DEEP);
    }
  };
  const tunnel = ([x0, y0], [x1, y1]) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = Math.round(x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 2 + x0) * (n > 16 ? 1.5 : 0));
      const y = Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 3 + y0) * (n > 16 ? 1 : 0));
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) { set(x + dx, y + dy, T.DEEP); keep[idx(x + dx, y + dy)] = 1; }
      }
    }
  };
  const PLAN = {
    1: { rooms: [[38, 17, 7, 5], [26, 11, 8, 5], [24, 25, 8, 5], [11, 18, 8, 6]], links: [[0, 1], [0, 2], [1, 3], [2, 3]] },
    2: { rooms: [[39, 18, 6, 6], [27, 8, 8, 5], [28, 27, 9, 5], [13, 17, 9, 7]], links: [[0, 1], [0, 2], [1, 3], [2, 3]] },
    3: { rooms: [[39, 18, 5, 4], [19, 16, 14, 11]], links: [[0, 1]] },
  }[floor];
  for (const r of PLAN.rooms) room(...r);
  const mid = (i) => [PLAN.rooms[i][0], PLAN.rooms[i][1]];
  for (const [a, b] of PLAN.links) tunnel(mid(a), mid(b));
  tunnel([47, 17], mid(0));
  if (floor < 3) tunnel(mid(PLAN.rooms.length - 1), [0, 17]);
  // Exits: east goes back up, west goes further down
  const up = floor === 1 ? { to: 'copperdeep', tx: 6, ty: 17 } : { to: `deeps${floor - 1}`, tx: 2 };
  const exits = [];
  for (const y of [16, 17, 18]) {
    exits.push({ x: 47, y, ...up, ty: up.ty ?? y });
    if (floor < 3) exits.push({ x: 0, y, to: `deeps${floor + 1}`, tx: 45, ty: y });
  }
  const spot = (pred, tries = 3000) => {
    for (let k = 0; k < tries; k++) {
      const x = 2 + Math.floor(rnd() * (W - 4)), y = 2 + Math.floor(rnd() * (H - 4));
      if (!clear(x, y, [T.DEEP])) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (keep[idx(x + dx, y + dy)]) { near = true; break; }
      if (!near && pred(x, y)) return { x, y };
    }
    return null;
  };
  // Glowcap clusters (picked by hand) and deep crystal (Mining 28), each grown together in one chamber (two groves on the first floor)
  const within = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  const caps = { 1: 9, 2: 3, 3: 3 }[floor];
  const capsAt = { 1: (x, y) => within(24, 25, 9)(x, y) || within(26, 9, 6)(x, y), 2: within(28, 27, 7), 3: within(22, 23, 7) }[floor];
  for (let i = 0; i < caps; i++) {
    const at = spot(capsAt, 6000);
    if (at) place(objs, solid, { kind: 'glowcap', act: 'pick', verb: 'Pick', name: 'Glowcaps', ...at, v: Math.floor(rnd() * 3) });
  }
  const crystals = { 1: 0, 2: 6, 3: 2 }[floor];
  const crystalAt = { 1: null, 2: within(13, 17, 7), 3: (x) => x > 30 }[floor];
  for (let i = 0; i < crystals; i++) {
    const at = spot(crystalAt, 6000);
    if (at) place(objs, solid, { kind: 'rock', type: 'deepcrystal', act: 'mine', verb: 'Mine', name: 'Deep crystal', ...at, v: Math.floor(rnd() * 3) });
  }
  // Old miners' lanterns near the way in
  for (const [x, y] of floor === 1 ? [[44, 14], [44, 20]] : [[44, 15]]) {
    const at = openNear(g, solid, x, y, [T.DEEP]);
    if (!keep[idx(at.x, at.y)]) place(objs, solid, { kind: 'lantern', ...at });
  }
  const labels = { 1: 'Glowcap Hollow', 2: 'Crystal Galleries', 3: "Warden's Hall" };
  const sat = openNear(g, solid, 43, 13, [T.DEEP]);
  if (!keep[idx(sat.x, sat.y)]) sign(sat.x, sat.y, labels[floor]);
  const open = [T.DEEP];
  const homes = {
    1: [['gloam_crawler', 26, 10], ['gloam_crawler', 30, 13], ['gloam_crawler', 22, 26], ['gloam_crawler', 27, 24], ['gloam_crawler', 10, 16], ['gloam_crawler', 13, 21]],
    2: [['gloam_crawler', 37, 21], ['gloam_crawler', 25, 7], ['stone_sentinel', 30, 9], ['stone_sentinel', 27, 28], ['stone_sentinel', 12, 14], ['stone_sentinel', 15, 21], ['gloam_crawler', 31, 26]],
    3: [['stone_sentinel', 32, 14], ['stone_sentinel', 32, 19], ['gloam_warden', 13, 15]],
  }[floor];
  const mobs = homes.map(([type, x, y]) => ({ type, ...openNear(g, solid, x, y, open) }));
  return { zone: `deeps${floor}`, g, solid, objs, exits, mobs, spawn: { x: 45, y: 17 } };
}

// ---------- stage 7: the duel arena in Port Saltmere ----------
// A sand pit inside a wooden fence (x0..x1, y0..y1 are the fence). Duellists are brought in by the
// server and leave through the gate on the west side, which gives up the duel.
export const ARENA = {
  zone: 'saltmere', x0: 30, y0: 26, x1: 35, y1: 34, gate: { x: 30, y: 30 },
  spots: [{ x: 31, y: 30 }, { x: 34, y: 30 }],   // where the two duellists start
  out: [{ x: 29, y: 30 }, { x: 29, y: 32 }],     // where they stand after the duel
};
function duelArena(A) {
  const { x0, y0, x1, y1, gate } = ARENA;
  A.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, T.DIRT);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
    if (x === gate.x && y === gate.y) continue;
    const corner = (x === x0 || x === x1) && (y === y0 || y === y1);
    place(A.objs, A.solid, { kind: 'fence', x, y, link: corner ? 'c' : y === y0 || y === y1 ? 'h' : 'v' });
  }
  place(A.objs, A.solid, { kind: 'fence', x: gate.x, y: gate.y, link: 'gate', act: 'arena', verb: 'Use', name: 'Arena gate' });
  A.sign(x0 - 1, y0 - 1, 'Duel arena');
}

export function walkable(map, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= W || y >= H) return false;
  const i = y * W + x;
  return !map.solid[i] && map.g[i] !== T.WATER && map.g[i] !== T.CLIFF && map.g[i] !== T.LAVA;
}

// The clickable thing (banker, furnace, anvil...) covering a tile, if any.
export function objectAt(map, x, y) {
  for (const o of map.objs) {
    if (o.act && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) return o;
  }
  return null;
}

// True when a tile touches an object's footprint (sides or corners).
export function isNextTo(o, x, y) {
  return x >= o.x - 1 && x <= o.x + o.w && y >= o.y - 1 && y <= o.y + o.h;
}

// Breadth-first path with 8-way moves (no cutting corners).
// If the target is blocked (a tree, a building), walks to the nearest open tile next to it.
// Returns the steps after the start, or [] when there is no way there.
export function findPath(map, sx, sy, tx, ty) {
  const goals = new Set();
  if (walkable(map, tx, ty)) goals.add(ty * W + tx);
  // Clicked a roof or the middle of the lake: aim for the closest open ring of tiles around it.
  for (let r = 1; r <= 5 && !goals.size; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && walkable(map, tx + dx, ty + dy)) goals.add((ty + dy) * W + tx + dx);
    }
  }
  return pathToGoals(map, sx, sy, goals);
}

// Path to an open tile touching (x, y) but not on it: for walking up to a monster.
export function pathBeside(map, sx, sy, x, y) {
  const goals = new Set();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && walkable(map, x + dx, y + dy)) goals.add((y + dy) * W + x + dx);
  }
  return pathToGoals(map, sx, sy, goals);
}

// Path to any open tile beside an object, whichever is closest.
export function pathToObject(map, sx, sy, o) {
  const goals = new Set();
  for (let y = o.y - 1; y <= o.y + o.h; y++) for (let x = o.x - 1; x <= o.x + o.w; x++) {
    if (walkable(map, x, y)) goals.add(y * W + x);
  }
  return pathToGoals(map, sx, sy, goals);
}

function pathToGoals(map, sx, sy, goals) {
  const start = sy * W + sx;
  if (!goals.size || goals.has(start)) return [];
  const prev = new Int32Array(W * H).fill(-1);
  prev[start] = start;
  const queue = [start];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cx = cur % W, cy = (cur - cx) / W;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (!walkable(map, nx, ny)) continue;
      if (dx && dy && (!walkable(map, cx + dx, cy) || !walkable(map, cx, cy + dy))) continue;
      const ni = ny * W + nx;
      if (prev[ni] !== -1) continue;
      prev[ni] = cur;
      if (goals.has(ni)) {
        const path = [];
        for (let p = ni; p !== start; p = prev[p]) path.push([p % W, Math.floor(p / W)]);
        return path.reverse();
      }
      queue.push(ni);
    }
  }
  return [];
}

// ---------- decorations: flesh out each area (added after the trees are thinned, so nothing else moves) ----------
// { kind: 'deco', type, v, solid }: nothing clickable. Flat things (grass, ferns, reeds, shells...) can be
// walked over. Solid ones (bushes, barrels, braziers...) block their tile, but only where every tile round
// them stays open, and a hand-placed one is dropped if it would cut any tile off from the area's spawn.
const DECO_HAND = {
  hearthvale: [
    ['lantern', 18, 12], ['lantern', 29, 12], ['lantern', 18, 21], ['lantern', 29, 21],
    ['planter', 21, 15, 0], ['planter', 26, 15, 2], ['planter', 30, 6, 1], ['planter', 12, 22, 0],
    ['barrel', 31, 12, 1], ['barrel', 31, 13, 0], ['crate', 16, 11, 1], ['crate', 16, 12, 0], ['barrel', 17, 6, 1],
    ['hay', 8, 20], ['cart', 9, 22], ['woodpile', 37, 20], ['crate', 37, 13, 0],
  ],
  oakwild: [['tent', 6, 14, 1], ['campfire', 5, 19], ['log', 4, 21], ['woodpile', 7, 19]],
  saltmere: [
    ['barrel', 14, 9, 1], ['barrel', 14, 10, 0], ['crate', 14, 24, 1], ['crate', 15, 24, 0], ['nets', 34, 18], ['anchor', 33, 25],
    ['barrel', 32, 24, 0], ['lantern', 35, 11], ['lantern', 35, 22], ['cart', 18, 25],
  ],
  emberwall: [['brazier', 22, 7], ['brazier', 25, 9], ['brazier', 16, 25], ['brazier', 21, 32], ['cairn', 29, 19], ['bones', 30, 8, 0]],
  frostspire: [['snowman', 6, 23], ['cairn', 33, 16, 1], ['cairn', 36, 9, 1], ['campfire', 6, 18]],
  copperdeep: [['minecart', 33, 13], ['crate', 37, 13, 1], ['crate', 38, 13, 0], ['barrel', 36, 18, 0], ['woodpile', 41, 17]],
  ashen: [['brazier', 22, 30], ['brazier', 25, 30], ['bones', 9, 12, 0], ['bones', 26, 20, 0]],
  lair: [['bones', 20, 14, 0], ['bones', 29, 12, 0], ['bones', 26, 27, 1]],
};
// What grows or lies about on each kind of ground: [type, chance per tile, solid, variants]
const DECO_SCATTER = {
  hearthvale: { [T.GRASS]: [['tuft', 0.035], ['bush', 0.012, 1, 3], ['mush', 0.006, 0, 3], ['boulder', 0.004, 1, 2]], [T.FLOWER]: [['tuft', 0.03]], shore: ['reeds', 0.4], water: ['lily', 0.3] },
  oakwild: { [T.GRASS]: [['fern', 0.06, 0, 2], ['bush', 0.07, 1, 3], ['mush', 0.02, 0, 3], ['log', 0.006, 1, 2], ['boulder', 0.006, 1, 2], ['tuft', 0.03]], [T.FLOWER]: [['fern', 0.04, 0, 2]] },
  saltmere: { [T.SAND]: [['shells', 0.3, 0, 2], ['drift', 0.07]], [T.GRASS]: [['tuft', 0.04], ['bush', 0.01, 1, 3]] },
  emberwall: { [T.ASH]: [['scorch', 0.04, 0, 2], ['boulder', 0.01, 1, 2], ['bones', 0.008, 0, 2]], [T.GRASS]: [['tuft', 0.04], ['bush', 0.012, 1, 3], ['boulder', 0.006, 1, 2]] },
  frostspire: { [T.SNOW]: [['snowdrift', 0.05, 0, 2], ['icespike', 0.01, 1], ['snowrock', 0.008, 1]] },
  copperdeep: { [T.DIRT]: [['pebbles', 0.05, 0, 3], ['boulder', 0.008, 1, 2]], [T.GRASS]: [['tuft', 0.05]] },
  ashen: { [T.ASH]: [['scorch', 0.05, 0, 2], ['bones', 0.012, 0, 2], ['pebbles', 0.02, 0, 3]] },
  lair: { [T.ASH]: [['scorch', 0.06, 0, 2], ['bones', 0.01, 0, 2]] },
  gelmire: { [T.GRASS]: [['tuft', 0.05], ['mush', 0.02, 0, 3], ['bush', 0.012, 1, 3]], [T.FLOWER]: [['tuft', 0.03]], [T.DIRT]: [['pebbles', 0.04, 0, 3]], [T.ASH]: [['scorch', 0.05, 0, 2], ['bones', 0.008, 0, 2]],
    [T.SAND]: [['pebbles', 0.03, 0, 3]], shore: ['reeds', 0.45], water: ['lily', 0.25] },
  howlwood: { [T.GRASS]: [['fern', 0.05, 0, 2], ['bush', 0.03, 1, 3], ['log', 0.008, 1, 2], ['bones', 0.008, 0, 2], ['tuft', 0.03]], [T.SNOW]: [['snowdrift', 0.05, 0, 2], ['snowrock', 0.008, 1]],
    [T.DIRT]: [['bones', 0.02, 0, 2], ['pebbles', 0.03, 0, 3]] },
  deeps1: { [T.DEEP]: [['glowshroom', 0.03], ['pebbles', 0.03, 0, 3], ['stalagmite', 0.012, 1, 2]] },
  deeps2: { [T.DEEP]: [['crystal', 0.035, 0, 2], ['pebbles', 0.03, 0, 3], ['stalagmite', 0.012, 1, 2]] },
  deeps3: { [T.DEEP]: [['crystal', 0.02, 0, 2], ['bones', 0.01, 0, 2], ['stalagmite', 0.01, 1, 2]] },
};
const DECO_SOLID = new Set(['bush', 'boulder', 'snowrock', 'log', 'planter', 'barrel', 'crate', 'hay', 'woodpile', 'cart', 'nets', 'anchor', 'tent', 'campfire', 'brazier', 'snowman', 'icespike', 'minecart', 'stalagmite', 'cairn', 'lantern']);
// How many open tiles can be reached from the spawn
function reachCount(m) {
  const seen = new Uint8Array(W * H), q = [m.spawn.y * W + m.spawn.x];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % W, cy = (c - cx) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cx + dx, y = cy + dy, k = y * W + x;
      if (walkable(m, x, y) && !seen[k]) { seen[k] = 1; q.push(k); }
    }
  }
  return q.length;
}
function decorate(m) {
  const { g, solid, objs } = m, idx = (x, y) => y * W + x;
  const taken = new Uint8Array(W * H);   // anything at all on the tile, solid or not
  for (const o of objs) for (let y = o.y; y < o.y + (o.h || 1); y++) for (let x = o.x; x < o.x + (o.w || 1); x++) if (x >= 0 && y >= 0 && x < W && y < H) taken[idx(x, y)] = 1;
  const near = (x, y, pts, r) => pts.some((p) => Math.abs(p.x - x) <= r && Math.abs(p.y - y) <= r);
  const keepClear = [...m.exits, m.spawn, ...m.mobs.map((mb) => ({ x: mb.x, y: mb.y }))];
  const add = (type, x, y, v = 0) => {
    const o = type === 'lantern' ? { kind: 'lantern', x, y, w: 1, h: 1 } : { kind: 'deco', type, x, y, w: 1, h: 1, v, solid: DECO_SOLID.has(type) || undefined };
    objs.push(o); taken[idx(x, y)] = 1;
    if (DECO_SOLID.has(type)) solid[idx(x, y)] = 1;
    return o;
  };
  // 1. Hand-placed things: only on open ground, and never cutting anything off
  let reach = reachCount(m);
  for (const [type, x, y, v] of DECO_HAND[m.zone] || []) {
    const i = idx(x, y);
    if (!walkable(m, x, y) || taken[i] || near(x, y, keepClear, 0) || exitAt(m, x, y)) continue;
    const o = add(type, x, y, v);
    if (!DECO_SOLID.has(type)) continue;
    const r = reachCount(m);
    if (r === reach - 1) reach = r;
    else { objs.splice(objs.indexOf(o), 1); solid[i] = 0; taken[i] = 0; }
  }
  // 2. Scattered things, picked by a fixed hash of each tile so the maps stay the same every time
  const S = DECO_SCATTER[m.zone];
  if (!S) return m;
  let salt = 0;
  for (const ch of m.zone) salt = (salt * 31 + ch.charCodeAt(0)) | 0;
  const road = [T.PATH, T.PLAZA, T.DOCK, T.FORGE];
  const beside = (x, y, kinds) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && kinds.includes(g[idx(x + dx, y + dy)]));
  const ringOpen = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (!walkable(m, xx, yy) || road.includes(g[idx(xx, yy)]) || exitAt(m, xx, yy)) return false;
    }
    return true;
  };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = idx(x, y), t = g[i];
    if (taken[i]) continue;
    const r = hash01(x, y, salt + 991), v = Math.floor(hash01(x, y, salt + 17) * 4);
    // Lily pads float on the water by the shore; reeds grow on the shore by the water
    if (S.water && t === T.WATER && beside(x, y, [T.SAND])) { if (r < S.water[1]) add(S.water[0], x, y, v); continue; }
    if (S.shore && t === T.SAND && beside(x, y, [T.WATER]) && !near(x, y, keepClear, 1)) { if (r < S.shore[1]) add(S.shore[0], x, y, v); continue; }
    if (!walkable(m, x, y) || near(x, y, keepClear, 1)) continue;
    let acc = 0;
    for (const [type, chance, isSolid, variants = 1] of S[t] || []) {
      acc += chance;
      if (r >= acc) continue;
      if (isSolid && (!ringOpen(x, y) || beside(x, y, road))) break;
      add(type, x, y, v % variants);
      break;
    }
  }
  return m;
}
