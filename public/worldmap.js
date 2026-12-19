// The world map (M, or the map button beside the minimap): every area as a card laid out roughly
// where it lies, joined by its roads. Pick one to read what it is about: its level range, what lives
// there, the people and places worth finding, what you can gather, and where its roads lead.
// Everything but the short write-ups is read from the shared maps, so new areas show up on their own.
import { ZONES, buildMap } from '/shared/map.js';
import { MONSTERS, DEATH, calmIn } from '/shared/game.js';
import { zoneImage, NPC_KINDS } from '/minimap.js';

// col, row on the map; under: below ground. Text is ours, written for each area.
export const ZONE_INFO = {
  lair: { at: [2, 0], tag: 'Lair of a sleeping dragon',
    about: 'A molten cavern under the Ashen Reach where the Cinder Wyrm sleeps. Bring a party, food and your best gear.',
    tip: 'Reached through the Crater door at the north end of the Ashen Reach, once Captain Brack\'s quest opens it.' },
  ashen: { at: [2, 1], tag: 'Burnt ruins, high danger',
    about: 'Scorched ruins guarded by ash hounds, drakes and fire demons. Ashwood trees and ember ore grow here.',
    tip: 'Harsh rules: if you fall here, your bag AND your worn gear drop where you died. Locked chests hide in the ruins.' },
  emberwall: { at: [2, 2], tag: 'Pyres and the gods of fire',
    about: 'Cliffs above Hearthvale. Pyrekeeper Odran tends the pyres of Aunra and Vell: feed them logs for a blessing.',
    tip: 'The Ashen gate to the north leads to the Ashen Reach. A trail east climbs to Frostspire.' },
  frostspire: { at: [3, 2], tag: 'Snowy peaks',
    about: 'Wind-scoured peaks with pine trees and frost ore. Ice spirits, frost harpies and a frost giant roam the snow.',
    tip: 'The Frost altar sits high in the north-east.' },
  howlwood: { at: [0, 3], tag: 'Wolf country',
    about: 'A dark pine forest run by wolf packs. Attack one wolf and the rest of its pack joins in.',
    tip: 'Greymaw the Alpha waits in the rocky den to the north-west and howls for help. Its pelt makes the Alpha cloak.' },
  oakwild: { at: [1, 3], tag: 'Old woods',
    about: 'Oak woods west of the village, with wild boars and grey wolves. Fletcher Rowan makes bows and arrows.',
    tip: 'Practise at the straw target, and rebuild creatures at the Summoning laboratory in the western clearing. A trail west leads into the Howlwood.' },
  hearthvale: { at: [2, 3], tag: 'Home village, safe',
    about: 'Where every journey starts: the bank, furnace, anvil, cooking range and crafting bench, the Hearth Board\'s daily jobs and Elder Maren.',
    tip: 'Roads lead to every corner of the world from here. Ferryman Ossel rows you across the pond to Tidecall Isle.' },
  saltmere: { at: [3, 3], tag: 'Port town and market',
    about: 'A busy harbour with shops, the fish and bakery stalls and the market board where players trade.',
    tip: 'Magus Corvane sells summoning reagents on the square. Pickpocket the townsfolk for Thieving, and challenge other players to duels on the docks.' },
  copperdeep: { at: [1, 4], tag: 'Mines',
    about: 'A mining hollow full of copper and rune essence, watched by cave spiders.',
    tip: 'The Tunnel mouth in the west leads down into the Deeps.' },
  gelmire: { at: [3, 4], tag: 'The slime marsh',
    about: 'A marsh split into fire, water, earth and air corners, with slimes from level 2 to 30. Each element has a weakness.',
    tip: 'Every slime can drop prism gel for the prismatic staff; Gelwright Pell upgrades it. The Slime Overlord waits in the eastern pool.' },
  deeps1: { at: [2, 5], under: true, tag: 'Underground, floor 1',
    about: 'Glowing caverns below Copperdeep, crawling with gloam crawlers. Pick glowcaps from the cave floor.',
    tip: 'Each party gets its own copy of the Deeps. The way down to the next floor is in the west.' },
  deeps2: { at: [1, 5], under: true, tag: 'Underground, floor 2',
    about: 'Crystal galleries with deep crystal to mine, guarded by gloam crawlers and stone sentinels.', tip: 'Keep heading west to go deeper.' },
  deeps3: { at: [0, 5], under: true, tag: 'Underground, floor 3',
    about: 'The Warden\'s Hall, the bottom of the Deeps, where the Gloam Warden keeps watch.', tip: 'The Gloam Warden is a boss: come as a party.' },
};

