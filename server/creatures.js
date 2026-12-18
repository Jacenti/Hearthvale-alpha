// Creature families (the Gelmire slimes, the Howlwood wolves): abilities, variants, the two bosses,
// the prismatic slime staff and the bestiary. The data is in shared/creatures.js; the design and how
// to add the next family is in docs-creature-system.md. world.js calls in with small hooks:
//   mobTick()  -> respawned() when a monster comes back (rolls elite / golden), tick() every tick
//                 (timed abilities, pack, fleeing, the golden slime's timer), bossTick() for the bosses
//   mobAttack()-> onMobHit() (burn, soak, maul, the Overlord's form), speedOf() (surge)
//   attacks    -> dmgIn() (dodging, hardening, spell weaknesses, the staff's bonus against slimes)
//   castAt()   -> splashTargets() and staffSpeed() for the prismatic slime staff
//   killMob()  -> onKill() (split, erupt, boss loot and the bestiary)
//   tick()     -> playerTick() (burning and bleeding)
import { MONSTERS, addItem, countItem, removeItem, calmIn } from '../shared/game.js';
import {
  ABILITIES, SLIME_ELEMENTS, OVERLORD, ALPHA, STAFF, staffOf, ELITE_CHANCE, GOLD_CHANCE, GOLD_SECONDS,
  BESTIARY_STUDY, baseOf, slimeKey,
} from '../shared/creatures.js';
import { ZONES, walkable, exitAt } from '../shared/map.js';

const FAST = process.env.GAME_FAST === '1';
const S = 5;   // ticks per second (like the wyrm and the Warden)
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const roll = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const chance = (c) => FAST || Math.random() < c;
const send = (p, msg) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); };
const has = (M, a) => !!M.abil && M.abil.includes(a);
// "the big fire slime", but bosses keep their own names ("the Slime Overlord", "Greymaw the Alpha")
const theName = (M) => (M.boss ? (M.name.startsWith('Slime') ? 'the ' + M.name : M.name) : 'the ' + lower(M.name));
const zoneName = (z) => ZONES[z] || ZONES[String(z).split('~')[0]] || 'the wilds';

// What every client sees of a monster (f: the Overlord's current form).
export const mobPub = (m) => ({ id: m.id, type: m.type, x: m.x, y: m.y, hp: m.hp, max: MONSTERS[m.type].hp, f: m.form || undefined });

function say(w, mob, text) { w.broadcastZone(mob.zone, { t: 'say', name: MONSTERS[mob.type].name, text, x: mob.x, y: mob.y }); }
function fx(w, mob, text, col) { w.broadcastZone(mob.zone, { t: 'mobFx', id: mob.id, text, col }); }
function hurt(w, mob, p, dmg, kind) {
  dmg = Math.min(dmg, p.hp);
  if (dmg <= 0) return;
  p.hp -= dmg;
  p.dirty = true;
  w.healthXp(p, dmg);
  w.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: mob ? mob.id : 0, dmg, hp: p.hp, max: w.maxHp(p), [kind || 'gel']: true });
  w.sendStats(p);
  if (p.hp <= 0) w.die(p);
}
const playersNear = (w, mob, r) => w.inZone(mob.zone).filter((q) => q.hp > 0 && cheb(q, mob) <= r);

