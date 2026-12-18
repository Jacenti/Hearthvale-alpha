// Stage 7: open PvP in the Ashen Reach and the Cinder Wyrm's lair, the harsh death pile, and duels in
// the Port Saltmere arena. world.js calls in here with a few small hooks:
//   handle()     -> pvpMessage() for attackP / duel / duelAccept / duelNo / testGo
//   tick()       -> pvpTick() once per tick
//   die()        -> harshDrop() when the area's DEATH rule is 'harsh'
//   disconnect() -> pvpLeave() first (duel forfeit, and the body that stays behind mid-fight)
//   arrive()     -> arenaGate() for the arena gate
import {
  GEAR_SLOTS, BOWS, ARROWS, SPELLS, SPELL_RANGE, ATTACK_TICKS, gearStats, maxHitFor, hitChance, rangedMaxHit,
  XP_PER_DAMAGE, RANGED_XP_PER_DAMAGE, MAGIC_XP_PER_DAMAGE, SPEC_PER_HIT, hasRunes, removeItem, emptyBag, GRAVE_SECONDS,
} from '../shared/game.js';
import { pathBeside, walkable, exitAt, ZONES, ARENA } from '../shared/map.js';
import { sameParty } from './party.js';

const FAST = process.env.GAME_FAST === '1';
const TEST_HOOKS = process.env.GAME_TEST_HOOKS === '1';
const SECS = (n) => Math.round(n * 5);   // the world ticks every 200 ms

export const PVP_ZONES = new Set(['ashen', 'lair']);
const PVP_XP = 0.75;          // combat XP from hurting players, compared with monsters
// Only the owner can take a death pile for the first minute (tests can make it shorter)
const LOCK_SECONDS = TEST_HOOKS && Number(process.env.GAME_PILE_LOCK) > 0 ? Number(process.env.GAME_PILE_LOCK) : 60;
const TAG_SECONDS = 10;       // hit by a player this recently: logging out leaves your body behind...
const LINGER_SECONDS = 10;    // ...for this long, still able to be hurt
const SAFE_SECONDS = 3;       // just arrived in a PvP area: nobody can hurt you yet
const INVITE_SECONDS = 30;    // a duel challenge waits this long for an answer
const DUEL_COUNTDOWN = 3;
const DUEL_MAX = 300;         // a duel nobody wins in 5 minutes is a draw

const send = (p, m) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); };
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const findP = (w, id) => w.online().find((q) => q.id === id);
export const isPvpZone = (z) => PVP_ZONES.has(z);
export const inArena = (p) => p.zone === ARENA.zone && p.x > ARENA.x0 && p.x < ARENA.x1 && p.y > ARENA.y0 && p.y < ARENA.y1;
const duelOf = (w, p) => (w.duel && (w.duel.a === p || w.duel.b === p) ? w.duel : null);
const foeIn = (d, p) => (d.a === p ? d.b : d.a);
const pilePub = (g) => ({ id: g.id, x: g.x, y: g.y, owner: g.owner, pile: true, open: g.open });

// Can p hurt q right now? Only in a PvP area, or in a duel against each other.
function canHurt(w, p, q) {
  if (!q || q === p || q.gone || p.gone || q.zone !== p.zone || q.hp <= 0 || p.hp <= 0) return false;
  const d = duelOf(w, p);
  if (d) return foeIn(d, p) === q && w.tickNo >= d.goAt;
  if (duelOf(w, q)) return false;
  if (sameParty(w, p, q)) return false;   // stage 8: party members never hurt each other outside a duel
  return PVP_ZONES.has(p.zone) && !(q.safeUntil > w.tickNo);
}

