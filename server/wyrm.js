// Stage 7: the "Embers of the Wyrm" quest line and the Cinder Wyrm (agent WYRM).
//
// Quest stages (p.quests.wyrm.stage):
//   1  Captain Isolde Brack told you of the wyrm: pickpocket the noble in the plaza for the old map.
//   2  Smith a frost-iron ward at an anvil (Smithing 15, Runecrafting 18).
//   3  Find three seals in the Ashen Reach: from a drake, a fire demon and a locked ruin chest.
//   4  The seals opened the crater door: slay the Cinder Wyrm in its lair.
//   5  Done. The crater door always opens; the wyrm can be fought as often as you like.
//
// World hooks (small edits in world.js): arrive() acts 'captain', 'chest', 'crater'; thieve() -> afterThieve;
// makeStep() -> afterMake; killMob() -> onKill; mobTick() -> bossTick; mobAttack() -> fireCut;
// castAt() -> spellBonus; healMob() -> keepsFighting; handle() -> 'wyrmTest'.
import { ZONES, walkable, exitAt } from '../shared/map.js';
import {
  ITEMS, MONSTERS, QUEST_WYRM, WYRM, WARD_CUT, RUIN_CHEST, STUN_SECONDS, thieveChance,
  addItem, removeItem, countItem, roomFor, hitChance, gearStats,
} from '../shared/game.js';

const FAST = process.env.GAME_FAST === '1';
const TEST_HOOKS = process.env.GAME_TEST_HOOKS === '1';
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const roll = (n) => (Array.isArray(n) ? n[0] + Math.floor(Math.random() * (n[1] - n[0] + 1)) : n);
const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const mobPub = (m) => ({ id: m.id, type: m.type, x: m.x, y: m.y, hp: m.hp, max: MONSTERS[m.type].hp });

// Where the crater door puts you in the lair, and where the lair's mouth leads back to.
export const LAIR_IN = { x: 23, y: 32 };
const SEAL_FROM = { drake: 'seal_drake', fire_demon: 'seal_demon' };
const SEAL_CHANCE = 0.5;

const quest = (p) => p.quests.wyrm;
const stage = (p) => p.quests.wyrm?.stage || 0;
const has = (p, id) => countItem(p.bag, id) > 0 || (p.bank[id] || 0) > 0;

function give(w, p, id, n) {
  const got = addItem(p.bag, id, n);
  if (got < n) {
    p.bank[id] = (p.bank[id] || 0) + (n - got);
    w.game(p, `Your bag is full, so the ${lower(ITEMS[id].name)} is sent to your bank.`);
  }
  p.dirty = true;
}
function setStage(w, p, s, msg) {
  quest(p).stage = s;
  p.dirty = true;
  w.sendQuests(p);
  if (msg) w.game(p, msg);
}