// ---------- the bestiary ----------
export function beastsOf(d) {
  const k = {}, s = {};
  if (d && typeof d === 'object') {
    if (d.k && typeof d.k === 'object') for (const [t, n] of Object.entries(d.k)) if (MONSTERS[t] && Number.isInteger(n) && n > 0 && n < 1e9) k[t] = n;
    if (d.s && typeof d.s === 'object') for (const key of Object.keys(d.s).slice(0, 500)) {
      const [t, a] = key.split(':');
      if (MONSTERS[t] && ABILITIES[a]) s[key] = 1;
    }
  }
  return { k, s };
}
export function staffUpsOf(d) {
  const o = {};
  for (const [k, U] of Object.entries(STAFF.up)) o[k] = Number.isInteger(d?.[k]) ? Math.max(0, Math.min(U.max, d[k])) : 0;
  return o;
}
export function sendBeasts(w, p) { send(p, { t: 'beasts', k: p.beasts.k, s: p.beasts.s, staff: p.staff }); }
export function greet(w, p) {
  p.beasts ||= { k: {}, s: {} };
  p.staff ||= staffUpsOf(null);
  sendBeasts(w, p);
}
// You saw a creature use an ability on you: the bestiary notes it.
function see(w, p, mob, ab) {
  if (!p || !p.beasts || !ABILITIES[ab]) return;
  const key = `${baseOf(mob.type, MONSTERS[mob.type])}:${ab}`;
  if (p.beasts.s[key]) return;
  p.beasts.s[key] = 1;
  p.dirty = true;
  w.game(p, `Bestiary: ${theName(MONSTERS[mob.type])} can ${ABILITIES[ab].name}. ${ABILITIES[ab].text}`);
  sendBeasts(w, p);
}
function countKill(w, p, mob) {
  p.beasts ||= { k: {}, s: {} };
  const k = p.beasts.k;
  k[mob.type] = (k[mob.type] || 0) + 1;
  p.dirty = true;
  if (k[mob.type] === BESTIARY_STUDY && MONSTERS[mob.type].abil?.length) {
    w.game(p, `Bestiary: you have studied ${theName(MONSTERS[mob.type])} well. All of its abilities are noted.`);
  }
  sendBeasts(w, p);
}

// ---------- variants: rolled each time a slime comes back ----------
export function respawned(w, mob) {
  mob.spawnType ||= mob.type;
  mob.ab = null; mob.hardUntil = 0; mob.goldUntil = 0; mob.form = undefined; mob.packCalled = false;
  const base = mob.spawnType, M = MONSTERS[base];
  let type = base;
  if (M.family === 'slime' && !M.boss) {
    const force = w.forceVariant;
    const r = Math.random();
    if (force === 'gold' || (!force && r < GOLD_CHANCE)) type = 'golden_slime';
    else if ((force === 'elite' || (!force && r < GOLD_CHANCE + ELITE_CHANCE)) && MONSTERS[base + '_e']) type = base + '_e';
  }
  mob.type = type;
  if (type === 'golden_slime') {
    mob.goldUntil = w.tickNo + GOLD_SECONDS * S;
    w.broadcastZone(mob.zone, { t: 'sys', text: `A golden slime glitters into being somewhere in ${zoneName(mob.zone)}!` });
  }
  if (M.boss && M.family) w.broadcast({ t: 'sys', text: `${M.name} has returned to ${zoneName(mob.zone)}.` });
}