const TREE_NAMES = { oak: 'Oak trees', willow: 'Willow trees', pine: 'Pine trees', ashwood: 'Ashwood trees', tree: 'Trees' };
const ROCK_NAMES = { copper: 'Copper ore', essence: 'Rune essence', frost: 'Frost ore', ember: 'Ember ore', deepcrystal: 'Deep crystal' };
const PLACE_KINDS = new Set(['npc', 'person', 'folk', 'furnace', 'anvil', 'range', 'bench', 'well', 'altar', 'hboard', 'mirror', 'boat',
  'cave', 'obelisk', 'target', 'pyre', 'gate', 'door', 'chest', 'stall', 'board', 'glowcap']);
const RULES = { gentle: 'Safe: you keep your things if you fall', medium: 'Fall here and your bag drops (gear stays on)', harsh: 'Fall here and your bag and gear drop' };

// What an area holds, worked out from its map
const sums = {};
export function zoneSummary(z) {
  if (sums[z]) return sums[z];
  const m = buildMap(z);
  const mobs = new Map();
  for (const sp of m.mobs || []) {
    const M = MONSTERS[sp.type];
    if (!M) continue;
    const k = M.name;
    const e = mobs.get(k) || { name: M.name, level: M.level, n: 0, boss: !!M.boss, aggro: !!M.aggro && !calmIn(sp.type, z), at: [] };
    e.n++; e.at.push([sp.x, sp.y]); mobs.set(k, e);
  }
  const creatures = [...mobs.values()].sort((a, b) => a.level - b.level);
  const levels = creatures.map((c) => c.level);
  const places = new Map();
  for (const o of m.objs) {
    if (!PLACE_KINDS.has(o.kind) || !o.name) continue;
    const e = places.get(o.name) || { name: o.name, kind: o.kind, n: 0, x: o.x, y: o.y, npc: NPC_KINDS.has(o.kind) };
    e.n++; places.set(o.name, e);
  }
  const res = new Map();
  for (const o of m.objs) {
    const name = o.kind === 'tree' ? TREE_NAMES[o.type] || 'Trees' : o.kind === 'rock' ? ROCK_NAMES[o.type] || 'Ore' : o.kind === 'spot' ? 'Fishing spots' : o.kind === 'glowcap' ? 'Glowcaps' : null;
    if (name) res.set(name, (res.get(name) || 0) + 1);
  }
  const ways = [...new Set(m.exits.map((e) => e.to))].filter((t) => ZONES[t]);
  if (m.objs.some((o) => o.act === 'deeps')) ways.push('deeps1');
  if (m.objs.some((o) => o.act === 'crater')) ways.push('lair');
  sums[z] = { m, creatures, minLv: levels.length ? Math.min(...levels) : 0, maxLv: levels.length ? Math.max(...levels) : 0,
    places: [...places.values()], resources: [...res.entries()], ways: [...new Set(ways)], rule: DEATH[z] || 'gentle' };
  return sums[z];
}
// Every road between two areas, once
export function worldLinks() {
  const seen = new Set(), out = [];
  for (const z of Object.keys(ZONE_INFO)) for (const t of zoneSummary(z).ways) {
    const k = [z, t].sort().join('|');
    if (!seen.has(k) && ZONE_INFO[t]) { seen.add(k); out.push([z, t]); }
  }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COLW = 150, ROWH = 98, PADX = 14, PADY = 14, CARDW = 132, CARDH = 84;
let win = null, picked = null, here = null, onWalk = null, youAt = null;
const thumbs = {};
function thumb(z) { return thumbs[z] || (thumbs[z] = zoneImage(zoneSummary(z).m)); }
function band(s) { return s.maxLv ? (s.minLv === s.maxLv ? `Level ${s.minLv}` : `Levels ${s.minLv}–${s.maxLv}`) : 'No monsters'; }
function danger(s) { return !s.maxLv ? 'safe' : s.maxLv < 15 ? 'low' : s.maxLv < 28 ? 'mid' : 'high'; }

export function worldMapOpen() { return !!win && !win.hidden; }
export function closeWorldMap() { if (win) win.hidden = true; }
// Open the map on the area you are in (or toggle it shut)
export function toggleWorldMap(zone, opts = {}) {
  if (worldMapOpen()) { closeWorldMap(); return; }
  here = zone; picked = ZONE_INFO[zone] ? zone : 'hearthvale'; onWalk = opts.onClose || null; youAt = opts.you || null;
  if (!win) build();
  win.hidden = false;
  drawGraph(); showZone(picked); fit();
  win.querySelector('.wm-close').focus();
}

function build() {
  win = document.createElement('div');
  win.id = 'worldmap'; win.hidden = true;
  win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'World map');
  win.innerHTML = '<header><h2>Map of the world</h2><span class="wm-key"><i class="k-you"></i>You <i class="k-npc"></i>People <i class="k-mob"></i>Monsters <i class="k-boss"></i>Boss <i class="k-exit"></i>Way out</span>'
    + '<button type="button" class="wm-close" aria-label="Close the map">&times;</button></header>'
    + '<div class="wm-body"><div class="wm-fit"><div class="wm-graph"><svg class="wm-roads" aria-hidden="true"></svg><div class="wm-under">Underground</div></div></div><article class="wm-info"></article></div>';
  document.getElementById('app').append(win);
  win.querySelector('.wm-close').addEventListener('click', closeWorldMap);
  win.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'm' || e.key === 'M') { e.preventDefault(); closeWorldMap(); onWalk?.(); }
  });
  win.addEventListener('mousedown', (e) => e.stopPropagation());
  new ResizeObserver(fit).observe(win);
}
// Shrink the area cards to fit the window, leaving the write-up at least a third of the width
let graphW = 0, graphH = 0;
function fit() {
  if (!win || win.hidden || !graphW) return;
  const body = win.querySelector('.wm-body'), box = win.querySelector('.wm-fit'), graph = win.querySelector('.wm-graph');
  const wide = body.clientWidth > 700;
  body.classList.toggle('narrow', !wide);
  const k = Math.min(1, (wide ? body.clientWidth * 0.64 : body.clientWidth) / graphW, (wide ? body.clientHeight : body.clientHeight * 0.55) / graphH);
  graph.style.transform = `scale(${k})`;
  box.style.width = Math.floor(graphW * k) + 'px'; box.style.height = Math.floor(graphH * k) + 'px';
}
const shortName = (z) => (ZONES[z] || z).replace(/^The Deeps: /, '');