// ---------- the captain ----------
export function talkCaptain(w, p, o) {
  const Q = QUEST_WYRM;
  const q = quest(p);
  if (!q) {
    p.quests.wyrm = { stage: 1 };
    p.dirty = true;
    w.sendQuests(p);
    w.game(p, `Quest started: ${Q.name}. Open the Quests tab to see your tasks.`);
    return w.say(p, o, "Thirty years I've sailed past the Ashen Reach, and every winter the sky over the crater glows. There's a wyrm asleep under it, mark me. Lady Vane in the plaza bought the only chart of the crater from my old first mate. She'll never sell it, but she keeps it in her coat... A quick hand could borrow it.");
  }
  if (q.stage === 1) {
    if (countItem(p.bag, 'wyrm_map')) return setStage(w, p, 2, 'The captain studies the old map.') || captainWard(w, p, o);
    return w.say(p, o, 'Lady Vane strolls the plaza by day. Light fingers, mind: Thieving 18 at the least.');
  }
  if (q.stage === 2) {
    if (countItem(p.bag, 'frost_ward')) return setStage(w, p, 3) || captainSeals(w, p, o);
    return captainWard(w, p, o);
  }
  if (q.stage === 3) return captainSeals(w, p, o);
  if (q.stage === 4) return w.say(p, o, "The crater stands open? Then the wyrm is waking. Take friends, keep the ward in your pack, and hit it with frost. I'll have a bottle waiting.");
  return w.say(p, o, 'They sing about you on the docks now. Go back and bring me another scale whenever it wakes again.');
}
function captainWard(w, p, o) {
  w.say(p, o, "See the crater marked here? Wyrm-fire melts plate like butter. You'll want a ward of frost-iron with frost runes bound into it: two frost-iron bars and ten frost runes at an anvil. Smithing 15, and Runecrafting 18 to bind the runes. Keep it in your pack and the fire won't bite so deep.");
}
function captainSeals(w, p, o) {
  const left = QUEST_WYRM.seals.filter((id) => !has(p, id)).map((id) => lower(ITEMS[id].name));
  if (!left.length) return w.say(p, o, 'Three seals! The map says the crater door at the top of the Ashen Reach takes all three. Beware: in the Reach, folk keep whatever you drop.');
  w.say(p, o, `The map shows three seals that lock the crater: one carried by a drake, one by a fire demon, and one sealed in a ruin chest. Still missing: ${left.join(', ')}. Through the Emberwall gate, and be careful out there.`);
}

// ---------- the noble's pocket ----------
export function afterThieve(w, p, o) {
  if (o.type !== 'noble' || stage(p) !== 1 || has(p, 'wyrm_map')) return;
  if (!roomFor(p.bag, 'wyrm_map')) return w.game(p, 'Your fingers brush a folded chart in her coat, but your bag is full.');
  addItem(p.bag, 'wyrm_map', 1);
  p.dirty = true;
  w.sendBag(p);
  setStage(w, p, 2, 'You also lift a folded, singed old map from her coat! Show it to Captain Brack on the docks.');
}

// ---------- the ward ----------
export function afterMake(w, p, id) {
  if (id === 'frost_ward' && stage(p) === 2) setStage(w, p, 3, 'The frost runes sink into the iron with a crackle of cold. The ward is ready: now for the three seals.');
}
// Fire from the wyrm (and its whelps) is cut while the ward is in your bag.
export function fireCut(p, dmg) {
  if (dmg && countItem(p.bag, 'frost_ward')) dmg = Math.max(1, Math.ceil(dmg * WARD_CUT));
  const charm = gearStats(p.gear).fireCut;   // stage 8: the Cinderguard charm
  return dmg && charm ? Math.max(1, Math.round(dmg * (1 - charm))) : dmg;
}
export function spellBonus(M, spell, dmg) {
  if (!M.frostWeak || !dmg) return dmg;
  if (spell === 'frost_bolt') return Math.ceil(dmg * WYRM.frostBonus);
  if (spell === 'ember_burst') return Math.max(1, Math.floor(dmg / 2));   // fire against a fire wyrm
  return dmg;
}