// ---------- every tick, for a living monster of a family ----------
// move(x, y) is mobTick's own step. Returns true when it has dealt with the monster's movement.
export function tick(w, mob, move) {
  const M = MONSTERS[mob.type];
  if (!M.family) return false;
  const now = w.tickNo;
  // Summoned and split slimes fade away when nobody is fighting them for a while
  if (mob.temp && mob.expireAt && now > mob.expireAt && !mob.target) { removeTemp(w, mob.id); return true; }
  // The golden slime glitters away (back to an ordinary slime) when its minute is up
  if (M.gold && now >= mob.goldUntil) {
    mob.type = mob.spawnType || 'slime';
    mob.hp = MONSTERS[mob.type].hp; mob.target = null; mob.dmgBy = null; mob.goldUntil = 0;
    for (const q of w.inZone(mob.zone)) if (q.fight === mob) { q.fight = null; w.game(q, 'The golden slime glitters away!'); }
    w.broadcastZone(mob.zone, { t: 'mobSpawn', m: mobPub(mob) });
    return true;
  }
  if (!mob.target) { mob.packCalled = false; mob.ab = null; return false; }
  const t = mob.target;
  // Pack: the first time a wolf picks a fight, its packmates close by join in
  if (M.pack && !mob.packCalled && !calmIn(mob.type, mob.zone)) {
    mob.packCalled = true;
    let joined = 0;
    for (const o of w.mobs.values()) {
      if (o === mob || o.dead || o.homing || o.zone !== mob.zone || o.target || !MONSTERS[o.type].pack || cheb(o, mob) > 5) continue;
      o.target = t; o.next = Math.max(o.next, now + 3); o.packCalled = true; joined++;
    }
    if (joined) { see(w, t, mob, 'pack'); fx(w, mob, 'Awoo!', '#d8dce2'); }
  }
  // Fleeing: the golden slime never fights, it hops away from whoever is after it
  if (M.flee) {
    if (now >= mob.moveAt && cheb(t, mob) <= 4) {
      const map = w.maps[mob.zone];
      let best = null, bd = cheb(t, mob);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = mob.x + dx, y = mob.y + dy;
        if (!walkable(map, x, y) || exitAt(map, x, y) || Math.max(Math.abs(x - mob.hx), Math.abs(y - mob.hy)) > M.roam + 2) continue;
        if (!walkable(map, x, mob.y) || !walkable(map, mob.x, y)) continue;
        const d = cheb(t, { x, y });
        if (d > bd || (d === bd && Math.random() < 0.3)) { best = [x, y]; bd = d; }
      }
      if (best) move(best[0], best[1]);
      if (cheb(t, mob) === 1) see(w, t, mob, 'flee');
    }
    return true;
  }
  // Timed abilities, once the fight is on
  mob.ab ||= {};
  const due = (a, secs) => {
    if (!has(M, a)) return false;
    if (!mob.ab[a]) { mob.ab[a] = now + secs * S; return false; }
    if (now < mob.ab[a]) return false;
    mob.ab[a] = now + secs * S;
    return true;
  };
  const tier = M.tier || 1;
  if (due('mend', 6) && mob.hp < M.hp) {
    mob.hp = Math.min(M.hp, mob.hp + Math.ceil(M.hp * 0.08));
    w.broadcastZone(mob.zone, { t: 'mobHp', id: mob.id, hp: mob.hp, max: M.hp });
    fx(w, mob, 'Mends', '#7cc4f8');
    if (cheb(t, mob) <= 6) see(w, t, mob, 'mend');
  }
  if (due('harden', 10)) {
    mob.hardUntil = now + 3 * S;
    fx(w, mob, 'Hardens', '#c49a5a');
    if (cheb(t, mob) <= 6) see(w, t, mob, 'harden');
  }
  if (due('quake', 9)) {
    const near = playersNear(w, mob, 1);
    if (near.length) fx(w, mob, 'Quake!', '#c49a5a');
    for (const q of near) {
      q.nextSwing = Math.max(q.nextSwing, now) + 5;
      see(w, q, mob, 'quake');
      hurt(w, mob, q, roll([1, tier]), 'gel');
    }
  }
  if (due('flare', 8)) {
    const near = playersNear(w, mob, 1);
    if (near.length) fx(w, mob, 'Flare!', '#ffb84a');
    for (const q of near) { see(w, q, mob, 'flare'); hurt(w, mob, q, roll([1, 1 + tier]), 'fire'); }
  }
  if (due('gust', 8) && cheb(t, mob) <= 2) { push(w, mob, t, 2); see(w, t, mob, 'gust'); fx(w, mob, 'Gust!', '#e2f2fa'); }
  return false;
}

// Blow a player up to n tiles straight away from a monster (stops at anything solid).
function push(w, mob, p, n) {
  const map = w.maps[p.zone];
  const dx = Math.sign(p.x - mob.x) || (Math.random() < 0.5 ? 1 : -1), dy = Math.sign(p.y - mob.y);
  let x = p.x, y = p.y;
  for (let i = 0; i < n; i++) {
    const nx = x + dx, ny = y + dy;
    if (!walkable(map, nx, ny) || exitAt(map, nx, ny)) break;
    x = nx; y = ny;
  }
  if (x === p.x && y === p.y) return;
  p.x = x; p.y = y; p.path = null; p.dirty = true;
  w.broadcastZone(p.zone, { t: 'pos', m: [[p.id, x, y]] });
  w.game(p, 'A gust of wind knocks you back!');
}

// How many ticks between this monster's attacks (an ancient slime surges when nearly beaten).
export function speedOf(mob) {
  const M = MONSTERS[mob.type];
  return has(M, 'surge') && mob.hp < M.hp * 0.35 ? Math.max(2, M.speed - 2) : M.speed;
}