// ---------- messages ----------
export function pvpMessage(w, p, m) {
  switch (m.t) {
    case 'attackP': {
      const q = findP(w, m.id);
      if (!q || q === p || q.zone !== p.zone) return;
      const d = duelOf(w, p);
      if (d) {
        if (foeIn(d, p) !== q) return w.game(p, 'Finish your duel first.');
      } else {
        if (!PVP_ZONES.has(p.zone)) return w.game(p, `${q.name} is safe here. Players can only fight in the Ashen Reach, or in a duel.`);
        if (duelOf(w, q)) return;
        if (q.safeUntil > w.tickNo) return w.game(p, `${q.name} has only just arrived. Give them a moment.`);
        if (sameParty(w, p, q)) return w.game(p, `${q.name} is in your party.`);
      }
      w.stopDoing(p);
      w.closeWindows(p);
      p.fight = null; p.pending = null; p.pendingGrave = null; p.path = null;
      p.pvp = q; p.chaseAt = null;
      return;
    }
    case 'duel': {
      const q = findP(w, m.id);
      if (!q || q === p || q.zone !== p.zone) return;
      if (p.zone !== ARENA.zone) return w.game(p, 'Duels are fought in the arena in Port Saltmere.');
      if (w.duel) return w.game(p, `The arena is in use: ${w.duel.a.name} and ${w.duel.b.name} are fighting.`);
      if (w.tickNo < (p.nextInvite || 0)) return;
      p.nextInvite = w.tickNo + SECS(3);
      q.duelAsk = { acct: p.acct, until: w.tickNo + SECS(INVITE_SECONDS) };
      send(q, { t: 'duelAsk', id: p.id, name: p.name });
      w.game(q, `${p.name} challenges you to a duel in the arena. Nothing is lost in a duel.`);
      w.game(p, `You challenge ${q.name} to a duel. Waiting for an answer...`);
      return;
    }
    case 'duelAccept': {
      const c = findP(w, m.id);
      const ask = p.duelAsk;
      if (!c || !ask || ask.acct !== c.acct || w.tickNo > ask.until) { p.duelAsk = null; return w.game(p, 'That challenge has run out.'); }
      p.duelAsk = null;
      if (c.zone !== ARENA.zone || p.zone !== ARENA.zone) return w.game(p, `${c.name} is no longer in Port Saltmere.`);
      if (w.duel) return w.game(p, 'The arena is in use. Try again in a moment.');
      return startDuel(w, c, p);
    }
    case 'duelNo': {
      const c = findP(w, m.id);
      if (!c || !p.duelAsk || p.duelAsk.acct !== c.acct) return;
      p.duelAsk = null;
      return w.game(c, `${p.name} turns down your challenge.`);
    }
    case 'testGo': {   // tests only: jump to a tile in any area
      if (!TEST_HOOKS || !ZONES[m.zone] || !walkable(w.maps[m.zone], m.x, m.y) || exitAt(w.maps[m.zone], m.x, m.y)) return;
      if (m.zone === p.zone) return w.teleport(p, m.x, m.y);
      return w.changeZone(p, { to: m.zone, tx: m.x, ty: m.y }, true);
    }
  }
}

// ---------- every tick ----------
export function pvpTick(w) {
  const now = w.tickNo;
  for (const p of w.online()) {
    // A short grace after arriving in a PvP area, so nobody is cut down mid-step through the gate
    if (p.pvpSeen !== p.zone) {
      p.pvpSeen = p.zone;
      p.safeUntil = PVP_ZONES.has(p.zone) ? now + SECS(SAFE_SECONDS) : 0;
      send(p, { t: 'pvpZone', on: PVP_ZONES.has(p.zone) });
    }
    // Nobody stands in the arena unless they're duelling (e.g. after a restart mid-duel)
    if (!duelOf(w, p) && inArena(p)) w.teleport(p, ARENA.out[0].x, ARENA.out[0].y);
  }
  const d = w.duel;
  if (d) {
    for (const p of [d.a, d.b]) {
      if (w.duel !== d) break;
      if (p.gone || !inArena(p)) endDuel(w, d, foeIn(d, p), `${p.name} left the arena`);
    }
    if (w.duel === d && now === d.goAt) for (const p of [d.a, d.b]) { w.game(p, 'Fight!'); send(p, { t: 'duel', on: true, foe: foeIn(d, p).id, name: foeIn(d, p).name, go: true }); }
    if (w.duel === d && now >= d.until) endDuel(w, d, null, null);
  }
  for (const p of w.online()) if (p.pvp) pvpFight(w, p);
  // Death piles open to everyone after the first minute
  for (const g of w.graves.values()) {
    if (g.pile && !g.open && now >= g.openAt) { g.open = true; w.broadcastZone(g.zone, { t: 'grave', g: pilePub(g) }); }
  }
  // Bodies left behind by players who logged out mid-fight
  for (const s of [...w.sessions]) {
    if (s.lingerUntil == null || !s.player) continue;
    if (now >= s.lingerUntil || !PVP_ZONES.has(s.player.zone)) w.disconnect(s);
  }
}