// ---------- locked ruin chests in the Ashen Reach ----------
export function openChest(w, p, o) {
  const C = RUIN_CHEST;
  if (p.stunUntil > w.tickNo || w.tickNo < (p.nextThieve || 0)) return;
  if (w.level(p, 'thieving') < C.level) return w.game(p, `You need Thieving level ${C.level} to pick the lock of this chest.`);
  const k = `${p.zone}:${o.x},${o.y}`;
  if (w.down.has(k)) return w.game(p, 'The chest hangs open and empty. Ash will bury it and it will lock again before long.');
  if (p.bag.filter((s) => !s).length < 2 && !countItem(p.bag, 'coins')) return w.game(p, 'Make some room in your bag first.');
  p.nextThieve = w.tickNo + 3;
  if (!FAST && Math.random() >= thieveChance(w.level(p, 'thieving'), C.level)) {
    p.stunUntil = w.tickNo + Math.round(STUN_SECONDS * 5);
    p.path = null;
    const dmg = Math.min(2 + Math.floor(Math.random() * 3), p.hp - 1);
    if (dmg > 0) {
      p.hp -= dmg; p.dirty = true;
      w.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: 0, dmg, hp: p.hp, max: w.maxHp(p) });
      w.sendStats(p);
    }
    return w.game(p, `A needle trap in the lock pricks you! You're stunned for ${STUN_SECONDS} seconds.`);
  }
  const got = [];
  for (const L of C.loot) {
    if (!ITEMS[L.id] || (!FAST && Math.random() >= L.chance)) continue;
    const n = roll(L.n);
    const added = addItem(p.bag, L.id, n);
    if (added) got.push(L.id === 'coins' ? `${added} coins` : lower(ITEMS[L.id].name));
  }
  if (stage(p) === 3 && !has(p, 'seal_chest')) {
    give(w, p, 'seal_chest', 1);
    got.push('a ruin seal');
    w.sendQuests(p);
  }
  w.down.set(k, w.tickNo + Math.round(C.regrow * 5));
  w.broadcastZone(p.zone, { t: 'node', k, down: true });
  p.dirty = true;
  w.sendBag(p);
  w.game(p, `The lock clicks open. Inside: ${got.join(', ') || 'only ash'}.`);
  w.giveXp(p, 'thieving', C.xp);
}

// ---------- the crater door ----------
export function craterDoor(w, p, o) {
  const s = stage(p);
  if (s >= 4) {
    w.game(p, 'The crater door grinds open. Heat rolls out of the dark.');
    return w.changeZone(p, { to: 'lair', tx: LAIR_IN.x, ty: LAIR_IN.y });
  }
  if (s === 3 && QUEST_WYRM.seals.every((id) => countItem(p.bag, id))) {
    for (const id of QUEST_WYRM.seals) removeItem(p.bag, id, 1);
    p.dirty = true;
    w.sendBag(p);
    setStage(w, p, 4, 'You press the three seals into the door. They flare, crumble to ash, and the crater door opens for you from now on.');
    w.broadcast({ t: 'sys', text: `${p.name} has broken the seals of the crater. Something stirs beneath the Ashen Reach...` });
    return w.changeZone(p, { to: 'lair', tx: LAIR_IN.x, ty: LAIR_IN.y });
  }
  if (s === 3) {
    const left = QUEST_WYRM.seals.filter((id) => !countItem(p.bag, id)).map((id) => lower(ITEMS[id].name));
    return w.game(p, `Three hollows are carved in the door. You still need to bring: ${left.join(', ')}.`);
  }
  w.game(p, 'A great door of black iron, warm to the touch, with three hollows carved in it. It will not move.');
}

// ---------- monsters dying ----------
export function onKill(w, mob, killer) {
  const M = MONSTERS[mob.type];
  // Quest seals from drakes and fire demons
  const seal = SEAL_FROM[mob.type];
  if (seal && stage(killer) === 3 && !has(killer, seal) && (FAST || Math.random() < SEAL_CHANCE)) {
    give(w, killer, seal, 1);
    w.sendBag(killer);
    w.sendQuests(killer);
    w.game(killer, `The ${lower(M.name)} drops a ${lower(ITEMS[seal].name)}, warm and humming!`);
  }
  // Whelps the wyrm called are gone for good
  if (mob.temp) w.mobs.delete(mob.id);
  if (mob.type !== 'cinder_wyrm') return;
  // The wyrm: everyone close by shares in it
  const near = w.inZone(mob.zone).filter((q) => q === killer || (q.hp > 0 && cheb(q, mob) <= 10));
  despawnWhelps(w, mob);
  mob.phase = 1;
  for (const q of near) {
    for (const u of WYRM.uniques) {
      if (!FAST && Math.random() >= u.chance) continue;
      give(w, q, u.id, 1);
      w.game(q, `Among the cooling scales you find: ${ITEMS[u.id].name}!`);
      if (u.chance <= 0.05) w.broadcast({ t: 'sys', text: `${q.name} found a ${lower(ITEMS[u.id].name)}!` });
    }
    if (stage(q) === 4) completeQuest(w, q);
    w.sendBag(q);
  }
  const names = near.map((q) => q.name);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  w.broadcast({ t: 'sys', text: `The Cinder Wyrm has fallen to ${who}! The Ashen Reach trembles.` });
}
function completeQuest(w, p) {
  const Q = QUEST_WYRM;
  quest(p).stage = 5;
  give(w, p, 'coins', Q.reward.coins);
  for (const [k, n] of Object.entries(Q.reward.xp)) w.giveXp(p, k, n);
  w.sendQuests(p);
  w.broadcast({ t: 'sys', text: `${p.name} completed the quest ${Q.name}!` });
  w.game(p, `Quest complete: ${Q.name}! You get ${Q.reward.coins} coins. Captain Brack will want to hear of this.`);
}