function drawGraph() {
  const graph = win.querySelector('.wm-graph'), svg = win.querySelector('.wm-roads');
  graph.querySelectorAll('.wm-node').forEach((n) => n.remove());
  const cols = 1 + Math.max(...Object.values(ZONE_INFO).map((i) => i.at[0])), rows = 1 + Math.max(...Object.values(ZONE_INFO).map((i) => i.at[1]));
  const gw = PADX * 2 + (cols - 1) * COLW + CARDW, gh = PADY * 2 + (rows - 1) * ROWH + CARDH;
  graph.style.width = gw + 'px'; graph.style.height = gh + 'px';
  graphW = gw; graphH = gh;
  svg.setAttribute('viewBox', `0 0 ${gw} ${gh}`); svg.setAttribute('width', gw); svg.setAttribute('height', gh);
  const under = Math.min(...Object.values(ZONE_INFO).filter((i) => i.under).map((i) => i.at[1]));
  const u = win.querySelector('.wm-under');
  u.style.top = (PADY + under * ROWH - 14) + 'px';
  const mid = (z) => { const [c, r] = ZONE_INFO[z].at; return [PADX + c * COLW + CARDW / 2, PADY + r * ROWH + CARDH / 2]; };
  svg.innerHTML = worldLinks().map(([a, b]) => {
    const [x1, y1] = mid(a), [x2, y2] = mid(b), down = ZONE_INFO[a].under !== ZONE_INFO[b].under;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${down ? 'stair' : 'road'}"/>`;
  }).join('');
  for (const z of Object.keys(ZONE_INFO)) {
    const s = zoneSummary(z), [c, r] = ZONE_INFO[z].at;
    const b = document.createElement('button');
    b.type = 'button'; b.className = `wm-node d-${danger(s)}` + (z === here ? ' here' : '') + (z === picked ? ' on' : '');
    b.dataset.zone = z;
    b.style.left = (PADX + c * COLW) + 'px'; b.style.top = (PADY + r * ROWH) + 'px';
    const t = thumb(z), img = document.createElement('canvas');
    img.width = 64; img.height = 48;
    img.getContext('2d').drawImage(t, 0, 0, 64, 48);
    b.append(img);
    const label = document.createElement('span');
    label.innerHTML = `<b>${esc(shortName(z))}</b><small>${esc(band(s))}</small>` + (z === here ? '<em>You are here</em>' : '');
    b.append(label);
    b.title = ZONE_INFO[z].tag;
    b.addEventListener('click', () => showZone(z));
    graph.append(b);
  }
}