// Walk up to the player you're fighting (or stay in range), then hit once a second, like fightTick.
function pvpFight(w, p) {
  const q = p.pvp;
  const d = duelOf(w, p);
  if (d && foeIn(d, p) === q && w.tickNo < d.goAt) return;   // waiting for the signal
  if (!canHurt(w, p, q)) { p.pvp = null; return; }
  const dist = cheb(p, q);
  const sp = p.spell && SPELLS[p.spell];
  if (sp && !hasRunes(p.bag, sp)) {
    p.spell = null; p.dirty = true;
    send(p, { t: 'spell', spell: null });
    return w.game(p, `You have run out of runes for ${sp.name}, so you fight with your weapon.`);
  }
  if (sp && dist <= SPELL_RANGE) {
    p.path = null;
    if (w.tickNo >= p.nextSwing) cast(w, p, q, sp);
    return;
  }
  const bow = !sp && BOWS[p.gear.weapon];
  if (bow) {
    const arrow = w.bestArrow(p);
    if (!arrow) { p.pvp = null; return w.game(p, 'You have no arrows you can shoot.'); }
    if (dist <= bow.range) {
      p.path = null;
      if (w.tickNo >= p.nextSwing) shoot(w, p, q, bow, arrow);
      return;
    }
  }
  if (dist > 1) {
    const at = `${q.x},${q.y}`;
    if (!p.path || p.chaseAt !== at) {
      const path = pathBeside(w.mapOf(p), p.x, p.y, q.x, q.y);
      p.chaseAt = at;
      p.path = path.length ? path : null;
      if (!path.length) { p.pvp = null; w.game(p, `You can't reach ${q.name}.`); }
    }
    return;
  }
  p.path = null;
  if (w.tickNo < p.nextSwing) return;
  p.nextSwing = w.tickNo + ATTACK_TICKS - w.haste(p);
  const st = gearStats(p.gear);
  const off = w.level(p, 'offense');
  const maxHit = maxHitFor(off, st.str);
  const spec = p.spec >= 100;
  let dmg = 0;
  if (spec) { dmg = Math.ceil(maxHit * 1.5); p.spec = 0; w.game(p, 'Your special attack strikes!'); }
  else if (FAST || Math.random() < hitChance(off + st.acc, defOf(w, q)) + st.accPct) dmg = 1 + Math.floor(Math.random() * maxHit);
  if (dmg && !spec) p.spec = Math.min(100, p.spec + SPEC_PER_HIT);
  land(w, p, q, dmg, { spec }, 'offense', XP_PER_DAMAGE.offense);
}

const defOf = (w, q) => w.level(q, 'defense') + gearStats(q.gear).def;