// ---------- the boss ----------
function phaseOf(mob) {
  const f = mob.hp / MONSTERS[mob.type].hp;
  return f <= 1 / 3 ? 3 : f <= 2 / 3 ? 2 : 1;
}
function roar(w, mob, text) {
  w.broadcastZone(mob.zone, { t: 'say', name: 'Cinder Wyrm', text, x: mob.x, y: mob.y });
}
// Runs every tick for a living boss, before its normal monster behaviour.
export function bossTick(w, mob) {
  const M = MONSTERS[mob.type];
  if (!mob.target) {
    // Nobody fighting it and back to full health: it settles down again
    if (mob.hp >= M.hp && (mob.phase || 1) > 1) { mob.phase = 1; despawnWhelps(w, mob); }
    return;
  }
  const ph = phaseOf(mob);
  const S = 5;   // ticks per second
  if (ph > (mob.phase || 1)) {
    mob.phase = ph;
    mob.breathAt = w.tickNo + 3;
    if (ph === 2) roar(w, mob, 'The wyrm rears up, smoke pouring from its jaws!');
    if (ph === 3) {
      roar(w, mob, 'The wyrm shrieks, and ember whelps crawl out of the lava!');
      mob.slamAt = w.tickNo + WYRM.slam.every * S;
      spawnWhelps(w, mob);
    }
  }
  if (mob.phase >= 2 && w.tickNo >= (mob.breathAt || 0)) {
    mob.breathAt = w.tickNo + WYRM.breath.every[mob.phase] * S;
    breathe(w, mob);
  }
  if (mob.phase === 3 && w.tickNo >= (mob.slamAt || 0)) {
    mob.slamAt = w.tickNo + WYRM.slam.every * S;
    slam(w, mob);
  }
}
function hurt(w, mob, p, dmg, fire) {
  if (fire) dmg = fireCut(p, dmg);
  dmg = Math.min(dmg, p.hp);
  p.hp -= dmg;
  p.dirty = true;
  w.healthXp(p, dmg);
  w.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: mob.id, dmg, hp: p.hp, max: w.maxHp(p), fire: fire || undefined });
  w.sendStats(p);
  if (p.hp <= 0) w.die(p);
}
function breathe(w, mob) {
  const B = WYRM.breath;
  const hit = w.inZone(mob.zone).filter((p) => p.hp > 0 && cheb(p, mob) <= B.range);
  if (!hit.length) return;
  roar(w, mob, 'FWOOOSH! A torrent of fire!');
  for (const p of hit) {
    const ward = countItem(p.bag, 'frost_ward') > 0;
    if (!ward && !p.wyrmWarned) { p.wyrmWarned = true; w.game(p, 'The fire sears straight through your armour. A frost-iron ward in your bag would turn half of it.'); }
    hurt(w, mob, p, roll(B.dmg), true);
  }
}
function slam(w, mob) {
  const hit = w.inZone(mob.zone).filter((p) => p.hp > 0 && cheb(p, mob) <= 1);
  if (!hit.length) return;
  roar(w, mob, 'The wyrm slams its tail into the ground!');
  for (const p of hit) {
    const def = w.level(p, 'defense');
    if (FAST || Math.random() < hitChance(MONSTERS[mob.type].att, def)) hurt(w, mob, p, roll(WYRM.slam.dmg), false);
  }
}
function spawnWhelps(w, mob) {
  const map = w.maps[mob.zone];
  mob.whelps = mob.whelps || [];
  w.nextTempMob = w.nextTempMob || 100000;
  const spots = [[-3, 2], [3, 2], [-3, -1], [3, -1], [0, 3], [-2, 3], [2, 3]];
  let made = 0;
  for (const [dx, dy] of spots) {
    if (made >= WYRM.whelps) break;
    const x = mob.hx + dx, y = mob.hy + dy;
    if (!walkable(map, x, y) || exitAt(map, x, y)) continue;
    const t = w.inZone(mob.zone).filter((p) => p.hp > 0).sort((a, b) => cheb(a, { x, y }) - cheb(b, { x, y }))[0] || null;
    const m = { id: w.nextTempMob++, type: 'ember_whelp', zone: mob.zone, hx: x, hy: y, x, y, hp: MONSTERS.ember_whelp.hp,
      target: t, next: w.tickNo + 4, moveAt: 0, dead: false, respawnAt: 0, temp: true };
    w.mobs.set(m.id, m);
    mob.whelps.push(m.id);
    w.broadcastZone(mob.zone, { t: 'mobSpawn', m: mobPub(m) });
    made++;
  }
}
function despawnWhelps(w, mob) {
  for (const id of mob.whelps || []) {
    const m = w.mobs.get(id);
    if (!m) continue;
    w.mobs.delete(id);
    for (const q of w.inZone(m.zone)) if (q.fight === m) q.fight = null;
    if (!m.dead) w.broadcastZone(m.zone, { t: 'mobDie', id });
  }
  mob.whelps = [];
}
// A boss doesn't heal back to full while anyone is still fighting it (one friend falling doesn't reset the fight).
export function keepsFighting(w, mob) {
  return !!MONSTERS[mob.type].boss && w.inZone(mob.zone).some((q) => q.hp > 0 && q.fight === mob);
}