// A monster's hit landed on a player (dmg may be 0 for a miss).
export function onMobHit(w, mob, p, dmg, far) {
  const M = MONSTERS[mob.type];
  if (!M.family) return;
  const now = w.tickNo;
  if (far && M.reach) see(w, p, mob, has(M, 'pebbles') ? 'pebbles' : 'zephyr');
  if (has(M, 'surge') && mob.hp < M.hp * 0.35) see(w, p, mob, 'surge');
  if (!dmg || p.hp <= 0) return;
  const form = M.boss && M.family === 'slime' ? mob.form : null;
  if ((has(M, 'soak') && chance(0.35)) || form === 'water') {
    if (!(p.soakUntil > now)) w.game(p, 'You are soaked through! Everything you do is slower for a moment.');
    p.soakUntil = now + 4 * S;
    if (!form) see(w, p, mob, 'soak');
  }
  if ((has(M, 'burn') && chance(0.4)) || form === 'fire') {
    if (!(p.dot?.until > now)) w.game(p, 'You catch fire!');
    p.dot = { until: now + 3 * S, next: now + S, by: mob.id, kind: 'fire' };
    if (!form) see(w, p, mob, 'burn');
  }
  if (has(M, 'maul') && chance(0.25)) {
    if (!(p.dot?.until > now)) w.game(p, 'The bite tears deep. You are bleeding!');
    p.dot = { until: now + 3 * S, next: now + S, by: mob.id, kind: 'bleed' };
    see(w, p, mob, 'maul');
  }
  if (form === 'earth') p.nextSwing = Math.max(p.nextSwing, now) + 3;
  if (form === 'air' && chance(0.5)) push(w, mob, p, 1);
}

// Burning and bleeding: 1 damage a second while it lasts.
export function playerTick(w, p) {
  const d = p.dot;
  if (!d) return;
  if (p.hp <= 0 || w.tickNo >= d.until + 1) { p.dot = null; return; }
  if (w.tickNo < d.next) return;
  d.next += S;
  hurt(w, w.mobs.get(d.by) || null, p, 1, d.kind === 'fire' ? 'fire' : 'bleed');
}
export const soaked = (w, p) => p.soakUntil > w.tickNo;

// Damage a player is about to deal to a monster, after its tricks and weaknesses.
// style: 'offense', 'ranged', 'magic' or 'pet'; spell: the spell id for magic.
export function dmgIn(w, mob, p, dmg, style, spell) {
  if (!(dmg > 0)) return dmg;
  const M = MONSTERS[mob.type];
  if (!M.family) return dmg;
  if (has(M, 'evasive') && style === 'offense' && !FAST && Math.random() < 0.25) {
    fx(w, mob, 'Dodged', '#e2f2fa');
    see(w, p, mob, 'evasive');
    return 0;
  }
  if (style === 'magic' && spell) {
    const mul = M.boss && mob.form ? SLIME_ELEMENTS[mob.form].spellMul[spell] : M.spellMul?.[spell];
    if (mul) {
      dmg = mul > 1 ? Math.ceil(dmg * mul) : Math.max(1, Math.floor(dmg * mul));
      if (!p.weakTold?.[mob.type + spell]) {
        (p.weakTold ||= {})[mob.type + spell] = 1;
        const who = theName(M).replace(/^the /, 'The ');
        w.game(p, mul > 1 ? `${who} is weak to ${lower(spellName(spell))}!` : `${who} shrugs off ${lower(spellName(spell))}.`);
      }
    }
    if (p.gear?.weapon === 'prism_staff' && M.family === 'slime') dmg = Math.ceil(dmg * STAFF.vsSlime);
  }
  if (mob.hardUntil > w.tickNo) dmg = Math.max(1, Math.ceil(dmg / 2));
  return dmg;
}
const SPELL_NAMES = { leaf_strike: 'Leaf strike', earth_blast: 'Earth blast', tide_wave: 'Tide wave', frost_bolt: 'Frost bolt', ember_burst: 'Ember burst' };
const spellName = (id) => SPELL_NAMES[id] || id;