function shoot(w, p, q, bow, arrow) {
  p.nextSwing = w.tickNo + ATTACK_TICKS - w.haste(p);
  removeItem(p.bag, arrow, 1);   // arrows shot at players are lost
  p.dirty = true;
  w.sendBag(p);
  const st = gearStats(p.gear);
  const rng = w.level(p, 'ranged');
  const maxHit = rangedMaxHit(rng, bow.str + ARROWS[arrow].str + st.rstr);
  const spec = p.spec >= 100;
  let dmg = 0;
  if (spec) { dmg = Math.ceil(maxHit * 1.5); p.spec = 0; w.game(p, 'Your special attack strikes!'); }
  else if (FAST || Math.random() < hitChance(rng + bow.acc + st.racc, defOf(w, q)) + st.accPct) dmg = 1 + Math.floor(Math.random() * maxHit);
  if (dmg && !spec) p.spec = Math.min(100, p.spec + SPEC_PER_HIT);
  land(w, p, q, dmg, { spec, arrow }, 'ranged', RANGED_XP_PER_DAMAGE);
}

function cast(w, p, q, sp) {
  p.nextSwing = w.tickNo + ATTACK_TICKS - w.haste(p);
  for (const [id, n] of Object.entries(sp.runes)) removeItem(p.bag, id, n);
  p.dirty = true;
  w.sendBag(p);
  let dmg = 0;
  if (FAST || Math.random() < hitChance(w.level(p, 'magic') + 4, defOf(w, q)) + gearStats(p.gear).accPct) dmg = 1 + Math.floor(Math.random() * sp.max);
  land(w, p, q, dmg, { spell: p.spell }, 'magic', MAGIC_XP_PER_DAMAGE);
}

// The hit lands: health, XP, fighting back, and death (or the end of a duel).
function land(w, p, q, dmg, extra, skill, xpPer) {
  dmg = Math.min(dmg, q.hp);
  q.hp -= dmg;
  q.dirty = true;
  q.pvpHitAt = w.tickNo;
  p.safeUntil = 0;   // attacking ends your own arrival grace
  w.broadcastZone(p.zone, { t: 'hit', who: 'p', id: q.id, by: p.id, byP: true, dmg, hp: q.hp, max: w.maxHp(q), ...extra, spec: extra.spec || undefined });
  w.sendStats(p);
  w.sendStats(q);
  if (dmg) {
    const a = Math.round(dmg * xpPer * PVP_XP), b = Math.round(dmg * XP_PER_DAMAGE.defense * PVP_XP);
    if (a) w.giveXp(p, skill, a);
    if (b) w.giveXp(p, 'defense', b);
    w.healthXp(p, dmg, PVP_XP);   // Health for the hit you landed, and for the one you took
    w.healthXp(q, dmg, PVP_XP);
  }
  // Fight back if you were just standing there
  if (!q.pvp && !q.fight && !q.path && !q.doing && !q.pendingGrave) { q.pvp = p; q.chaseAt = null; }
  if (q.hp > 0) return;
  p.pvp = null;
  const d = duelOf(w, q);
  if (d) return endDuel(w, d, p, null);
  q.killedBy = p.name;
  w.die(q);
  w.game(p, `You have defeated ${q.name}!`);
}

// ---------- harsh death ----------
// Called from die() in a 'harsh' area: the bag AND worn gear drop in a pile where the player fell.
// Returns the text to add to the death message.
export function harshDrop(w, p, zone) {
  const text = p.killedBy ? ` You were slain by ${p.killedBy}.` : '';
  const items = p.bag.filter(Boolean).map((s) => ({ ...s }));
  for (const s of GEAR_SLOTS) if (p.gear[s]) items.push({ id: p.gear[s], n: 1 });
  if (!items.length) return text + ' You had nothing to lose.';
  const g = {
    id: w.nextGrave++, zone, x: p.x, y: p.y, acct: p.acct, owner: p.name, items,
    until: w.tickNo + SECS(GRAVE_SECONDS), pile: true, open: false, openAt: w.tickNo + SECS(LOCK_SECONDS),
  };
  w.graves.set(g.id, g);
  p.bag = emptyBag();
  p.gear = {};
  w.sendGear(p);
  w.broadcastZone(zone, { t: 'grave', g: pilePub(g) });
  return `${text} Everything you carried and wore lies where you fell in ${ZONES[zone]}. Only you can pick it up for the first minute, then anyone can. It crumbles after 5 minutes.`;
}