function showZone(z) {
  picked = z;
  win.querySelectorAll('.wm-node').forEach((n) => n.classList.toggle('on', n.dataset.zone === z));
  const s = zoneSummary(z), I = ZONE_INFO[z] || {}, info = win.querySelector('.wm-info');
  const pins = [];
  const pin = (x, y, cls, label) => pins.push(`<i class="pin ${cls}" style="left:${(x + 0.5) / 48 * 100}%;top:${(y + 0.5) / 36 * 100}%" title="${esc(label)}"></i>`);
  for (const p of s.places) if (p.kind !== 'glowcap') pin(p.x, p.y, p.npc ? 'npc' : 'use', p.name);
  for (const c of s.creatures) if (c.boss) pin(c.at[0][0], c.at[0][1], 'boss', `${c.name} (level ${c.level})`);
  for (const e of s.m.exits) pin(e.x, e.y, 'exit', 'Way to ' + (ZONES[e.to] || e.to));
  if (z === here && youAt) pin(youAt.x, youAt.y, 'you', 'You are here');
  info.innerHTML = `<h3>${esc(ZONES[z])}</h3><p class="wm-tag d-${danger(s)}">${esc(I.tag || '')} &middot; ${esc(band(s))}</p>`
    + `<div class="wm-pic"></div>`
    + `<p>${esc(I.about || '')}</p>` + (I.tip ? `<p class="wm-tip">${esc(I.tip)}</p>` : '')
    + `<p class="wm-rule r-${s.rule}">${esc(RULES[s.rule] || '')}</p>`
    + (s.creatures.length ? `<h4>Creatures</h4><ul class="wm-list">${s.creatures.map((c) => `<li class="${c.boss ? 'boss' : ''}"><span>${esc(c.name)}${c.boss ? ' <em>boss</em>' : c.aggro ? ' <em class="ag">attacks on sight</em>' : ''}</span><b>Lv ${c.level}</b></li>`).join('')}</ul>` : '')
    + (s.places.length ? `<h4>People and places</h4><ul class="wm-list">${s.places.map((p) => `<li><span>${esc(p.name)}${p.n > 1 ? ' ×' + p.n : ''}</span></li>`).join('')}</ul>` : '')
    + (s.resources.length ? `<h4>To gather</h4><ul class="wm-list">${s.resources.map(([n, k]) => `<li><span>${esc(n)}</span><b>${k}</b></li>`).join('')}</ul>` : '')
    + `<h4>Roads</h4><div class="wm-ways">${s.ways.map((t) => `<button type="button" data-zone="${t}">${esc(ZONES[t])}</button>`).join('')}</div>`;
  const pic = info.querySelector('.wm-pic');
  const big = document.createElement('canvas');
  big.width = thumb(z).width; big.height = thumb(z).height;
  big.getContext('2d').drawImage(thumb(z), 0, 0);
  pic.append(big);
  pic.insertAdjacentHTML('beforeend', pins.join(''));
  info.querySelectorAll('.wm-ways button').forEach((b) => b.addEventListener('click', () => showZone(b.dataset.zone)));
  info.scrollTop = 0;
}