// ---------- the prismatic slime staff ----------
export const staffSpeed = (p) => (p.gear?.weapon === 'prism_staff' ? staffOf(p.staff).speed : 0);
// The other monsters a staff spell also strikes: the nearest few within reach of the target.
export function splashTargets(w, p, mob) {
  if (p.gear?.weapon !== 'prism_staff') return [];
  const st = staffOf(p.staff);
  const list = [];
  for (const o of w.mobs.values()) {
    if (o === mob || o.dead || o.zone !== mob.zone || cheb(o, mob) > st.radius) continue;
    if (MONSTERS[o.type].flee && !o.target) continue;   // a golden slime has to be picked on purpose
    list.push(o);
  }
  list.sort((a, b) => cheb(a, mob) - cheb(b, mob));
  return list.slice(0, st.targets);
}

// Gelwright Pell: slime lore, and upgrades for the staff (paid in prism gel and coins).
export function talkPell(w, p, o) {
  w.game(p, 'Gelwright Pell: "Slimes! Water, earth, air and fire, and each one bigger and nastier the deeper you go. '
    + 'Fire hates water, water hates earth and leaf, earth hates fire, and the air ones are easy prey for arrows. '
    + 'Bring me prism gel and coins and I\'ll tune your prismatic slime staff."');
  openPell(w, p, o);
}
function openPell(w, p, o) {
  p.station = { kind: 'gelwright', x: o.x, y: o.y };
  send(p, { t: 'staffShop', ups: p.staff, gel: countItem(p.bag, 'prism_gel'), coins: countItem(p.bag, 'coins'), has: p.gear.weapon === 'prism_staff' || countItem(p.bag, 'prism_staff') > 0 });
}
export function staffUp(w, p, k) {
  const U = STAFF.up[k];
  if (!U || !Object.hasOwn(STAFF.up, k)) return;
  const at = p.station?.kind === 'gelwright' ? p.station : null;
  if (!at || cheb(p, at) > 2) return w.game(p, 'Talk to Gelwright Pell to tune your staff.');
  const lvl = p.staff[k] || 0;
  if (lvl >= U.max) return w.game(p, `Your staff's ${lower(U.name)} is already as good as Pell can make it.`);
  const [gel, coins] = U.cost[lvl];
  if (countItem(p.bag, 'prism_gel') < gel || countItem(p.bag, 'coins') < coins) {
    return w.game(p, `Pell needs ${gel} prism gel and ${coins} coins for that.`);
  }
  removeItem(p.bag, 'prism_gel', gel);
  removeItem(p.bag, 'coins', coins);
  p.staff[k] = lvl + 1;
  p.dirty = true;
  w.sendBag(p);
  w.game(p, `Pell hums over your staff and it glows. ${U.name} is now level ${lvl + 1} (${U.text}).`);
  openPell(w, p, at);
}

// ---------- summoned helpers (the Overlord's brood, the Alpha's pack, split slimes) ----------
function spawnTemp(w, owner, type, n, cap, around) {
  const map = w.maps[owner.zone];
  owner.minions = (owner.minions || []).filter((id) => { const m = w.mobs.get(id); return m && !m.dead; });
  w.nextTempMob = w.nextTempMob || 100000;
  const c = around || { x: owner.hx, y: owner.hy };
  const spots = [[-2, 2], [2, 2], [-2, -1], [2, -1], [0, 3], [-3, 0], [3, 0], [0, -3], [-1, 3], [1, -2]];
  const made = [];
  for (const [dx, dy] of spots.sort(() => Math.random() - 0.5)) {
    if (made.length >= n || (cap && owner.minions.length >= cap)) break;
    const x = c.x + dx, y = c.y + dy;
    if (!walkable(map, x, y) || exitAt(map, x, y)) continue;
    const t = w.inZone(owner.zone).filter((p) => p.hp > 0).sort((a, b) => cheb(a, { x, y }) - cheb(b, { x, y }))[0] || null;
    const m = { id: w.nextTempMob++, type, zone: owner.zone, hx: x, hy: y, x, y, hp: MONSTERS[type].hp,
      target: t && cheb(t, { x, y }) <= 10 ? t : null, next: w.tickNo + 4, moveAt: 0, dead: false, respawnAt: 0, temp: true,
      expireAt: w.tickNo + 90 * S, packCalled: true };
    w.mobs.set(m.id, m);
    owner.minions.push(m.id);
    w.broadcastZone(owner.zone, { t: 'mobSpawn', m: mobPub(m) });
    made.push(m);
  }
  return made;
}
function removeTemp(w, id) {
  const m = w.mobs.get(id);
  if (!m) return;
  w.mobs.delete(id);
  for (const q of w.inZone(m.zone)) if (q.fight === m) q.fight = null;
  if (!m.dead) w.broadcastZone(m.zone, { t: 'mobDie', id });
}
function clearMinions(w, mob) {
  for (const id of mob.minions || []) removeTemp(w, id);
  mob.minions = [];
}