// ---------- test hooks (GAME_TEST_HOOKS=1 only) ----------
// { t: 'wyrmTest', stage }        set this quest's stage
// { t: 'wyrmTest', go: { zone, x, y } }   move there
// { t: 'wyrmTest', near: type, hp }       step next to the first living monster of that type here and set its health
export function testHook(w, p, m) {
  if (!TEST_HOOKS) return;
  if (okInt(m.stage, 0, 5)) {
    if (m.stage) p.quests.wyrm = { stage: m.stage }; else delete p.quests.wyrm;
    p.dirty = true;
    w.sendQuests(p);
  }
  if (m.go && Object.hasOwn(ZONES, m.go.zone) && walkable(w.maps[m.go.zone], m.go.x, m.go.y)) {
    w.changeZone(p, { to: m.go.zone, tx: m.go.x, ty: m.go.y }, true);
  }
  if (typeof m.near === 'string') {
    const mob = [...w.mobs.values()].find((x) => x.zone === p.zone && x.type === m.near && !x.dead);
    if (!mob) return w.game(p, 'test: no such monster here');
    if (okInt(m.hp, 1, 100000)) {
      mob.hp = m.hp;
      w.broadcastZone(mob.zone, { t: 'mobHp', id: mob.id, hp: mob.hp, max: MONSTERS[mob.type].hp });
    }
    const map = w.maps[p.zone];
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = mob.x + dx, y = mob.y + dy;
      if (walkable(map, x, y) && !exitAt(map, x, y)) {
        p.x = x; p.y = y; p.path = null; p.pending = null; p.dirty = true;
        w.broadcastZone(p.zone, { t: 'pos', m: [[p.id, x, y]], tele: true });
        break;
      }
    }
    send(p.ws, { t: 'wyrmTest', mob: mobPub(mob) });
  }
}