// ---------- leaving ----------
// Called first thing in disconnect(). Returns true to keep the body in the world for now.
export function pvpLeave(w, s) {
  const p = s.player;
  if (!p) return false;
  const d = duelOf(w, p);
  if (d) endDuel(w, d, foeIn(d, p), `${p.name} left`);   // also walks them out, before the save
  if (s.lingerUntil != null || w.closed) return false;
  if (s.ws.readyState === 1) return false;   // kicked by a second login, not a real logout
  if (!PVP_ZONES.has(p.zone) || p.pvpHitAt == null || w.tickNo - p.pvpHitAt >= SECS(TAG_SECONDS)) return false;
  s.lingerUntil = w.tickNo + SECS(LINGER_SECONDS);
  w.stopDoing(p);
  p.path = null; p.pvp = null; p.pending = null; p.pendingGrave = null;
  w.broadcastZone(p.zone, { t: 'sys', text: `${p.name} tried to slip away mid-fight. Their body stays here for ${LINGER_SECONDS} seconds.` });
  return true;
}

// ---------- duels ----------
function startDuel(w, a, b) {
  const d = { a, b, goAt: w.tickNo + SECS(DUEL_COUNTDOWN), until: w.tickNo + SECS(DUEL_MAX) };
  w.duel = d;
  [[a, ARENA.spots[0]], [b, ARENA.spots[1]]].forEach(([p, spot]) => {
    const foe = foeIn(d, p);
    w.stopDoing(p);
    w.closeWindows(p);
    p.fight = null; p.pvp = null; p.pendingGrave = null; p.duelAsk = null;
    p.hp = w.maxHp(p); p.dirty = true;
    w.teleport(p, spot.x, spot.y);
    w.sendStats(p);
    send(p, { t: 'duel', on: true, foe: foe.id, name: foe.name });
    w.game(p, `Your duel with ${foe.name} begins in ${DUEL_COUNTDOWN} seconds. Nothing is lost here. Leave by the gate to give up.`);
  });
  w.broadcast({ t: 'sys', text: `${a.name} and ${b.name} step into the duel arena!` });
}

// The duel is over: both back to full health outside the arena, with everything they came in with.
function endDuel(w, d, winner, why) {
  if (w.duel !== d) return;
  w.duel = null;
  [[d.a, ARENA.out[0]], [d.b, ARENA.out[1]]].forEach(([p, spot]) => {
    p.pvp = null; p.path = null;
    p.hp = w.maxHp(p); p.dirty = true;
    if (inArena(p)) w.teleport(p, spot.x, spot.y);
    w.sendStats(p);
    send(p, { t: 'duel', on: false });
  });
  if (!winner) return w.broadcast({ t: 'sys', text: `The duel between ${d.a.name} and ${d.b.name} ends in a draw.` });
  const loser = foeIn(d, winner);
  w.game(winner, 'You win the duel!');
  w.game(loser, 'You lose the duel, but nothing is lost. You are back to full health.');
  w.broadcast({ t: 'sys', text: `${winner.name} has won a duel against ${loser.name}${why ? ` (${why})` : ''}!` });
}

// The arena gate: walk out (and give up the duel), or hear how duels work.
export function arenaGate(w, p) {
  const d = duelOf(w, p);
  if (d) { w.game(p, 'You walk out of the arena and give up the duel.'); return endDuel(w, d, foeIn(d, p), `${p.name} walked out`); }
  if (inArena(p)) return w.teleport(p, ARENA.out[0].x, ARENA.out[0].y);
  w.game(p, w.duel ? `${w.duel.a.name} and ${w.duel.b.name} are fighting a duel.`
    : 'The duel arena. Right-click another player in Port Saltmere to challenge them. Nobody loses anything in a duel.');
}