// ---------- the bosses ----------
// Returns true when it is one of ours (so the wyrm and Warden code leaves it alone).
export function bossTick(w, mob) {
  const M = MONSTERS[mob.type];
  if (!M.family) return false;
  if (mob.type === 'slime_overlord') overlordTick(w, mob, M);
  else if (mob.type === 'wolf_alpha') alphaTick(w, mob, M);
  return true;
}
function overlordTick(w, mob, M) {
  const now = w.tickNo;
  if (!mob.target) {
    if (mob.hp >= M.hp && (mob.form || mob.minions?.length)) {
      mob.form = undefined; mob.shiftAt = mob.broodAt = mob.waveAt = 0;
      clearMinions(w, mob);
      w.broadcastZone(mob.zone, { t: 'mobForm', id: mob.id, f: null });
    }
    return;
  }
  const half = mob.hp <= M.hp / 2;
  if (!mob.form) {
    mob.form = OVERLORD.forms[0];
    mob.shiftAt = now + OVERLORD.shift[0] * S;
    mob.broodAt = now + 4 * S;
    mob.waveAt = now + OVERLORD.wave.every * S;
    say(w, mob, 'The Overlord rises from its pool, sloshing with the sea itself!');
    w.broadcastZone(mob.zone, { t: 'mobForm', id: mob.id, f: mob.form });
  }
  if (half && !mob.halfSaid) { mob.halfSaid = true; say(w, mob, 'The Overlord quivers with rage. Its colours swirl faster!'); }
  if (!half) mob.halfSaid = false;
  if (now >= mob.shiftAt) {
    const i = (OVERLORD.forms.indexOf(mob.form) + 1) % OVERLORD.forms.length;
    mob.form = OVERLORD.forms[i];
    mob.shiftAt = now + OVERLORD.shift[half ? 1 : 0] * S;
    w.broadcastZone(mob.zone, { t: 'mobForm', id: mob.id, f: mob.form });
    const LINES = { water: 'turns to churning water', fire: 'bursts into flame', earth: 'hardens into living mud', air: 'thins into a howling gale' };
    say(w, mob, `The Overlord ${LINES[mob.form]}!`);
    for (const q of playersNear(w, mob, 10)) see(w, q, mob, 'forms');
  }
  if (now >= mob.broodAt) {
    mob.broodAt = now + OVERLORD.brood.every * S;
    const made = spawnTemp(w, mob, slimeKey(mob.form, half ? 3 : 2), OVERLORD.brood.n[half ? 1 : 0], OVERLORD.brood.max);
    if (made.length) {
      say(w, mob, 'Blobs of gel break off the Overlord and come wobbling at you!');
      for (const q of playersNear(w, mob, 10)) see(w, q, mob, 'brood');
    }
  }
  if (now >= mob.waveAt) {
    mob.waveAt = now + OVERLORD.wave.every * S;
    const near = playersNear(w, mob, OVERLORD.wave.range);
    if (near.length) w.broadcastZone(mob.zone, { t: 'pulse', id: mob.id, r: OVERLORD.wave.range, col: 'gel' });
    for (const q of near) { see(w, q, mob, 'gelwave'); hurt(w, mob, q, roll(OVERLORD.wave.dmg), 'gel'); }
  }
}
function alphaTick(w, mob, M) {
  const now = w.tickNo;
  if (!mob.target) {
    if (mob.hp >= M.hp && mob.minions?.length) { clearMinions(w, mob); mob.howlAt = 0; }
    return;
  }
  if (!mob.howlAt) { mob.howlAt = now + 3 * S; return; }
  if (now < mob.howlAt) return;
  mob.howlAt = now + ALPHA.howl.every * S;
  const made = spawnTemp(w, mob, 'wolf', ALPHA.howl.n, ALPHA.howl.max, mob);
  say(w, mob, made.length ? 'Greymaw throws back its head and HOWLS. The pack answers!' : 'Greymaw howls, but no more wolves come.');
  for (const q of playersNear(w, mob, 10)) see(w, q, mob, 'howl');
}

