// Stage 8: the Deeps under Copperdeep. world.js calls in here with a few small hooks:
//   arrive()   -> enterDeeps() for the Copperdeep tunnel mouth, pickGlowcap() for glowcap clusters
//   mobTick()  -> bossTick() for the Gloam Warden (the Cinder Wyrm keeps its own in wyrm.js)
//   killMob()  -> onKill() (charms for everyone near the Warden, and the server-wide news)
// The Deeps are private: each party (or a player on their own) gets its own copy of the three floors.
// A copy's zone is "deeps2~p7" (party 7) or "deeps2~s12" (account 12, alone). Every zone check in
// the server then keeps copies apart for free; ZONES, DEATH and maps get an alias entry for each
// copy, and players only ever see the plain floor name (baseZone, pubKey).
//   tick()        -> roomsTick() closes copies nobody has been in for ROOM_IDLE_MINUTES
//   changeZone()  -> routeZone() sends someone heading into the Deeps to their own copy
//   enter()       -> routeZone() on login
import { MONSTERS, ITEMS, WARDEN, GLOWCAP, DEATH, addItem, roomFor } from '../shared/game.js';
import { DEEPS_ENTRY, ZONES } from '../shared/map.js';
import * as board from './board.js';

const FAST = process.env.GAME_FAST === '1';
const S = 5;   // ticks per second
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const roll = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const nodeKey = (zone, o) => `${zone}:${o.x},${o.y}`;
const FLOORS = ['deeps1', 'deeps2', 'deeps3'];
const ROOM_IDLE_MINUTES = 5;

export const baseZone = (z) => (typeof z === 'string' ? z.split('~')[0] : z);
export const pubKey = (k) => k.replace(/~[^:]*/, '');   // node keys as players see them
const isDeeps = (z) => FLOORS.includes(baseZone(z));

// Run once at start: the plain floors stay empty, so their monsters are not needed.
export function initDeeps(w) {
  w.rooms = new Map();   // copy zone -> tick someone was last there
  w.nextTempMob = w.nextTempMob || 100000;
  for (const [id, m] of w.mobs) if (FLOORS.includes(m.zone)) w.mobs.delete(id);
}

function openRoom(w, base, z) {
  w.maps[z] = w.maps[base]; ZONES[z] = ZONES[base]; DEATH[z] = DEATH[base];
  for (const sp of w.maps[base].mobs || []) {
    const m = { id: w.nextTempMob++, type: sp.type, zone: z, hx: sp.x, hy: sp.y, x: sp.x, y: sp.y, hp: MONSTERS[sp.type].hp,
      target: null, next: 0, moveAt: 0, dead: false, respawnAt: 0 };
    w.mobs.set(m.id, m);
  }
}

function closeRoom(w, z) {
  w.rooms.delete(z);
  for (const [id, m] of w.mobs) if (m.zone === z) w.mobs.delete(id);
  for (const k of [...w.down.keys()]) if (k.startsWith(z + ':')) w.down.delete(k);
  delete w.maps[z]; delete ZONES[z]; delete DEATH[z];
}

// Which copy someone heading for zone "to" belongs in: their party's, or their own when alone.
// Joining or leaving a party while down there takes effect at the next floor change.
export function routeZone(w, acct, to) {
  if (!isDeeps(to)) return to;
  const base = baseZone(to);
  const pid = w.partyIdOf?.get(acct);
  const key = pid ? 'p' + pid : 's' + acct;
  const z = base + '~' + key;
  if (!w.rooms.has(z)) openRoom(w, base, z);
  w.rooms.set(z, w.tickNo);
  return z;
}

export function roomsTick(w) {
  if (w.tickNo % (10 * S)) return;
  for (const [z, seen] of w.rooms) {
    if (w.inZone(z).length || [...w.graves.values()].some((g) => g.zone === z)) w.rooms.set(z, w.tickNo);
    else if (w.tickNo - seen > ROOM_IDLE_MINUTES * 60 * S) closeRoom(w, z);
  }
}

export function enterDeeps(w, p) {
  w.game(p, 'You duck into the old tunnel. The air turns cold and damp, and pale mushrooms glow in the dark ahead. It is safer to go down with friends.');
  w.changeZone(p, DEEPS_ENTRY);
}