// ---------- a family monster has fallen ----------
// hurtBy: everyone who hurt it (for the bestiary, like the Hearth Board's kill jobs).
export function onKill(w, mob, killer, hurtBy) {
  const M = MONSTERS[mob.type];
  for (const q of hurtBy) countKill(w, q, mob);
  if (!M.family) return;
  const tier = M.tier || 1;
  if (has(M, 'split') && !mob.splitFrom) {
    const kid = slimeKey('water', Math.max(1, tier - 2));
    const kids = spawnTemp(w, { ...mob, minions: [], zone: mob.zone, hx: mob.x, hy: mob.y }, kid, 2, 0, mob);
    for (const k of kids) k.splitFrom = true;
    if (kids.length) { fx(w, mob, 'Splits!', '#7cc4f8'); see(w, killer, mob, 'split'); }
  }
  if (has(M, 'erupt')) {
    const near = playersNear(w, mob, 1);
    fx(w, mob, 'Erupts!', '#ffb84a');
    for (const q of near) { see(w, q, mob, 'erupt'); hurt(w, mob, q, roll([2, 2 + tier * 2]), 'fire'); }
  }
  if (M.gold) w.broadcastZone(mob.zone, { t: 'sys', text: `${killer.name} popped a golden slime! Coins and prism gel spill everywhere.` });
  if (mob.type === 'slime_overlord' || mob.type === 'wolf_alpha') {
    clearMinions(w, mob);
    mob.form = undefined; mob.halfSaid = false; mob.howlAt = 0;
    const near = w.inZone(mob.zone).filter((q) => q === killer || (q.hp > 0 && cheb(q, mob) <= 10));
    if (mob.type === 'slime_overlord') for (const q of near) {
      if (q === killer) continue;
      const n = addItem(q.bag, 'prism_gel', roll([1, 2]));
      if (n) { q.dirty = true; w.sendBag(q); w.game(q, `You scoop up ${n} prism gel from the Overlord's remains.`); }
    }
    const names = near.map((q) => q.name);
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    w.broadcast({ t: 'sys', text: mob.type === 'slime_overlord'
      ? `The Slime Overlord has been burst by ${who}! It will ooze back in ${Math.round(M.respawn / 60)} minutes.`
      : `Greymaw the Alpha has fallen to ${who}! The Howlwood falls quiet.` });
  }
}

// ---------- test hooks (GAME_TEST_HOOKS=1 only) ----------
// { t: 'creatureTest', force: 'elite' | 'gold' | null }   what the next respawns roll
// { t: 'creatureTest', respawn: true }                    everything dead in your area comes back now
// { t: 'creatureTest', place: type, x, y }                the first living monster of that type here moves to (x, y)
export function testHook(w, p, m) {
  if ('force' in m) w.forceVariant = m.force === 'elite' || m.force === 'gold' ? m.force : null;
  if (m.respawn) for (const o of w.mobs.values()) if (o.zone === p.zone && o.dead) o.respawnAt = w.tickNo;
  if (m.place && MONSTERS[m.place] && Number.isInteger(m.x) && Number.isInteger(m.y)) {
    const o = [...w.mobs.values()].find((q) => q.zone === p.zone && !q.dead && q.type === m.place && !q.moved);
    if (o) {
      o.moved = true; o.x = o.hx = m.x; o.y = o.hy = m.y; o.target = null;
      w.broadcastZone(p.zone, { t: 'mpos', m: [[o.id, o.x, o.y]] });
    }
  }
}