// A cluster of glowcaps: pick the lot in one go; it grows back after a while.
export function pickGlowcap(w, p, o) {
  const k = nodeKey(p.zone, o);
  if (w.down.has(k)) return w.game(p, 'Only tiny buttons are left here. They will be ready to pick again soon.');
  if (!roomFor(p.bag, 'glowcap')) return w.game(p, 'Your bag is full.');
  const n = addItem(p.bag, 'glowcap', FAST ? GLOWCAP.n[1] : roll(GLOWCAP.n));
  w.down.set(k, w.tickNo + GLOWCAP.regrow * S);
  w.broadcastZone(p.zone, { t: 'node', k: pubKey(k), down: true });
  p.dirty = true;
  w.sendBag(p);
  w.game(p, `You pick ${n} glowcap${n > 1 ? 's' : ''}. They glow faintly in your hand. Cook them at a range for a hearty stew.`);
  w.giveXp(p, 'cooking', GLOWCAP.xp * n);
  board.jobGet(w, p, 'glowcap', n);
}

// ---------- the Gloam Warden ----------
function hurt(w, mob, p, dmg) {
  dmg = Math.min(dmg, p.hp);
  p.hp -= dmg;
  p.dirty = true;
  w.healthXp(p, dmg);
  w.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: mob.id, dmg, hp: p.hp, max: w.maxHp(p), gloam: true });
  w.sendStats(p);
  if (p.hp <= 0) w.die(p);
}
function say(w, mob, text) { w.broadcastZone(mob.zone, { t: 'say', name: MONSTERS[mob.type].name, text, x: mob.x, y: mob.y }); }

export function bossTick(w, mob) {
  if (mob.type !== 'gloam_warden') return;
  const M = MONSTERS[mob.type];
  if (!mob.target) { if (mob.hp >= M.hp) mob.phase = 1; return; }
  const ph = mob.hp <= M.hp / 2 ? 2 : 1;
  if (ph > (mob.phase || 1)) {
    mob.phase = 2;
    mob.shardAt = w.tickNo + 2 * S;
    say(w, mob, 'The Warden\'s lantern-eyes flare. Shards of crystal shake loose from the ceiling!');
  }
  if (!mob.pulseAt || w.tickNo >= mob.pulseAt) {
    if (mob.pulseAt) {
      const near = w.inZone(mob.zone).filter((q) => q.hp > 0 && cheb(q, mob) <= WARDEN.pulse.range);
      if (near.length) w.broadcastZone(mob.zone, { t: 'pulse', id: mob.id, r: WARDEN.pulse.range });
      for (const q of near) hurt(w, mob, q, roll(WARDEN.pulse.dmg));
    }
    mob.pulseAt = w.tickNo + WARDEN.pulse.every[mob.phase || 1] * S;
  }
  if (mob.phase === 2 && w.tickNo >= (mob.shardAt || 0)) {
    mob.shardAt = w.tickNo + WARDEN.shards.every * S;
    const far = w.inZone(mob.zone).filter((q) => q.hp > 0 && cheb(q, mob) <= 8).sort((a, b) => cheb(b, mob) - cheb(a, mob))[0];
    if (far) {
      w.game(far, 'Crystal shards rain down on you!');
      hurt(w, mob, far, roll(WARDEN.shards.dmg));
    }
  }
}

export function onKill(w, mob, killer) {
  if (mob.type !== 'gloam_warden') return;
  mob.phase = 1; mob.pulseAt = 0;
  const near = w.inZone(mob.zone).filter((q) => q === killer || (q.hp > 0 && cheb(q, mob) <= 10));
  for (const q of near) {
    if (!FAST && Math.random() >= WARDEN.charmChance) continue;
    const id = WARDEN.charms[Math.floor(Math.random() * WARDEN.charms.length)];
    if (!addItem(q.bag, id, 1)) q.bank[id] = (q.bank[id] || 0) + 1;
    q.dirty = true;
    w.sendBag(q);
    w.game(q, `In the Warden's cracked lantern you find a ${lower(ITEMS[id].name)}! Wear it in your new charm slot.`);
  }
  const names = near.map((q) => q.name);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  w.broadcast({ t: 'sys', text: `The Gloam Warden has fallen to ${who}! Light returns to the Deeps.` });
}
