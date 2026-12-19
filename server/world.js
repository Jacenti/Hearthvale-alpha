// The live world: who is online, which area they are in, what they are doing, their bags, banks,
// skills, gear and quests. The server decides everything; browsers only send clicks and draw.
import { Market } from './market.js';
import * as wyrm from './wyrm.js';   // stage 7: Embers of the Wyrm and the Cinder Wyrm
import { buildMap, findPath, pathToObject, pathBeside, objectAt, isNextTo, walkable, exitAt, ZONES, W, H } from '../shared/map.js';
import {
  ITEMS, SKILL_NAME, BAG_SLOTS, stackOf, levelFor, emptyBag, roomFor, moveSlot, swapBank, BIND_STACK, addItem, removeItem, countItem, hasTool,
  bestTool, toolsOf, notedOf, unnote, TIER_BONUS, ROLL_TICKS, gatherChance, TREES, FISH, FISH_SPOT, ROCKS, COOK_TICKS, COOKING, burnChance,
  MAKE_TICKS, RECIPES, GEAR_SLOTS, QUEST_FRESH, freshDone, MAX_LEVEL,
  ATTACK_TICKS, REGEN_TICKS, maxHpFor, FOOD, gearStats, maxHitFor, hitChance, XP_PER_DAMAGE, SPEC_PER_HIT,
  MONSTERS, DEATH, GRAVE_SECONDS, ALTARS, SPELLS, SPELL_RANGE, MAGIC_XP_PER_DAMAGE, hasRunes,
  VALUE, sellPrice, SHOPS, QUEST_CINDER, SUMMONS, SUMMON_SECONDS, SUMMON_XP_PER_DAMAGE, THIEVE, STUN_SECONDS, thieveChance,
  BOWS, ARROWS, RANGED_XP_PER_DAMAGE, ARROW_RECOVER, rangedMaxHit, WEAK_DEF, QUEST_FLETCH, QUEST_PYRE,
  PYRE_TICKS, PYRE_WOOD, BLESS_MAX, GODS, WOOD_TIER, totalLevel,
  masteryStars, MASTERY_STAR_XP, MASTERY_TITLES, HEALTH_XP_PER_DAMAGE, combatLevel, ignoresYou, calmIn,
} from '../shared/game.js';
import { pvpMessage, pvpTick, harshDrop, pvpLeave, arenaGate } from './pvp.js';
import * as party from './party.js';   // stage 8: parties
import * as board from './board.js';
import { validLook } from '../shared/looks.js';   // character looks: the hero maker and the looking glass   // stage 8: the Hearth Board (daily jobs, tokens, cosmetics)
import * as deeps from './deeps.js';   // stage 8: the Deeps and the Gloam Warden
import * as creatures from './creatures.js';
import { STAFF } from '../shared/creatures.js';   // the Gelmire slimes, the Howlwood wolves, the bestiary and the prism staff

const pick = (l) => l[Math.floor(Math.random() * l.length)];
// Shown before the Emberwall gate lets anyone through (stage 7)
const ASHEN_WARNING = 'Beyond lies the Ashen Reach: open PvP, everything you carry and wear drops when you die. Enter?';

export const TICK_MS = Number(process.env.GAME_TICK_MS) || 200;   // one tile of walking per tick (tests may speed it up)
const SAVE_EVERY_MS = 10_000;
const NAME_RE = /^[A-Za-z0-9_\- ]{3,12}$/;
const CHAT_MAX = 120;
const CHAT_GAP_MS = 700;
const AUTH_TRIES_PER_MIN = 6;
// Tests set GAME_FAST=1 (every roll succeeds, nothing burns or runs out) and GAME_XP (XP multiplier).
const FAST = process.env.GAME_FAST === '1';
const XP_MULT = Math.max(1, Number(process.env.GAME_XP) || 1);
// Tests only: GAME_TEST_HOOKS=1 lets a test set its own health. Never set on the live game.
const TEST_HOOKS = process.env.GAME_TEST_HOOKS === '1';

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

// Pick a tunic and hair colour from the name, so each player looks different.
function lookFor(name) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 32;
}

const doingPub = (p) => p.doing ? { a: p.doing.type, x: p.doing.obj.x, y: p.doing.obj.y, tier: p.doing.tier || 0 } : null;
const pub = (p) => ({ id: p.id, name: p.name, look: p.look, x: p.x, y: p.y, gear: p.gear, doing: doingPub(p), pet: p.pet ? p.pet.type : null, tl: totalLevel(p.xp), cb: combatLevel(p.xp), cos: board.cosPub(p) });
const RANKS_GAP_MS = 2000;
const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const nodeKey = (zone, o) => `${zone}:${o.x},${o.y}`;
const nameOf = (id) => ITEMS[id]?.name || id;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const mobPub = creatures.mobPub;
const gravePub = (g) => ({ id: g.id, x: g.x, y: g.y, owner: g.owner, pile: g.pile, open: g.open });
const SECS = (n) => Math.round((n * 1000) / TICK_MS);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// Saved progress, checked so a damaged save can't break the game.
function loadData(raw) {
  let d = {};
  try { d = raw ? JSON.parse(raw) : {}; } catch { d = {}; }
  const bag = emptyBag();
  if (Array.isArray(d.bag)) {
    d.bag.slice(0, BAG_SLOTS).forEach((s, i) => {
      if (s && ITEMS[s.id] && okInt(s.n, 1, stackOf(s.id))) bag[i] = { id: s.id, n: s.n };
    });
  }
  const bank = {};
  if (d.bank && typeof d.bank === 'object') {
    for (const [id, n] of Object.entries(d.bank)) if (ITEMS[id] && okInt(n, 1, 1e12)) bank[id] = n;
  }
  const bankOrder = Array.isArray(d.bankOrder) ? [...new Set(d.bankOrder)].filter((id) => typeof id === 'string' && Object.hasOwn(ITEMS, id)) : [];
  const xp = {};
  if (d.xp && typeof d.xp === 'object') {
    for (const [s, n] of Object.entries(d.xp)) if (SKILL_NAME[s] && okInt(n, 0, 1e9)) xp[s] = n;
  }
  const gear = {};
  if (d.gear && typeof d.gear === 'object') {
    for (const s of GEAR_SLOTS) if (ITEMS[d.gear[s]]?.slot === s) gear[s] = d.gear[s];
  }
  const quests = d.quests && typeof d.quests === 'object' ? d.quests : {};
  const zone = ZONES[d.zone] ? d.zone : 'hearthvale';
  const hp = okInt(d.hp, 1, 1000) ? d.hp : null;   // null: start at full health
  // A pyre blessing: which god, how strong (1-4) and when it ends (a real time, so it runs out while away)
  const b = d.bless;
  const bless = b && GODS[b.god] && okInt(b.tier, 1, 4) && Number.isFinite(b.until) && b.until > Date.now()
    ? { god: b.god, tier: b.tier, until: Math.min(b.until, Date.now() + BLESS_MAX * 1000) } : null;
  return { bag, bank, bankOrder, xp, gear, quests, zone, hp, bless, hearth: board.loadHearth(d.hearth), beasts: creatures.beastsOf(d.beasts), staff: creatures.staffUpsOf(d.staff) };
}

export class World {
  constructor(db) {
    this.db = db;
    this.maps = {};
    for (const z of Object.keys(ZONES)) this.maps[z] = buildMap(z);
    this.sessions = new Set();
    this.byAccount = new Map(); // account id -> session
    this.nextId = 1;
    this.tickNo = 0;
    this.down = new Map();      // felled trees and emptied rocks: "zone:x,y" -> tick when it is back
    this.taken = new Map();     // items taken from each tree or rock since it last grew back
    // Monsters, one entry each, spawned at the homes each map lists.
    this.mobs = new Map();
    let mid = 1;
    for (const [zone, map] of Object.entries(this.maps)) {
      for (const sp of map.mobs || []) {
        const m = { id: mid++, type: sp.type, zone, hx: sp.x, hy: sp.y, x: sp.x, y: sp.y, hp: MONSTERS[sp.type].hp,
          target: null, next: 0, moveAt: 0, dead: false, respawnAt: 0 };
        this.mobs.set(m.id, m);
      }
    }
    deeps.initDeeps(this);            // stage 8: each party gets its own copy of the Deeps
    party.initParty(this);            // stage 8: parties (server/party.js)
    this.market = new Market(this);   // stage 7: Port Saltmere market board (server/market.js)
    this.graves = new Map();    // bags dropped on death: id -> { zone, x, y, acct, owner, items, until }
    this.nextGrave = 1;
    this.timers = [
      setInterval(() => this.tick(), TICK_MS),
      setInterval(() => this.saveAll(), SAVE_EVERY_MS),
    ];
  }

  mapOf(p) { return this.maps[p.zone]; }

  connect(ws) {
    const s = { ws, player: null, authTries: [], authBusy: false, lastChat: 0 };
    this.sessions.add(s);
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      let m;
      try { m = JSON.parse(data.toString()); } catch { return; }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
      this.handle(s, m).catch((e) => console.error('handle error:', e));
    });
    ws.on('close', () => this.disconnect(s));
    ws.on('error', () => {});
  }

  async handle(s, m) {
    if (!s.player) {
      if (m.t === 'auth') await this.auth(s, m);
      return;
    }
    const p = s.player;
    if (m.t === 'move' || m.t === 'act' || m.t === 'attack' || m.t === 'grave') p.pvp = null;   // stop fighting a player
    if (this.market.handle(p, m)) return;   // stage 7: market* messages
    switch (m.t) {
      case 'move': {
        if (!okInt(m.x, 0, W - 1) || !okInt(m.y, 0, H - 1)) return;
        p.fight = null; p.pendingGrave = null;
        this.stopDoing(p);
        this.closeWindows(p);
        const path = findPath(this.mapOf(p), p.x, p.y, m.x, m.y);
        p.path = path.length ? path : null;
        p.pending = null;
        break;
      }
      case 'act': {
        if (!okInt(m.x, 0, W - 1) || !okInt(m.y, 0, H - 1)) return;
        const o = objectAt(this.mapOf(p), m.x, m.y);
        if (!o) return;
        p.fight = null; p.pendingGrave = null;
        this.stopDoing(p);
        this.closeWindows(p);
        const path = pathToObject(this.mapOf(p), p.x, p.y, o);
        p.path = path.length ? path : null;
        p.pending = o;
        break;
      }
      case 'chat': {
        if (typeof m.text !== 'string') return;
        const text = m.text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, CHAT_MAX);
        if (!text) return;
        const now = Date.now();
        if (now - s.lastChat < CHAT_GAP_MS) return;
        s.lastChat = now;
        if (party.partyChat(this, p, text)) break;   // "/p ..." talks to the party only
        this.broadcast({ t: 'chat', id: p.id, name: p.name, text });
        break;
      }
      case 'drop': {
        if (!okInt(m.slot, 0, BAG_SLOTS - 1) || !p.bag[m.slot]) return;
        const it = p.bag[m.slot];
        p.bag[m.slot] = null;
        p.dirty = true;
        this.game(p, `You drop the ${lower(nameOf(it.id))}${it.n > 1 ? ` (${it.n})` : ''}.`);
        this.sendBag(p);
        break;
      }
      case 'moveSlot': {   // drag and drop in the bag: swap two slots
        if (!okInt(m.a, 0, BAG_SLOTS - 1) || !okInt(m.b, 0, BAG_SLOTS - 1)) return;
        if (moveSlot(p.bag, m.a, m.b)) p.dirty = true;
        this.sendBag(p);   // even when nothing moved, so the browser's guess is put right
        break;
      }
      case 'dep': {
        if (!p.banking || !okInt(m.slot, 0, BAG_SLOTS - 1) || !p.bag[m.slot]) return;
        this.deposit(p, [p.bag[m.slot].id]);
        break;
      }
      case 'depAll': {
        if (!p.banking) return;
        this.deposit(p, [...new Set(p.bag.filter(Boolean).map((it) => it.id))]);
        break;
      }
      case 'wd': {
        if (!p.banking || typeof m.id !== 'string' || !Object.hasOwn(p.bank, m.id)) return;
        const have = p.bank[m.id];
        const as = m.noted && notedOf(m.id) ? notedOf(m.id) : m.id;   // take out as notes: any number in one slot
        const room = roomFor(p.bag, as);
        if (!room) return this.game(p, 'Your bag is full.');
        const n = Math.min(have, room, m.all ? Infinity : stackOf(m.id));
        addItem(p.bag, as, n);
        p.bank[m.id] -= n;
        if (!p.bank[m.id]) delete p.bank[m.id];
        p.dirty = true;
        this.sendBag(p);
        this.sendBank(p);
        break;
      }
      case 'bankSwap': {   // drag and drop in the bank: two items swap places
        if (!p.banking) return;
        const order = swapBank(p.bank, p.bankOrder, m.a, m.b);
        if (order) { p.bankOrder = order; p.dirty = true; }
        this.sendBank(p);
        break;
      }
      case 'closeBank':
        this.closeBank(p);
        break;
      case 'make': {
        if (typeof m.id !== 'string' || !Object.hasOwn(RECIPES, m.id)) return;
        const n = m.all ? 999 : okInt(m.n, 1, 999) ? m.n : 1;
        this.startMake(p, m.id, n);
        break;
      }
      case 'spell': {
        // null puts the spell away; otherwise it must be a known spell your Magic level allows
        if (m.id === null) { p.spell = null; p.dirty = true; send(p.ws, { t: 'spell', spell: null }); break; }
        const sp = SPELLS[m.id];
        if (!sp || !Object.hasOwn(SPELLS, m.id)) return;
        if (this.level(p, 'magic') < sp.level) return this.game(p, `You need Magic level ${sp.level} to cast ${sp.name}.`);
        p.spell = m.id; p.dirty = true;
        send(p.ws, { t: 'spell', spell: p.spell });
        break;
      }
      case 'attack': {
        const mob = this.mobs.get(m.id);
        if (!mob || mob.dead || mob.zone !== p.zone) return;
        this.stopDoing(p);
        this.closeWindows(p);
        p.pending = null; p.pendingGrave = null; p.path = null;
        p.fight = mob; p.chaseAt = null;
        break;
      }
      case 'eat': {
        if (!okInt(m.slot, 0, BAG_SLOTS - 1)) return;
        this.eat(p, m.slot);
        break;
      }
      case 'grave': {
        const g = this.graves.get(m.id);
        if (!g || g.zone !== p.zone) return;
        if (g.acct !== p.acct && !g.open) return this.game(p, g.pile ? `Only ${g.owner} can take these for now.` : `These belong to ${g.owner}.`);
        this.stopDoing(p);
        this.closeWindows(p);
        p.fight = null; p.pending = null;
        const path = findPath(this.mapOf(p), p.x, p.y, g.x, g.y);
        p.path = path.length ? path : null;
        p.pendingGrave = g;
        break;
      }
      case 'summon': {
        if (!okInt(m.slot, 0, BAG_SLOTS - 1)) return;
        this.summon(p, m.slot);
        break;
      }
      case 'buy': {
        if (!p.shop || typeof m.id !== 'string' || !SHOPS[p.shop].stock.includes(m.id)) return;
        this.buy(p, m.id, okInt(m.n, 1, 100) ? m.n : 1);
        break;
      }
      case 'sell': {
        if (!p.shop || !okInt(m.slot, 0, BAG_SLOTS - 1) || !p.bag[m.slot]) return;
        this.sell(p, p.bag[m.slot].id, m.all ? Infinity : 1);
        break;
      }
      case 'closeShop':
        this.closeShop(p);
        break;
      case 'attackP': case 'duel': case 'duelAccept': case 'duelNo': case 'testGo':   // stage 7, server/pvp.js
        pvpMessage(this, p, m);
        break;
      case 'setLook':   // the hero maker: only right after creating a hero, or at the looking glass
        if (!p.lookOpen || !validLook(m.look)) return;
        p.lookOpen = false;
        p.look = m.look;
        this.db.setLook(p.acct, m.look);
        this.broadcastZone(p.zone, { t: 'look', id: p.id, look: m.look });
        break;
      case 'lookClose':
        p.lookOpen = false;
        break;
      case 'boardBuy': case 'cosmetic': case 'boardClose': case 'testBoard':   // stage 8, server/board.js
        board.boardMessage(this, p, m);
        break;
      case 'partyInvite': case 'partyAccept': case 'partyNo': case 'partyLeave':   // stage 8, server/party.js
        party.partyMessage(this, p, m);
        break;
      case 'testHp':
        if (TEST_HOOKS && okInt(m.hp, 1, 1000)) {
          p.hp = m.hp; this.sendStats(p);
          // calm: monsters in the zone forget this player (keeps PvP tests free of stray bites)
          if (m.calm) for (const mob of this.mobs.values()) if (mob.zone === p.zone) { if (mob.target === p) mob.target = null; mob.calmUntil = this.tickNo + SECS(30); }
        }
        break;
      case 'wyrmTest':   // tests only (GAME_TEST_HOOKS): quest stage, moving, monster health
        wyrm.testHook(this, p, m);
        break;
      case 'staffUp':   // Gelwright Pell tunes the prismatic slime staff
        creatures.staffUp(this, p, m.k);
        break;
      case 'creatureTest':   // tests only: variants, respawns, moving monsters
        if (TEST_HOOKS) creatures.testHook(this, p, m);
        break;
      case 'testStun':   // tests only: stunned as if caught thieving
        if (TEST_HOOKS && okInt(m.secs, 1, 30)) p.stunUntil = this.tickNo + SECS(m.secs);
        break;
      case 'testGive':   // tests only: put items in the bag and set skill XP
        if (!TEST_HOOKS) return;
        for (const [id, n] of Object.entries(m.items || {})) if (Object.hasOwn(ITEMS, id) && okInt(n, 1, 1000)) addItem(p.bag, id, n);
        for (const [k, n] of Object.entries(m.xp || {})) if (Object.hasOwn(SKILL_NAME, k) && okInt(n, 0, 1e6)) p.xp[k] = n;
        this.sendBag(p);
        break;
      case 'gate': {
        // Confirmed the warning at the Emberwall gate: through into the Ashen Reach, if still beside it
        const map = this.mapOf(p);
        const gate = map.objs.find((o) => o.act === 'gate' && isNextTo(o, p.x, p.y));
        if (!gate || p.hp <= 0) return;
        this.stopDoing(p);
        this.game(p, 'The great gate grinds open, and hot ash blows through.');
        this.changeZone(p, gate.to);
        break;
      }
      case 'closeMake':
        p.station = null;
        break;
      case 'inspect': {   // right-click a player: their gear, health and skills
        if (!okInt(m.id, 0, 1e9)) return;
        const now = Date.now();
        if (now - (p.lastInspect || 0) < 300) return;
        p.lastInspect = now;
        const q = this.online().find((x) => x.id === m.id);
        if (!q || q.zone !== p.zone) return this.game(p, "You can't see them from here.");
        send(p.ws, { t: 'inspect', id: q.id, name: q.name, gear: q.gear, xp: q.xp, maxHp: this.maxHp(q), cos: board.cosPub(q) });
        break;
      }
      case 'ranks': {
        const now = Date.now();
        if (now - (p.lastRanks || 0) < RANKS_GAP_MS) return;
        p.lastRanks = now;
        send(p.ws, { t: 'ranks', list: this.ranks() });
        break;
      }
      case 'wear': {
        if (!okInt(m.slot, 0, BAG_SLOTS - 1)) return;
        this.wear(p, m.slot);
        break;
      }
      case 'unwear': {
        if (!GEAR_SLOTS.includes(m.s)) return;
        this.unwear(p, m.s);
        break;
      }
    }
  }

  async auth(s, m) {
    if (s.authBusy) return;
    const now = Date.now();
    s.authTries = s.authTries.filter((t) => now - t < 60_000);
    if (s.authTries.length >= AUTH_TRIES_PER_MIN) {
      return send(s.ws, { t: 'authErr', msg: 'Too many tries. Wait a minute and try again.' });
    }
    s.authTries.push(now);

    const name = typeof m.name === 'string' ? m.name.trim().replace(/\s+/g, ' ') : '';
    const pass = typeof m.pass === 'string' ? m.pass : '';
    if (!NAME_RE.test(name)) {
      return send(s.ws, { t: 'authErr', msg: 'Names are 3 to 12 letters, numbers, spaces, - or _.' });
    }
    if (pass.length < 6 || pass.length > 72) {
      return send(s.ws, { t: 'authErr', msg: 'Passwords are 6 to 72 characters.' });
    }

    s.authBusy = true;
    try {
      const r = m.mode === 'register'
        ? await this.db.register(name, pass, lookFor(name), this.maps.hearthvale.spawn)
        : await this.db.login(name, pass);
      if (r.err) return send(s.ws, { t: 'authErr', msg: r.err });
      if (s.ws.readyState !== 1 || s.player) return;
      this.enter(s, r.row, m.mode === 'register');
    } finally {
      s.authBusy = false;
    }
  }

  enter(s, row, fresh = false) {
    let x = row.x, y = row.y;
    let data = null;
    // Logged in somewhere else: close that session and carry on from where it stood.
    const old = this.byAccount.get(row.id);
    if (old && old.player) {
      const op = old.player;
      x = op.x; y = op.y;
      data = { bag: op.bag, bank: op.bank, bankOrder: op.bankOrder, xp: op.xp, gear: op.gear, quests: op.quests, zone: op.zone, hp: op.hp, bless: op.bless, hearth: op.hearth, beasts: op.beasts, staff: op.staff };
      send(old.ws, { t: 'kicked', msg: 'You logged in from somewhere else.' });
      this.disconnect(old);
      old.ws.close();
    }
    if (!data) data = loadData(row.data);
    data.zone = deeps.routeZone(this, row.id, data.zone);   // the Deeps: back into your own copy
    const map = this.maps[data.zone];
    if (!walkable(map, x, y) || exitAt(map, x, y)) ({ x, y } = map.spawn);

    const p = {
      id: this.nextId++, acct: row.id, name: row.name, look: row.look, x, y,
      path: null, pending: null, doing: null, banking: false, station: null, dirty: false, ws: s.ws,
      fight: null, nextSwing: 0, spec: 0, pendingGrave: null,
      ...data,
    };
    if (fresh) p.lookOpen = true;   // a new hero: the client opens the hero maker
    if (!p.hp || p.hp > this.maxHp(p)) p.hp = this.maxHp(p);
    s.player = p;
    this.byAccount.set(row.id, s);

    send(s.ws, {
      t: 'welcome', you: p.id, tick: TICK_MS, zone: deeps.baseZone(p.zone), players: this.inZone(p.zone).map(pub),
      bag: p.bag, xp: p.xp, gear: p.gear, quests: p.quests, down: this.downIn(p.zone),
      ...this.zoneThings(p.zone), hp: p.hp, maxHp: this.maxHp(p), spec: p.spec, spell: p.spell || null, bless: this.blessing(p), fresh: fresh || undefined,
    });
    this.broadcastZone(p.zone, { t: 'join', p: pub(p) }, s);
    this.sendRoster();
    this.broadcast({ t: 'sys', text: `${p.name} has arrived in ${ZONES[p.zone]}.` });
    this.market.greet(p);
    party.partyGreet(this, p);
    board.boardGreet(this, p);
    creatures.greet(this, p);
    if (!p.quests.fresh) this.game(p, 'Elder Maren in the town square has work for newcomers. Click her to talk.');
    else if (!hasTool(toolsOf(p), 'pick') && !p.bank.crude_pickaxe && !p.bank.copper_pickaxe) {
      this.game(p, 'New: mining has arrived in Copperdeep! Elder Maren has a pickaxe for you.');
    }
    console.log(`+ ${p.name} (${this.online().length} online)`);
  }

  disconnect(s) {
    if (pvpLeave(this, s)) return;   // hit by a player moments ago: the body stays a while (server/pvp.js)
    if (!this.sessions.delete(s)) return;
    const p = s.player;
    if (!p) return;
    s.player = null;
    p.gone = true;
    party.partyLeaveOnQuit(this, p);
    this.save(p);
    if (this.byAccount.get(p.acct) === s) this.byAccount.delete(p.acct);
    this.broadcastZone(p.zone, { t: 'leave', id: p.id });
    this.sendRoster();
    this.broadcast({ t: 'sys', text: `${p.name} has left.` });
    console.log(`- ${p.name} (${this.online().length} online)`);
  }

  online() {
    const list = [];
    for (const s of this.sessions) if (s.player) list.push(s.player);
    return list;
  }
  inZone(zone) { return this.online().filter((p) => p.zone === zone); }
  downIn(zone) { return [...this.down.keys()].filter((k) => k.startsWith(zone + ':')).map(deeps.pubKey); }
  // Monsters alive and dropped bags in an area, for someone arriving there.
  zoneThings(zone) {
    return {
      mobs: [...this.mobs.values()].filter((m) => m.zone === zone && !m.dead).map(mobPub),
      graves: [...this.graves.values()].filter((g) => g.zone === zone).map(gravePub),
    };
  }
  sendRoster() {
    this.broadcast({ t: 'roster', list: this.online().map((p) => ({ id: p.id, name: p.name, zone: deeps.baseZone(p.zone) })) });
  }

  tick() {
    this.tickNo++;
    const moves = {};
    const arrived = [];
    const crossing = [];
    for (const p of this.online()) {
      const map = this.mapOf(p);
      if (p.stunUntil > this.tickNo) continue;   // caught thieving: dazed for a moment
      if (p.path && p.path.length) {
        const [nx, ny] = p.path.shift();
        if (!walkable(map, nx, ny) || Math.abs(nx - p.x) > 1 || Math.abs(ny - p.y) > 1) {
          p.path = null;
        } else {
          p.x = nx; p.y = ny; p.dirty = true;
          (moves[p.zone] ||= []).push([p.id, nx, ny]);
          if (!p.path.length) p.path = null;
          const ex = exitAt(map, nx, ny);
          if (ex) { crossing.push([p, ex]); continue; }
        }
      }
      // Arrived next to the thing they clicked: use it.
      if (p.pending && !p.path) arrived.push(p);
    }
    for (const [zone, m] of Object.entries(moves)) this.broadcastZone(zone, { t: 'pos', m });
    for (const [p, ex] of crossing) this.changeZone(p, ex);
    for (const p of arrived) this.arrive(p);

    // Chopping, fishing, mining, cooking, smelting, making
    for (const p of this.online()) {
      if (p.doing && this.tickNo >= p.doing.next) this.step(p);
    }

    // Fighting, monsters, health coming back, dropped bags
    for (const p of this.online()) {
      if (p.fight) this.fightTick(p);
      if (p.pet) this.petTick(p);
      if (p.pendingGrave && !p.path) this.takeGrave(p);
      if (p.dot) creatures.playerTick(this, p);
      if (this.tickNo % REGEN_TICKS === 0 && p.hp < this.maxHp(p)) { p.hp++; p.dirty = true; this.sendStats(p); }
    }
    const mm = {};
    for (const mob of this.mobs.values()) this.mobTick(mob, mm);
    for (const [zone, list] of Object.entries(mm)) this.broadcastZone(zone, { t: 'mpos', m: list });
    pvpTick(this);
    party.partyTick(this);
    deeps.roomsTick(this);
    for (const g of this.graves.values()) {
      if (this.tickNo < g.until) continue;
      this.graves.delete(g.id);
      this.broadcastZone(g.zone, { t: 'graveGone', id: g.id });
      const owner = this.online().find((q) => q.acct === g.acct);
      if (owner) this.game(owner, 'Your dropped items have crumbled to dust.');
    }

    // Trees growing back, rocks filling with ore again
    for (const [k, until] of this.down) {
      if (this.tickNo >= until) {
        this.down.delete(k);
        this.broadcastZone(k.split(':')[0], { t: 'node', k: deeps.pubKey(k), down: false });
      }
    }
  }

  changeZone(p, ex, quiet) {
    this.stopDoing(p);
    this.closeWindows(p);
    p.fight = null; p.pendingGrave = null;
    this.broadcastZone(p.zone, { t: 'leave', id: p.id }, this.byAccount.get(p.acct));
    p.zone = deeps.routeZone(this, p.acct, ex.to); p.x = ex.tx; p.y = ex.ty;
    p.path = null; p.pending = null; p.dirty = true;
    send(p.ws, { t: 'zone', zone: deeps.baseZone(p.zone), players: this.inZone(p.zone).map(pub), down: this.downIn(p.zone), ...this.zoneThings(p.zone) });
    this.broadcastZone(p.zone, { t: 'join', p: pub(p) }, this.byAccount.get(p.acct));
    this.sendRoster();
    if (!quiet) this.game(p, `You arrive in ${ZONES[p.zone]}.`);
  }

  arrive(p) {
    const o = p.pending;
    p.pending = null;
    if (!isNextTo(o, p.x, p.y)) {
      send(p.ws, { t: 'sys', text: "You can't reach that from here." });
      return;
    }
    switch (o.act) {
      case 'banker': return this.openBank(p, o);
      case 'elder': return this.talkElder(p, o);
      case 'chop': return this.startGather(p, o, 'chop');
      case 'fish': return this.startGather(p, o, 'fish');
      case 'mine': return this.startGather(p, o, 'mine');
      case 'cook': return this.startCook(p, o);
      case 'furnace': return this.startSmelt(p, o);
      case 'anvil':
      case 'bench': return this.openMake(p, o);
      case 'altar': return this.bindRunes(p, o);
      case 'obelisk': return this.openMake(p, o);
      case 'thieve': {   // keeps stealing until you click something else (and picks up again after a stun)
        if (this.thieve(p, o) !== 'stop') this.startDoing(p, 'thieve', o, Math.max(3, (p.stunUntil || 0) - this.tickNo, (p.nextThieve || 0) - this.tickNo));
        return;
      }
      case 'shop': return this.openShop(p, o);
      case 'hask': return this.talkHask(p, o);
      case 'ferry':
        this.say(p, o, o.kind === 'boat' ? 'You row back across the pond.' : 'Climb in! I will row you over to Tidecall Isle.');
        return this.teleport(p, o.to.x, o.to.y);
      case 'door': return this.cinderDoor(p, o);
      case 'gate': return send(p.ws, { t: 'gatePrompt', text: ASHEN_WARNING });
      case 'deeps': return deeps.enterDeeps(this, p);       // stage 8: the Copperdeep tunnel mouth
      case 'pick': return deeps.pickGlowcap(this, p, o);
      case 'fletcher': return this.talkFletcher(p, o);
      case 'odran': return this.talkOdran(p, o);
      case 'pyre': return this.startPyre(p, o);
      case 'market': return this.market.open(p, o);
      case 'hboard': return board.openBoard(this, p, o);
      case 'gelwright': return creatures.talkPell(this, p, o);
      case 'mirror':
        p.lookOpen = true;
        return send(p.ws, { t: 'lookOpen' });   // stage 8: the Hearth Board
      case 'arena': return arenaGate(this, p);
      case 'target': return this.game(p, 'A straw target, bristling with old arrows. Fletcher Rowan teaches archery here.');
      case 'captain': return wyrm.talkCaptain(this, p, o);   // stage 7 wyrm quest
      case 'chest': return wyrm.openChest(this, p, o);
      case 'crater': return wyrm.craterDoor(this, p, o);
      default: this.say(p, o, 'Nothing happens.');
    }
  }

  // Runecrafting: one stack of essence becomes runes each tick, until it runs out or you walk away.
  bindRunes(p, o) {
    const a = ALTARS[o.type];
    if (!a) return this.say(p, o, 'Nothing happens.');
    const lvl = this.level(p, 'runecrafting');
    if (lvl < a.level) return this.game(p, `You need Runecrafting level ${a.level} to use the ${a.name}.`);
    if (!countItem(p.bag, 'rune_essence')) return this.game(p, `The ${a.name} hums softly. Bring rune essence from Copperdeep to bind it.`);
    this.startDoing(p, 'bind', o, 1, { made: 0 });
    this.bindStep(p);
  }
  bindStep(p) {
    const d = p.doing, a = ALTARS[d.obj.type];
    const n = removeItem(p.bag, 'rune_essence', BIND_STACK);
    if (n) {
      addItem(p.bag, a.rune, n);   // runes stack without limit, and a whole stack of essence just freed a slot
      d.made += n;
      p.dirty = true;
      this.sendBag(p);
      this.giveXp(p, 'runecrafting', a.xp * n);
    }
    if (!countItem(p.bag, 'rune_essence')) this.stopDoing(p);
  }

  // ---------- skills ----------
  level(p, skill) { return levelFor(p.xp[skill] || 0); }

  giveXp(p, skill, n) {
    n *= XP_MULT;
    const b = this.blessing(p);
    if (b && GODS[b.god].xp && skill !== 'pyre') n = Math.round(n * (1 + GODS[b.god].xp[b.tier]));
    const before = this.level(p, skill);
    const starsBefore = masteryStars(p.xp[skill] || 0);
    p.xp[skill] = (p.xp[skill] || 0) + n;
    p.dirty = true;
    const after = this.level(p, skill);
    send(p.ws, { t: 'xp', s: skill, xp: p.xp[skill], gain: n });
    if (after > before) {
      send(p.ws, { t: 'level', s: skill, level: after });
      this.broadcastZone(p.zone, { t: 'tl', id: p.id, tl: totalLevel(p.xp), cb: combatLevel(p.xp) });
      if (skill === 'health') this.sendStats(p);   // more Health means more max health
      if (after % 5 === 0 || after === MAX_LEVEL) {
        this.broadcast({ t: 'sys', text: `${p.name} reached ${SKILL_NAME[skill]} level ${after}!` });
      }
      if (after === MAX_LEVEL) this.game(p, `Mastery: you can now wear the title "${MASTERY_TITLES[skill]}" (pick it on the Skills tab). Your XP keeps counting: every ${MASTERY_STAR_XP.toLocaleString('en-US')} more earns a mastery star.`);
    }
    // Stage 8: mastery stars, every 50,000 XP past level 30
    const stars = masteryStars(p.xp[skill]);
    if (stars > starsBefore) {
      send(p.ws, { t: 'star', s: skill, stars });
      this.broadcast({ t: 'sys', text: `${p.name} earned mastery star ${stars} in ${SKILL_NAME[skill]}!` });
    }
  }

  startDoing(p, type, o, delay, extra = {}) {
    p.doing = { type, obj: o, next: this.tickNo + delay, ...extra };
    this.broadcastZone(p.zone, { t: 'doing', id: p.id, ...doingPub(p) });
  }

  stopDoing(p, msg) {
    if (!p.doing) return;
    const d = p.doing;
    p.doing = null;
    if (d.type === 'bind' && d.made) this.game(p, `You bind ${d.made} rune essence into ${d.made} ${lower(ITEMS[ALTARS[d.obj.type].rune].name)}s.`);   // one line for the lot
    if (msg) this.game(p, msg);
    this.broadcastZone(p.zone, { t: 'doing', id: p.id, a: null });
  }

  step(p) {
    const d = p.doing;
    if (!isNextTo(d.obj, p.x, p.y)) return this.stopDoing(p);
    if (d.type === 'thieve') {
      if (this.thieve(p, d.obj, true) === 'stop') return this.stopDoing(p);
      if (p.doing) p.doing.next = Math.max(this.tickNo + 3, p.stunUntil || 0, p.nextThieve || 0);
      return;
    }
    if (d.type === 'bind') {
      d.next = this.tickNo + 1;
      return this.bindStep(p);
    }
    if (d.type === 'chop' || d.type === 'fish' || d.type === 'mine') this.gatherStep(p);
    else if (d.type === 'cook') this.cookStep(p);
    else if (d.type === 'smelt' || d.type === 'make') this.makeStep(p);
    else if (d.type === 'pyre') this.pyreStep(p);
    if (p.doing) {
      const t = p.doing.type;
      p.doing.next = this.tickNo - this.haste(p)
        + (t === 'cook' ? COOK_TICKS : t === 'make' || t === 'smelt' ? MAKE_TICKS : t === 'pyre' ? PYRE_TICKS : ROLL_TICKS);
    }
  }

  // ---------- pyre offering and blessings ----------
  // The player's blessing if it is still burning, else null (and they're told it has faded).
  blessing(p) {
    const b = p.bless;
    if (!b) return null;
    if (b.until > Date.now()) return b;
    p.bless = null; p.dirty = true;
    this.game(p, `The warmth of ${GODS[b.god].name} fades. Feed the pyres in the Emberwall to win it back.`);
    send(p.ws, { t: 'bless', bless: null });
    return null;
  }
  // Vell's swiftness: sometimes an action comes one tick sooner.
  haste(p) {
    const b = this.blessing(p);
    const soak = creatures.soaked(this, p) ? 2 : 0;   // a water slime soaked you
    return (b && GODS[b.god].haste && Math.random() < GODS[b.god].haste[b.tier] ? 1 : 0) - soak;
  }
  // The best log in the bag that this Pyre Offering level may burn.
  nextWood(p) {
    const lvl = this.level(p, 'pyre');
    for (const [id, w] of Object.entries(PYRE_WOOD)) if (w.level <= lvl && countItem(p.bag, id)) return id;
    return null;
  }
  startPyre(p, o) {
    if (!p.quests.pyre) return this.game(p, 'The fire crackles, tended by Pyrekeeper Odran. Speak with him before you offer anything.');
    if (!this.nextWood(p)) {
      const log = Object.entries(PYRE_WOOD).find(([id]) => countItem(p.bag, id));
      return this.game(p, log ? `You need Pyre Offering level ${log[1].level} to offer ${lower(ITEMS[log[0]].name)}.` : 'You have no logs to offer. Chop some first.');
    }
    this.game(p, `You kneel at the ${o.name} and begin to feed it logs.`);
    this.startDoing(p, 'pyre', o, PYRE_TICKS);
  }
  pyreStep(p) {
    const d = p.doing, god = d.obj.type, G = GODS[god];
    const id = this.nextWood(p);
    if (!id) return this.stopDoing(p, 'You have no more logs to offer.');
    const w = PYRE_WOOD[id];
    removeItem(p.bag, id, 1);
    p.dirty = true;
    this.sendBag(p);
    const now = Date.now(), cap = now + BLESS_MAX * 1000;
    const b = this.blessing(p);
    if (b && b.god === god) {
      b.until = Math.min(cap, b.until + w.secs * 1000);
      if (w.tier > b.tier) { b.tier = w.tier; this.game(p, `The ${WOOD_TIER[w.tier]} wood blazes up. ${G.name}'s favour grows stronger.`); }
    } else {
      if (b) this.game(p, `${GODS[b.god].name}'s favour gives way to ${G.name}'s.`);
      else this.game(p, `${G.name} smiles on you: you are blessed with ${G.gift}.`);
      p.bless = { god, tier: w.tier, until: now + w.secs * 1000 };
    }
    send(p.ws, { t: 'bless', bless: p.bless });
    this.giveXp(p, 'pyre', w.xp);
    const q = p.quests.pyre;
    if (q && q.stage === 1 && Object.hasOwn(QUEST_PYRE.need, id) && (q[id] || 0) < QUEST_PYRE.need[id]) {
      q[id] = (q[id] || 0) + 1;
      this.sendQuests(p);
    }
  }
  pyreDone(q) { return q && q.stage === 1 && Object.entries(QUEST_PYRE.need).every(([id, n]) => (q[id] || 0) >= n); }
  talkOdran(p, o) {
    const Q = QUEST_PYRE;
    let q = p.quests.pyre;
    if (!q) {
      q = p.quests.pyre = { stage: 1, logs: 0, oak_logs: 0 };
      p.dirty = true;
      this.sendQuests(p);
      this.game(p, `Quest started: ${Q.name}. Open the Quests tab to see your tasks.`);
      return this.say(p, o, 'These are the pyres of Aunra of the Hearth, who gives wisdom, and Vell of the Wind, who gives swiftness. Feed them logs and they will favour you. Finer wood earns a stronger blessing. Show me your devotion: offer 10 plain logs and 5 oak logs.');
    }
    if (q.stage === 2) return this.say(p, o, 'The gods remember you. Aunra for wisdom, Vell for swiftness: pine burns brightest of all.');
    if (!this.pyreDone(q)) {
      const left = Object.entries(Q.need).filter(([id, n]) => (q[id] || 0) < n).map(([id, n]) => `${n - (q[id] || 0)} more ${lower(ITEMS[id].name)}`);
      return this.say(p, o, `Offer ${left.join(' and ')} on either pyre, then come back to me.`);
    }
    q.stage = 2;
    const got = addItem(p.bag, 'coins', Q.reward.coins);
    if (got < Q.reward.coins) p.bank.coins = (p.bank.coins || 0) + (Q.reward.coins - got);
    for (const [k, n] of Object.entries(Q.reward.xp)) this.giveXp(p, k, n);
    const b = this.blessing(p), now = Date.now();
    if (b) { b.until = Math.min(now + BLESS_MAX * 1000, b.until + Q.reward.blessSecs * 1000); b.tier = Math.max(b.tier, 2); }
    else p.bless = { god: 'aunra', tier: 2, until: now + Q.reward.blessSecs * 1000 };
    send(p.ws, { t: 'bless', bless: p.bless });
    p.dirty = true;
    this.sendBag(p);
    this.sendQuests(p);
    this.broadcast({ t: 'sys', text: `${p.name} completed the quest ${Q.name}!` });
    this.say(p, o, `The gods have noticed you. Take ${Q.reward.coins} coins, and carry their warmth with you a while longer. Come back whenever their favour fades.`);
  }

  // ---------- quest: Steady Aim ----------
  talkFletcher(p, o) {
    const Q = QUEST_FLETCH;
    let q = p.quests.fletch;
    if (!q) {
      if (p.bag.filter((s) => !s).length < 2 && !countItem(p.bag, 'copper_arrows')) {
        return this.say(p, o, 'Fancy learning the bow? Make two spaces in your bag first.');
      }
      addItem(p.bag, 'oak_shortbow', 1);
      addItem(p.bag, 'copper_arrows', 40);
      q = p.quests.fletch = { stage: 1, kills: 0 };
      p.dirty = true;
      this.sendBag(p);
      this.sendQuests(p);
      this.game(p, `Quest started: ${Q.name}. Open the Quests tab to see your tasks.`);
      return this.say(p, o, 'A good hunter is never seen until the arrow lands. Take this shortbow and 40 arrows. Wear the bow, then bring down 3 wild boars south of the road with arrows, and bring me 2 boar hides.');
    }
    if (q.stage === 2) return this.openShop(p, { ...o, type: 'fletch' });
    const lack = Object.entries(Q.need).filter(([id, n]) => countItem(p.bag, id) < n);
    if (q.kills < Q.kills || lack.length) {
      const left = [];
      if (q.kills < Q.kills) left.push(`bring down ${Q.kills - q.kills} more boar${Q.kills - q.kills > 1 ? 's' : ''} with arrows`);
      for (const [id, n] of lack) left.push(`bring ${n - countItem(p.bag, id)} more ${lower(ITEMS[id].name)}`);
      const out = !countItem(p.bag, 'copper_arrows') && !countItem(p.bag, 'frost_arrows') && addItem(p.bag, 'copper_arrows', 20);
      if (out) { p.dirty = true; this.sendBag(p); }
      return this.say(p, o, `You still need to ${left.join(' and ')}.${out ? ' Out of arrows? Here, take 20 more.' : ''}`);
    }
    for (const [id, n] of Object.entries(Q.need)) removeItem(p.bag, id, n);
    q.stage = 2;
    const got = addItem(p.bag, 'coins', Q.reward.coins);
    if (got < Q.reward.coins) p.bank.coins = (p.bank.coins || 0) + (Q.reward.coins - got);
    for (const [k, n] of Object.entries(Q.reward.xp)) this.giveXp(p, k, n);
    p.dirty = true;
    this.sendBag(p);
    this.sendQuests(p);
    this.broadcast({ t: 'sys', text: `${p.name} completed the quest ${Q.name}!` });
    this.say(p, o, `Clean shots! Keep the bow, and take ${Q.reward.coins} coins. Those hides make a fine hunter's leathers at a crafting bench. Come back any time to buy strings and arrows.`);
  }

  // Chopping, fishing and mining share one loop; this says what differs.
  gatherInfo(p, o, type) {
    if (type === 'chop') {
      const t = TREES[o.type];
      return { skill: 'woodcutting', tool: 'axe', toolName: 'an axe', level: t.level, items: [{ item: t.item, level: t.level, xp: t.xp }], node: t, what: lower(t.name) };
    }
    if (type === 'mine') {
      const r = ROCKS[o.type];
      return { skill: 'mining', tool: 'pick', toolName: 'a pickaxe', level: r.level, items: [{ item: r.item, level: r.level, xp: r.xp }], node: r, what: lower(r.name) };
    }
    return { skill: 'fishing', tool: 'rod', toolName: 'a fishing rod', level: 1, items: FISH, node: FISH_SPOT, what: 'water' };
  }

  startGather(p, o, type) {
    const g = this.gatherInfo(p, o, type);
    if (g.node && this.down.has(nodeKey(p.zone, o))) {
      return this.game(p, type === 'chop' ? 'That tree has been cut down. It will grow back soon.' : type === 'fish' ? 'The fish have moved off. They will be back soon.' : 'That rock is empty. More ore will show soon.');
    }
    const lvl = this.level(p, g.skill);
    const tool = bestTool(toolsOf(p), g.tool, lvl);
    if (!tool) return this.game(p, `You need ${g.toolName}, in your bag or worn.`);
    if (!tool.id) return this.game(p, `You need ${SKILL_NAME[g.skill]} level ${ITEMS[tool.tooLow].use} to use the ${lower(ITEMS[tool.tooLow].name)}.`);
    if (lvl < g.level) return this.game(p, `You need ${SKILL_NAME[g.skill]} level ${g.level} for that.`);
    if (!g.items.some((f) => roomFor(p.bag, f.item))) return this.game(p, 'Your bag is full.');
    this.game(p, type === 'chop' ? `You swing your axe at the ${g.what}.` : type === 'mine' ? `You swing your pickaxe at the ${g.what}.` : 'You cast your line into the water.');
    this.startDoing(p, type, o, ROLL_TICKS, { tier: tool.tier });
  }

  gatherStep(p) {
    const d = p.doing, o = d.obj;
    const g = this.gatherInfo(p, o, d.type);
    if (g.node && this.down.has(nodeKey(p.zone, o))) return this.stopDoing(p);
    const lvl = this.level(p, g.skill);
    const tool = bestTool(toolsOf(p), g.tool, lvl);
    if (!tool || !tool.id) return this.stopDoing(p, `You need ${g.toolName} to keep going.`);
    const can = g.items.filter((f) => f.level <= lvl && roomFor(p.bag, f.item));
    if (!can.length) return this.stopDoing(p, 'Your bag is full.');
    const f = can[Math.floor(Math.random() * can.length)];
    if (!FAST && Math.random() >= gatherChance(lvl, f.level) + tool.tier * TIER_BONUS + gearStats(p.gear).gather) return;
    addItem(p.bag, f.item, 1);
    board.jobGet(this, p, f.item);
    const nm = lower(ITEMS[f.item].name);
    this.game(p, d.type === 'chop' ? `You get some ${nm}.` : d.type === 'mine' ? `You mine some ${nm}.` : `You catch a ${nm.replace('raw ', '')}.`);
    this.sendBag(p);
    this.giveXp(p, g.skill, f.xp);
    if (d.type === 'chop') this.questCount(p, 'logs');
    if (d.type === 'fish') this.questCount(p, 'fish');
    // A tree or rock always gives its first "min" items; after that each one may be the last.
    const k = g.node && nodeKey(p.zone, o);
    const taken = k ? (this.taken.get(k) || 0) + 1 : 0;
    if (k) this.taken.set(k, taken);
    if (!FAST && k && taken >= g.node.min && Math.random() < g.node.fall) {
      this.taken.delete(k);
      this.down.set(k, this.tickNo + Math.round((g.node.regrow * 1000) / TICK_MS));
      this.broadcastZone(p.zone, { t: 'node', k: deeps.pubKey(k), down: true });
      for (const q of this.inZone(p.zone)) {
        if (q.doing && q.doing.obj === o) {
          this.stopDoing(q, q !== p ? 'Someone else got there first.' : d.type === 'chop' ? 'The tree falls. It will grow back soon.' : d.type === 'fish' ? 'The fish have moved off for now.' : 'The rock is empty for now.');
        }
      }
    } else if (!g.items.some((it) => roomFor(p.bag, it.item))) this.stopDoing(p, 'Your bag is full.');
  }

  // The first raw fish in the bag this player is skilled enough to cook.
  nextToCook(p) {
    const lvl = this.level(p, 'cooking');
    for (const s of p.bag) if (s && COOKING[s.id] && COOKING[s.id].level <= lvl) return s.id;
    return null;
  }

  startCook(p, o) {
    if (!this.nextToCook(p)) {
      const raw = p.bag.find((s) => s && COOKING[s.id]);
      return this.game(p, raw
        ? `You need Cooking level ${COOKING[raw.id].level} to cook ${lower(ITEMS[raw.id].name.replace('Raw ', ''))}.`
        : 'You have nothing to cook. Catch some fish first.');
    }
    this.game(p, 'You start cooking at the range.');
    this.startDoing(p, 'cook', o, COOK_TICKS);
  }

  cookStep(p) {
    const id = this.nextToCook(p);
    if (!id) return this.stopDoing(p, 'You have finished cooking.');
    const c = COOKING[id];
    // Taking the raw fish out may not free a slot, so check there is room for either result.
    removeItem(p.bag, id, 1);
    if (!roomFor(p.bag, c.out) || !roomFor(p.bag, 'burnt_fish')) {
      addItem(p.bag, id, 1);
      return this.stopDoing(p, 'Your bag is too full to cook. Make some space.');
    }
    if (!FAST && Math.random() < burnChance(this.level(p, 'cooking'), c)) {
      addItem(p.bag, 'burnt_fish', 1);
      this.game(p, 'Oops, you burn it.');
      this.sendBag(p);
      return;
    }
    addItem(p.bag, c.out, 1);
    board.jobGet(this, p, c.out);
    this.game(p, `You cook a ${lower(ITEMS[c.out].name)}.`);
    this.sendBag(p);
    this.giveXp(p, 'cooking', c.xp);
    this.questCount(p, 'cooked');
  }

  // ---------- smelting and making ----------
  // The furnace smelts every kind of ore in the bag that your Smithing level allows, one bar a second.
  nextSmelt(p) {
    const lvl = this.level(p, 'smithing');
    for (const [id, r] of Object.entries(RECIPES)) {
      if (r.station === 'furnace' && r.level <= lvl && !this.cantMake(p, r, id)) return id;
    }
    return null;
  }

  startSmelt(p, o) {
    const id = this.nextSmelt(p);
    if (!id) {
      const ore = Object.entries(RECIPES).find(([, r]) => r.station === 'furnace' && Object.keys(r.in).some((k) => countItem(p.bag, k)));
      return this.game(p, ore ? this.cantMake(p, ore[1], ore[0]) : 'You have no ore to smelt. Mine some in Copperdeep, southwest of town.');
    }
    this.game(p, 'You feed ore into the furnace.');
    this.startDoing(p, 'smelt', o, MAKE_TICKS, { id, left: 999 });
  }

  openMake(p, o) {
    p.station = o;
    send(p.ws, { t: 'makeOpen', station: o.act, name: o.name });
  }

  closeWindows(p) {
    this.market.close(p);
    this.closeBank(p);
    this.closeShop(p);
    if (p.station) { p.station = null; send(p.ws, { t: 'makeClose' }); }
    if (p.atBoard) { p.atBoard = null; send(p.ws, { t: 'boardClose' }); }
  }

  // Why a recipe can't be made right now, or null if it can.
  cantMake(p, r, id) {
    if (this.level(p, r.skill) < r.level) return `You need ${SKILL_NAME[r.skill]} level ${r.level} to make that.`;
    if (r.need && this.level(p, r.need[0]) < r.need[1]) return `You need ${SKILL_NAME[r.need[0]]} level ${r.need[1]} to make that.`;
    for (const [k, n] of Object.entries(r.in)) {
      if (countItem(p.bag, k) < n) return `You need ${n > 1 ? n + ' ' : 'a '}${lower(ITEMS[k].name)} for that.`;
    }
    // Room check: take the inputs out of a copy of the bag and see if the result fits.
    const test = p.bag.map((s) => s && { ...s });
    for (const [k, n] of Object.entries(r.in)) removeItem(test, k, n);
    if (roomFor(test, id) < r.out) return 'Your bag is full.';
    return null;
  }

  startMake(p, id, n) {
    const r = RECIPES[id];
    if (r.station === 'furnace' || !p.station || p.station.act !== r.station || !isNextTo(p.station, p.x, p.y)) return;
    const why = this.cantMake(p, r, id);
    if (why) return this.game(p, why);
    this.startDoing(p, 'make', p.station, 1, { id, left: n });
  }

  makeStep(p) {
    const d = p.doing;
    if (d.type === 'smelt') {
      const next = this.nextSmelt(p);
      if (!next) return this.stopDoing(p, d.made ? 'You have smelted all your ore.' : 'You have no ore you can smelt.');
      d.id = next;
    }
    const r = RECIPES[d.id];
    const why = this.cantMake(p, r, d.id);
    if (why) {
      // After making some, running out is the normal way to finish; a full bag or a level gap is said as is.
      const ranOut = d.made && /for that\.$/.test(why);   // missing materials
      return this.stopDoing(p, ranOut ? (d.type === 'smelt' ? 'You have smelted all your ore.' : 'You have run out of materials.') : why);
    }
    for (const [k, n] of Object.entries(r.in)) removeItem(p.bag, k, n);
    addItem(p.bag, d.id, r.out);
    wyrm.afterMake(this, p, d.id);
    board.jobGet(this, p, d.id, r.out);
    d.made = (d.made || 0) + 1;
    this.game(p, d.type === 'smelt' ? `You smelt a ${lower(ITEMS[d.id].name)}.`
      : ITEMS[d.id].summon ? `Lightning leaps across the slab, and a ${lower(SUMMONS[ITEMS[d.id].summon].name)} stirs. You coax it into a pouch.` : `You make ${r.out > 1 ? r.out + ' ' + lower(ITEMS[d.id].name) : 'a ' + lower(ITEMS[d.id].name)}.`);
    this.sendBag(p);
    this.giveXp(p, r.skill, r.xp);
    if (--d.left <= 0) this.stopDoing(p);
  }

  // ---------- gear ----------
  wear(p, slot) {
    const it = p.bag[slot];
    const s = it && ITEMS[it.id]?.slot;
    if (!s) return;
    const need = ITEMS[it.id].need;
    if (need && this.level(p, need[0]) < need[1]) return this.game(p, `You need ${SKILL_NAME[need[0]]} level ${need[1]} to wear the ${lower(ITEMS[it.id].name)}.`);
    const old = p.gear[s];
    p.bag[slot] = old ? { id: old, n: 1 } : null;
    p.gear[s] = it.id;
    p.dirty = true;
    this.sendBag(p);
    this.sendGear(p);
  }

  unwear(p, s) {
    const id = p.gear[s];
    if (!id) return;
    if (!addItem(p.bag, id, 1)) return this.game(p, 'Your bag is full.');
    delete p.gear[s];
    p.dirty = true;
    this.sendBag(p);
    this.sendGear(p);
  }

  sendGear(p) { this.broadcastZone(p.zone, { t: 'gear', id: p.id, gear: p.gear }); }

  // ---------- combat ----------
  maxHp(p) { return maxHpFor(this.level(p, 'defense'), this.level(p, 'health')); }
  // Health XP for a hit you landed or took (scale: PvP gives less)
  healthXp(p, dmg, scale = 1) {
    const n = Math.round(dmg * HEALTH_XP_PER_DAMAGE * scale);
    if (n > 0) this.giveXp(p, 'health', n);
  }
  sendStats(p) { send(p.ws, { t: 'stats', hp: p.hp, maxHp: this.maxHp(p), spec: p.spec }); }

  // Walk up to the monster you're fighting, then swing once a second.
  fightTick(p) {
    const mob = p.fight;
    if (mob.dead || mob.zone !== p.zone) { p.fight = null; return; }
    const d = cheb(p, mob);
    const sp = p.spell && SPELLS[p.spell];
    if (sp && !hasRunes(p.bag, sp)) {
      p.spell = null; p.dirty = true;
      send(p.ws, { t: 'spell', spell: null });
      this.game(p, `You have run out of runes for ${sp.name}, so you fight with your weapon.`);
      return;
    }
    if (sp && d <= SPELL_RANGE) {
      p.path = null;
      if (this.tickNo >= p.nextSwing) this.castAt(p, mob, sp);
      return;
    }
    const bow = !sp && BOWS[p.gear.weapon];
    if (bow) {
      const arrow = this.bestArrow(p);
      if (!arrow) {
        p.fight = null;
        return this.game(p, Object.keys(ARROWS).some((id) => countItem(p.bag, id))
          ? `You need Ranged level ${ARROWS.frost_arrows.level} for those arrows.` : 'You have no arrows. Make some at a crafting bench, or buy them from Fletcher Rowan.');
      }
      if (d <= bow.range) {
        p.path = null;
        if (this.tickNo >= p.nextSwing) this.shoot(p, mob, bow, arrow);
        return;
      }
    }
    const M = MONSTERS[mob.type];
    if (d !== 1) {
      const at = `${mob.x},${mob.y}`;
      if (!p.path || p.chaseAt !== at) {
        const path = M.perch ? [] : pathBeside(this.mapOf(p), p.x, p.y, mob.x, mob.y);
        p.chaseAt = at;
        p.path = path.length ? path : null;
        if (!path.length) {
          p.fight = null;
          this.game(p, !M.perch ? "You can't reach that."
            : bow || sp ? `The ${lower(M.name)} is too far away. Get within ${bow ? bow.range : SPELL_RANGE} tiles.`
            : `The ${lower(M.name)} is out of reach of your blade. Try a bow or a spell.`);
        }
      }
      return;
    }
    p.path = null;
    if (this.tickNo < p.nextSwing) return;
    p.nextSwing = this.tickNo + ATTACK_TICKS - this.haste(p);
    const st = gearStats(p.gear);
    const off = this.level(p, 'offense');
    const maxHit = maxHitFor(off, st.str);
    const spec = p.spec >= 100;
    let dmg = 0;
    if (spec) { dmg = Math.ceil(maxHit * 1.5); p.spec = 0; }
    else if (FAST || Math.random() < hitChance(off + st.acc, M.def) + st.accPct) dmg = 1 + Math.floor(Math.random() * maxHit);
    if (!spec) dmg = creatures.dmgIn(this, mob, p, dmg, 'offense');
    dmg = Math.min(dmg, mob.hp);
    if (dmg && !spec) p.spec = Math.min(100, p.spec + SPEC_PER_HIT);
    mob.hp -= dmg;
    party.noteDmg(mob, p, dmg); p.lastStyle = 'offense';
    this.broadcastZone(p.zone, { t: 'hit', who: 'm', id: mob.id, by: p.id, dmg, hp: mob.hp, max: M.hp, spec });
    if (spec) this.game(p, 'Your special attack strikes!');
    if (dmg) {
      this.giveXp(p, 'offense', dmg * XP_PER_DAMAGE.offense);
      this.giveXp(p, 'defense', dmg * XP_PER_DAMAGE.defense);
      this.healthXp(p, dmg);
    }
    this.sendStats(p);
    if (!mob.target) { mob.target = p; mob.next = Math.max(mob.next, this.tickNo + 2); }
    if (mob.hp <= 0) this.killMob(mob, p);
  }

  // One cast: uses the runes, rolls Magic against the monster's defence, never fires the special orb.
  // The best arrows in the bag that this Ranged level can shoot, or null.
  bestArrow(p) {
    const lvl = this.level(p, 'ranged');
    for (const [id, a] of Object.entries(ARROWS)) if (a.level <= lvl && countItem(p.bag, id)) return id;
    return null;
  }

  // One arrow: rolls Ranged against the monster's defence. From the shadows (any sneak gear, and the
  // monster hasn't noticed you yet) the first arrow is a sure, heavy hit. The special orb works too.
  shoot(p, mob, bow, arrow) {
    p.nextSwing = this.tickNo + ATTACK_TICKS - this.haste(p);
    removeItem(p.bag, arrow, 1);
    p.dirty = true;
    this.sendBag(p);
    const M = MONSTERS[mob.type];
    const st = gearStats(p.gear);
    const rng = this.level(p, 'ranged');
    const maxHit = rangedMaxHit(rng, bow.str + ARROWS[arrow].str + st.rstr);
    const def = M.weak === 'ranged' ? Math.round(M.def * WEAK_DEF) : M.def;
    const ambush = st.sneak > 0 && !mob.target;
    const spec = !ambush && p.spec >= 100;
    let dmg = 0;
    if (ambush || spec) dmg = Math.ceil(maxHit * 1.5);
    else if (FAST || Math.random() < hitChance(rng + bow.acc + st.racc, def) + st.accPct) dmg = 1 + Math.floor(Math.random() * maxHit);
    if (spec) p.spec = 0;
    dmg = creatures.dmgIn(this, mob, p, dmg, 'ranged');
    dmg = Math.min(dmg, mob.hp);
    if (dmg && !spec && !ambush) p.spec = Math.min(100, p.spec + SPEC_PER_HIT);
    mob.hp -= dmg;
    party.noteDmg(mob, p, dmg); p.lastStyle = 'ranged';
    const shot = (mob.arrows ||= new Map());
    const mine = shot.get(p.acct) || {};
    mine[arrow] = (mine[arrow] || 0) + 1;
    shot.set(p.acct, mine);
    this.broadcastZone(p.zone, { t: 'hit', who: 'm', id: mob.id, by: p.id, dmg, hp: mob.hp, max: M.hp, spec: spec || ambush, arrow });
    if (ambush) this.game(p, 'You loose an arrow from the shadows!');
    else if (spec) this.game(p, 'Your special attack strikes!');
    if (dmg) {
      this.giveXp(p, 'ranged', dmg * RANGED_XP_PER_DAMAGE);
      this.giveXp(p, 'defense', dmg * XP_PER_DAMAGE.defense);
      this.healthXp(p, dmg);
    }
    this.sendStats(p);
    if (!mob.target) { mob.target = p; mob.next = Math.max(mob.next, this.tickNo + 2); }
    if (mob.hp <= 0) this.killMob(mob, p);
  }

  castAt(p, mob, sp) {
    p.nextSwing = this.tickNo + ATTACK_TICKS - this.haste(p) - creatures.staffSpeed(p);
    for (const [id, n] of Object.entries(sp.runes)) removeItem(p.bag, id, n);
    p.dirty = true;
    this.sendBag(p);
    // The prismatic slime staff: the same spell also strikes a few monsters round the target
    const more = creatures.splashTargets(this, p, mob);
    this.spellHit(p, mob, sp, 1);
    for (const o of more) if (!o.dead && this.mobs.has(o.id)) this.spellHit(p, o, sp, STAFF.splash);
  }

  // One spell landing (or missing) on one monster. scale: a staff's splash hits for less.
  spellHit(p, mob, sp, scale) {
    const M = MONSTERS[mob.type];
    const mag = this.level(p, 'magic');
    const mst = gearStats(p.gear);   // embercloth robes: steadier aim and harder spells
    let dmg = 0;
    const top = Math.max(1, Math.round((sp.max + mst.mdmg) * scale));
    if (FAST || Math.random() < hitChance(mag + 4 + mst.macc, M.def) + mst.accPct) dmg = 1 + Math.floor(Math.random() * top);
    dmg = wyrm.spellBonus(M, p.spell, dmg);   // the Cinder Wyrm: frost burns it, fire barely does
    dmg = creatures.dmgIn(this, mob, p, dmg, 'magic', p.spell);   // slime weaknesses, the staff's bonus
    dmg = Math.min(dmg, mob.hp);
    mob.hp -= dmg;
    party.noteDmg(mob, p, dmg); p.lastStyle = 'magic';
    this.broadcastZone(p.zone, { t: 'hit', who: 'm', id: mob.id, by: p.id, dmg, hp: mob.hp, max: M.hp, spell: p.spell });
    if (dmg) {
      this.giveXp(p, 'magic', dmg * MAGIC_XP_PER_DAMAGE);
      this.giveXp(p, 'defense', dmg * XP_PER_DAMAGE.defense);
      this.healthXp(p, dmg);
    }
    if (!mob.target) { mob.target = p; mob.next = Math.max(mob.next, this.tickNo + 2); }
    if (mob.hp <= 0) this.killMob(mob, p);
  }

  killMob(mob, killer) {
    const M = MONSTERS[mob.type];
    mob.dead = true;
    mob.target = null;
    mob.respawnAt = this.tickNo + SECS(MONSTERS[mob.spawnType || mob.type].respawn);   // a golden or elite slime comes back as its own kind
    this.broadcastZone(mob.zone, { t: 'mobDie', id: mob.id });
    for (const q of this.inZone(mob.zone)) if (q.fight === mob) q.fight = null;
    // Drops go straight into the bag of whoever did the most damage (stage 8: parties).
    const owner = party.lootOwner(this, mob, killer);
    party.shareKill(this, mob, killer, M.hp);
    // Hearth Board kill jobs count for everyone who hurt it (and the killer)
    const hurtBy = new Set([killer, ...[...(mob.dmgBy || new Map()).keys()].map((a) => this.byAccount.get(a)?.player).filter((q) => q && q.zone === mob.zone)]);
    for (const q of hurtBy) board.jobKill(this, q, M.base || mob.type);
    creatures.onKill(this, mob, killer, hurtBy);   // the bestiary, split and erupt, boss loot
    mob.dmgBy = null;
    const got = [];
    for (const dr of M.drops) {
      if (!FAST && Math.random() >= dr.chance) continue;
      const n = Array.isArray(dr.n) ? dr.n[0] + Math.floor(Math.random() * (dr.n[1] - dr.n[0] + 1)) : dr.n;
      const added = addItem(owner.bag, dr.id, n);
      if (added) got.push(`${dr.id === 'coins' ? added + ' coins' : lower(ITEMS[dr.id].name)}`);
      if (added < n) this.game(owner, `Your bag is full, so you leave some ${lower(ITEMS[dr.id].name)} behind.`);
    }
    owner.dirty = true;
    if (owner === killer) this.game(killer, `You defeat the ${lower(M.name)}${got.length ? ' and get ' + got.join(' and ') : ''}.`);
    else {
      this.game(killer, `You defeat the ${lower(M.name)}. ${owner.name} did the most damage and takes the loot.`);
      this.game(owner, `${killer.name} finishes off the ${lower(M.name)}${got.length ? '. You did the most damage and get ' + got.join(' and ') : ''}.`);
      this.sendBag(owner);
    }
    // Steady Aim counts boars brought down with arrows
    const q = killer.quests.fletch;
    if (q && q.stage === 1 && mob.type === 'boar' && mob.arrows?.has(killer.acct) && q.kills < QUEST_FLETCH.kills) {
      q.kills++;
      this.sendQuests(killer);
    }
    // Everyone who shot it gathers back about half their arrows
    for (const [acct, shot] of mob.arrows || []) {
      const q2 = this.inZone(mob.zone).find((x) => x.acct === acct);
      if (!q2) continue;
      let back = 0;
      for (const [id, n] of Object.entries(shot)) {
        let k = 0;
        if (FAST) k = Math.round(n * ARROW_RECOVER);
        else for (let i = 0; i < n; i++) if (Math.random() < ARROW_RECOVER) k++;
        back += addItem(q2.bag, id, k);
      }
      if (back) { q2.dirty = true; this.game(q2, `You gather up ${back} arrow${back > 1 ? 's' : ''}.`); }
      if (q2 !== killer) this.sendBag(q2);
    }
    mob.arrows = null;
    this.sendBag(killer);
    wyrm.onKill(this, mob, killer);   // stage 7: quest seals, the wyrm's loot and whelps
    deeps.onKill(this, mob, killer);  // stage 8: the Gloam Warden's charms
  }

  // A monster: wander near home, notice players (if it's the aggressive kind), chase and attack.
  // It gives up and heals if you lead it more than 10 tiles from home.
  mobTick(mob, mm) {
    const M = MONSTERS[mob.type];
    if (mob.dead) {
      if (this.tickNo < mob.respawnAt) return;
      creatures.respawned(this, mob);   // slimes: maybe an elite, maybe a golden one
      Object.assign(mob, { dead: false, hp: MONSTERS[mob.type].hp, x: mob.hx, y: mob.hy, target: null, arrows: null, dmgBy: null, homing: false });
      this.broadcastZone(mob.zone, { t: 'mobSpawn', m: mobPub(mob) });
      return;
    }
    if (M.boss && !creatures.bossTick(this, mob)) {
      if (mob.type === 'gloam_warden') deeps.bossTick(this, mob);   // dark pulses, falling shards
      else wyrm.bossTick(this, mob);   // phases, fire breath, whelps
    }
    if (mob.dead) return;
    const map = this.maps[mob.zone];
    const moveEvery = M.family === 'slime' && !M.fast && !M.boss ? 2 : 1;   // slimes hop slowly, air slimes dart
    const move = (x, y) => { mob.x = x; mob.y = y; mob.moveAt = this.tickNo + moveEvery; (mm[mob.zone] ||= []).push([mob.id, x, y]); };
    if (creatures.tick(this, mob, move) || mob.dead || !this.mobs.has(mob.id)) return;
    let t = mob.target;
    if (t) {
      // A monster gives up when its target is gone, or when it is led too far from home.
      // While the target is still hitting it, only being dragged far away makes it give up.
      const fighting = t.fight === mob;
      const far = fighting ? Math.max(Math.abs(mob.x - mob.hx), Math.abs(mob.y - mob.hy)) > 12
        : Math.max(Math.abs(t.x - mob.hx), Math.abs(t.y - mob.hy)) > 10;
      if (t.gone || t.zone !== mob.zone || t.hp <= 0 || far) {
        if (fighting && !t.gone && t.zone === mob.zone && t.hp > 0) {
          t.fight = null;
          this.game(t, `The ${M.name.toLowerCase()} loses interest and heads home.`);
        }
        t = mob.target = null;
        if (far) mob.homing = true;   // walk all the way home before noticing anyone again
        this.healMob(mob);
      }
    }
    if (!t && M.aggro && !mob.homing && !calmIn(mob.type, mob.zone) && !(mob.calmUntil > this.tickNo)) {
      let best = null;
      for (const q of this.inZone(mob.zone)) {
        // Sneaky gear lets you get closer before it notices you
        // and it leaves you alone once your combat level is well above its own
        const sees = Math.max(1, M.aggro - gearStats(q.gear).sneak);
        if (ignoresYou(M, combatLevel(q.xp))) continue;
        if (q.hp > 0 && cheb(q, mob) <= sees && (!best || cheb(q, mob) < cheb(best, mob))) best = q;
      }
      if (best) { t = mob.target = best; mob.next = Math.max(mob.next, this.tickNo + 3); }
    }
    if (t) {
      const d = cheb(t, mob);
      if (d === 1 || (M.reach && d <= M.reach)) {
        if (this.tickNo >= mob.next) { mob.next = this.tickNo + creatures.speedOf(mob); this.mobAttack(mob, t, d > 1); }
      } else if (!M.perch && this.tickNo >= mob.moveAt) {
        const step = pathBeside(map, mob.x, mob.y, t.x, t.y)[0];
        if (step) move(step[0], step[1]);
      }
      return;
    }
    if (M.perch || this.tickNo < mob.moveAt) return;
    // Out past its range (or heading home after giving up a chase): walk back.
    // A monster that gave up goes right back to its home spot before it notices anyone again.
    const away = Math.max(Math.abs(mob.x - mob.hx), Math.abs(mob.y - mob.hy));
    if (mob.homing && away <= 1) mob.homing = false;
    if (mob.homing || away > M.roam) {
      const step = findPath(map, mob.x, mob.y, mob.hx, mob.hy)[0];
      if (step) return move(step[0], step[1]);
      mob.homing = false;   // no way back from here: wander where it is
    }
    if (Math.random() < 0.06) {
      const nx = mob.x + Math.floor(Math.random() * 3) - 1, ny = mob.y + Math.floor(Math.random() * 3) - 1;
      if ((nx !== mob.x || ny !== mob.y) && walkable(map, nx, ny) && !exitAt(map, nx, ny)
        && Math.max(Math.abs(nx - mob.hx), Math.abs(ny - mob.hy)) <= M.roam
        && walkable(map, nx, mob.y) && walkable(map, mob.x, ny)) move(nx, ny);
    }
  }

  // Back to full health, and every player nearby sees it (no silent jumps on the health bar)
  healMob(mob) {
    const max = MONSTERS[mob.type].hp;
    if (mob.hp === max || wyrm.keepsFighting(this, mob)) return;
    mob.hp = max;
    mob.dmgBy = null;
    this.broadcastZone(mob.zone, { t: 'mobHp', id: mob.id, hp: max, max });
  }

  mobAttack(mob, p, far) {
    const M = MONSTERS[mob.type];
    const def = this.level(p, 'defense') + gearStats(p.gear).def;
    let dmg = 0;
    if (FAST || Math.random() < hitChance(M.att, def)) dmg = 1 + Math.floor(Math.random() * M.max);
    if (M.fire) dmg = wyrm.fireCut(p, dmg);   // a frost-iron ward in the bag halves fire
    dmg = Math.min(dmg, p.hp);
    p.hp -= dmg;
    p.dirty = true;
    this.healthXp(p, dmg);
    this.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: mob.id, dmg, hp: p.hp, max: this.maxHp(p), spit: far || undefined });
    this.sendStats(p);
    creatures.onMobHit(this, mob, p, dmg, far);   // burn, soak, maul, the Overlord's forms
    // Fight back if you were just standing there (with a blade, only if you can reach it)
    const canReach = !M.perch || BOWS[p.gear.weapon] || p.spell;
    if (canReach && !p.fight && !p.pvp && !p.path && !p.doing && !p.pendingGrave) { p.fight = mob; p.chaseAt = null; }
    if (p.hp <= 0) this.die(p);
  }

  eat(p, slot) {
    const it = p.bag[slot];
    const heal = it && FOOD[it.id];
    if (!heal) return;
    if (p.hp >= this.maxHp(p)) return this.game(p, "You're already at full health.");
    it.n--;
    if (!it.n) p.bag[slot] = null;
    p.hp = Math.min(this.maxHp(p), p.hp + heal);
    p.nextSwing = Math.max(p.nextSwing, this.tickNo + 3);   // eating takes a moment
    p.dirty = true;
    this.game(p, `You eat the ${lower(ITEMS[it.id].name)}. It heals ${heal}.`);
    this.sendBag(p);
    this.sendStats(p);
  }

  die(p) {
    const zone = p.zone;
    const rule = DEATH[zone] || 'gentle';
    this.stopDoing(p);
    this.closeWindows(p);
    p.fight = null; p.path = null; p.pending = null; p.pendingGrave = null;
    for (const m of this.mobs.values()) if (m.target === p) { m.target = null; this.healMob(m); }
    let text = 'Oh dear, you are dead!';
    if (rule === 'harsh') text += harshDrop(this, p, zone);
    else if (rule === 'medium' && p.bag.some(Boolean)) {
      const g = { id: this.nextGrave++, zone, x: p.x, y: p.y, acct: p.acct, owner: p.name,
        items: p.bag.filter(Boolean).map((s) => ({ ...s })), until: this.tickNo + SECS(GRAVE_SECONDS) };
      this.graves.set(g.id, g);
      p.bag = emptyBag();
      this.broadcastZone(zone, { t: 'grave', g: gravePub(g) });
      text += ` Your bag lies where you fell in ${ZONES[zone]}. You have 5 minutes to get it back; your worn gear is safe.`;
    } else {
      text += ' You lost nothing.';
    }
    p.hp = this.maxHp(p);
    p.spec = 0;
    this.dismissPet(p);
    p.dirty = true;
    send(p.ws, { t: 'died', text });
    this.broadcast({ t: 'sys', text: `${p.name} was ${p.killedBy ? 'slain by ' + p.killedBy : 'defeated'} in ${ZONES[zone]}.` });
    p.killedBy = null;
    const home = this.maps.hearthvale.spawn;
    if (zone !== 'hearthvale') this.changeZone(p, { to: 'hearthvale', tx: home.x, ty: home.y }, true);
    else {
      p.x = home.x; p.y = home.y;
      this.broadcastZone(zone, { t: 'pos', m: [[p.id, p.x, p.y]], tele: true });
    }
    this.sendBag(p);
    this.sendStats(p);
  }

  takeGrave(p) {
    const g = p.pendingGrave;
    p.pendingGrave = null;
    if (!this.graves.has(g.id) || g.zone !== p.zone) return;
    if (cheb(p, g) > 1) return this.game(p, "You can't reach that from here.");
    const left = [];
    for (const it of g.items) {
      const n = addItem(p.bag, it.id, it.n);
      if (n < it.n) left.push({ id: it.id, n: it.n - n });
    }
    g.items = left;
    p.dirty = true;
    this.sendBag(p);
    if (left.length) return this.game(p, 'Your bag is full. Some of your things are still on the ground.');
    this.graves.delete(g.id);
    this.broadcastZone(g.zone, { t: 'graveGone', id: g.id });
    this.game(p, 'You pick up all your things.');
  }

  // ---------- moving by boat and door ----------
  teleport(p, x, y) {
    p.x = x; p.y = y; p.path = null; p.pending = null; p.dirty = true;
    this.broadcastZone(p.zone, { t: 'pos', m: [[p.id, x, y]], tele: true });
  }

  cinderDoor(p, o) {
    if (o.back) { this.game(p, 'You step back out through the cinder door.'); return this.teleport(p, o.outside.x, o.outside.y); }
    if (p.quests.cinder?.stage !== 2) {
      return this.game(p, 'The door is hot to the touch and will not budge. Someone in Port Saltmere might know how to open it.');
    }
    this.game(p, 'The cold lantern quiets the embers, and the door swings open.');
    this.teleport(p, o.inside.x, o.inside.y);
  }

  // ---------- summoning ----------
  summon(p, slot) {
    const it = p.bag[slot];
    const type = it && ITEMS[it.id]?.summon;
    const S = type && SUMMONS[type];
    if (!S) return;
    if (this.level(p, 'summoning') < S.level) return this.game(p, `You need Summoning level ${S.level} to call a ${lower(S.name)}.`);
    removeItem(p.bag, it.id, 1);
    p.pet = { type, until: this.tickNo + SECS(SUMMON_SECONDS), next: this.tickNo + 3 };
    p.dirty = true;
    this.sendBag(p);
    this.broadcastZone(p.zone, { t: 'pet', id: p.id, pet: type });
    this.game(p, `A ${lower(S.name)} answers your call. It will fight beside you for ${SUMMON_SECONDS / 60} minutes.`);
  }

  dismissPet(p, msg) {
    if (!p.pet) return;
    p.pet = null;
    this.broadcastZone(p.zone, { t: 'pet', id: p.id, pet: null });
    if (msg) this.game(p, msg);
  }

  // The creature attacks whatever its owner is fighting, as long as the owner is close to it.
  petTick(p) {
    const pet = p.pet, S = SUMMONS[pet.type];
    if (this.tickNo >= pet.until) return this.dismissPet(p, `Your ${lower(S.name)} fades away.`);
    const mob = p.fight;
    if (!mob || mob.dead || mob.zone !== p.zone || cheb(p, mob) > SPELL_RANGE || this.tickNo < pet.next) return;
    pet.next = this.tickNo + S.every;
    const M = MONSTERS[mob.type];
    let dmg = 0;
    if (FAST || Math.random() < hitChance(S.att, M.def)) dmg = 1 + Math.floor(Math.random() * S.max);
    if (dmg && S.vs?.[mob.type]) dmg = Math.ceil(dmg * S.vs[mob.type]);   // the ember imp burns the wyrm hard
    dmg = creatures.dmgIn(this, mob, p, dmg, 'pet');
    dmg = Math.min(dmg, mob.hp);
    mob.hp -= dmg;
    party.noteDmg(mob, p, dmg);
    this.broadcastZone(p.zone, { t: 'hit', who: 'm', id: mob.id, by: p.id, dmg, hp: mob.hp, max: M.hp, pet: pet.type });
    if (dmg) this.giveXp(p, 'summoning', dmg * SUMMON_XP_PER_DAMAGE);
    if (!mob.target) { mob.target = p; mob.next = Math.max(mob.next, this.tickNo + 2); }
    if (mob.hp <= 0) this.killMob(mob, p);
  }

  // ---------- thieving ----------
  // Returns 'go' (tried: got something or got caught), 'wait' (stunned, too soon, or a bare stall) or 'stop'.
  // auto: a repeat from the thieving loop, which waits quietly for a bare stall to restock.
  thieve(p, o, auto = false) {
    const t = THIEVE[o.type];
    if (!t) return 'stop';
    if (p.stunUntil > this.tickNo || this.tickNo < (p.nextThieve || 0)) return 'wait';
    const lvl = this.level(p, 'thieving');
    if (lvl < t.level) { this.game(p, `You need Thieving level ${t.level} to ${t.item ? 'steal from' : 'pickpocket'} the ${lower(t.name)}.`); return 'stop'; }
    const k = nodeKey(p.zone, o);
    if (t.item && this.down.has(k)) { if (!auto) this.game(p, 'The stall is bare for now. The owner will restock it soon.'); return 'wait'; }
    const loot = t.item || 'coins';
    if (!roomFor(p.bag, loot)) { this.game(p, 'Your bag is full.'); return 'stop'; }
    p.nextThieve = this.tickNo + 3;
    if (!FAST && Math.random() >= thieveChance(lvl, t.level)) {
      p.stunUntil = this.tickNo + SECS(STUN_SECONDS);
      p.path = null;
      const dmg = Math.min(1 + Math.floor(Math.random() * 2), p.hp - 1);
      if (dmg > 0) {
        p.hp -= dmg; p.dirty = true;
        this.broadcastZone(p.zone, { t: 'hit', who: 'p', id: p.id, by: 0, dmg, hp: p.hp, max: this.maxHp(p) });
        this.sendStats(p);
      }
      this.say(p, o, t.item ? 'Oi! Hands off my stall!' : 'Hey! Get your hand out of my pocket!');
      this.game(p, `You've been caught! You're stunned for ${STUN_SECONDS} seconds.`);
      return 'go';
    }
    let got;
    if (t.item) {
      addItem(p.bag, t.item, 1);
      got = lower(ITEMS[t.item].name);
      this.down.set(k, this.tickNo + SECS(t.regrow));
      this.broadcastZone(p.zone, { t: 'node', k, down: true });
    } else {
      const n = t.coins[0] + Math.floor(Math.random() * (t.coins[1] - t.coins[0] + 1));
      addItem(p.bag, 'coins', n);
      got = `${n} coins`;
    }
    p.dirty = true;
    this.sendBag(p);
    this.game(p, t.item ? `You take some ${got} from the stall.` : `You pick the ${lower(t.name)}'s pocket and find ${got}.`);
    this.giveXp(p, 'thieving', t.xp);
    wyrm.afterThieve(this, p, o);
    return 'go';
  }

  // ---------- shops ----------
  openShop(p, o) {
    const sh = SHOPS[o.type];
    if (!sh) return;
    this.closeBank(p);
    p.shop = o.type; p.shopObj = o;
    send(p.ws, { t: 'shopOpen', shop: o.type });
    this.say(p, o, sh.greet || 'Have a look! I also buy almost anything: click things in your bag to sell them.');
  }

  closeShop(p) {
    if (!p.shop) return;
    p.shop = null; p.shopObj = null;
    send(p.ws, { t: 'shopClose' });
  }

  buy(p, id, n) {
    if (!isNextTo(p.shopObj, p.x, p.y)) return this.closeShop(p);
    const price = VALUE[id];
    n = Math.min(n, roomFor(p.bag, id), Math.floor(countItem(p.bag, 'coins') / price));
    if (n <= 0) return this.game(p, countItem(p.bag, 'coins') < price ? `You need ${price} coins for that.` : 'Your bag is full.');
    removeItem(p.bag, 'coins', n * price);
    addItem(p.bag, id, n);
    p.dirty = true;
    this.sendBag(p);
    this.game(p, `You buy ${n > 1 ? n + ' ' : 'a '}${lower(ITEMS[id].name)} for ${n * price} coins.`);
  }

  sell(p, id, n) {
    if (!isNextTo(p.shopObj, p.x, p.y)) return this.closeShop(p);
    const each = sellPrice(id);
    if (id === 'coins' || !each) return this.game(p, "The shopkeeper doesn't want that.");
    n = Math.min(n, countItem(p.bag, id));
    removeItem(p.bag, id, n);
    if (addItem(p.bag, 'coins', n * each) < n * each) {   // only when coins have no slot: put it all back
      removeItem(p.bag, 'coins', countItem(p.bag, 'coins'));
      return this.game(p, 'You have no room for the coins.');
    }
    p.dirty = true;
    this.sendBag(p);
    this.game(p, `You sell ${n > 1 ? n + ' ' : 'a '}${lower(ITEMS[id].name)} for ${n * each} coins.`);
  }

  // ---------- quest: The Cinder Door ----------
  talkHask(p, o) {
    const Q = QUEST_CINDER;
    let q = p.quests.cinder;
    if (!q) {
      q = p.quests.cinder = { stage: 1 };
      p.dirty = true;
      this.sendQuests(p);
      this.game(p, `Quest started: ${Q.name}. Open the Quests tab to see your tasks.`);
      return this.say(p, o, 'There is a little door in the Emberwall, west of the great gate, that glows like a coal. I can make a lantern cold enough to quiet it. Bring me 3 frost shards from the ice spirits of Frostspire, and 3 pine logs for the frame.');
    }
    if (q.stage === 2) return this.say(p, o, 'The cinder door knows you now. Mind the heat at the Ember altar!');
    const lack = Object.entries(Q.need).filter(([id, n]) => countItem(p.bag, id) < n);
    if (lack.length) {
      return this.say(p, o, `I still need ${lack.map(([id, n]) => `${n - countItem(p.bag, id)} more ${lower(ITEMS[id].name)}`).join(' and ')}. Bring them in your bag.`);
    }
    for (const [id, n] of Object.entries(Q.need)) removeItem(p.bag, id, n);
    q.stage = 2;
    const got = addItem(p.bag, 'coins', Q.reward.coins);
    if (got < Q.reward.coins) p.bank.coins = (p.bank.coins || 0) + (Q.reward.coins - got);
    for (const [k, n] of Object.entries(Q.reward.xp)) this.giveXp(p, k, n);
    p.dirty = true;
    this.sendBag(p);
    this.sendQuests(p);
    this.broadcast({ t: 'sys', text: `${p.name} completed the quest ${Q.name}!` });
    this.say(p, o, `Here is your cold lantern, and ${Q.reward.coins} coins for your trouble. Hold it up to the cinder door in the Emberwall and it will let you through.`);
  }

  // ---------- bank ----------
  openBank(p, o) {
    this.closeShop(p);
    p.banking = true;
    this.sendBank(p);
    this.say(p, o, 'Your vault is open. Click items in your bag to store them.');
  }

  closeBank(p) {
    if (!p.banking) return;
    p.banking = false;
    send(p.ws, { t: 'bankClose' });
  }

  deposit(p, ids) {
    let moved = 0;
    for (const id of ids) {
      const n = removeItem(p.bag, id, countItem(p.bag, id));
      const key = unnote(id);   // notes go back in the vault as the real thing
      if (n) { p.bank[key] = (p.bank[key] || 0) + n; moved += n; }
    }
    if (!moved) return;
    p.dirty = true;
    const q = p.quests.fresh;
    if (q && q.stage === 1 && !q.banked) { q.banked = true; this.sendQuests(p); }
    this.sendBag(p);
    this.sendBank(p);
  }

  // ---------- quest: A Fresh Start ----------
  questCount(p, what) {
    const q = p.quests.fresh;
    if (!q || q.stage !== 1 || q[what] >= QUEST_FRESH.need[what]) return;
    q[what]++;
    p.dirty = true;
    this.sendQuests(p);
  }

  // Hands out crude tools the player has lost (not in the bag or the bank, and no better one either).
  replaceTools(p) {
    const given = [];
    for (const [id, tool] of [['crude_axe', 'axe'], ['crude_rod', 'rod'], ['crude_pickaxe', 'pick']]) {
      const owned = hasTool(toolsOf(p), tool) || Object.keys(p.bank).some((b) => ITEMS[b].tool === tool);
      if (!owned && addItem(p.bag, id, 1)) given.push(lower(ITEMS[id].name));
    }
    if (given.length) this.sendBag(p);
    return given;
  }

  talkElder(p, o) {
    let q = p.quests.fresh;
    if (!q) {
      if (p.bag.filter((s) => !s).length < 3) {
        return this.say(p, o, 'Welcome, traveller! Make three spaces in your bag and I will give you some tools.');
      }
      q = p.quests.fresh = { stage: 1, logs: 0, fish: 0, cooked: 0, banked: false };
      this.replaceTools(p);
      p.dirty = true;
      this.sendQuests(p);
      this.game(p, 'Quest started: A Fresh Start. Open the Quests tab to see your tasks.');
      return this.say(p, o, 'Welcome to Hearthvale! Take this axe, rod and pickaxe. Chop 3 logs, catch 3 fish and cook them at the range by the cook house, then store something in the bank. Come back to me when you are done.');
    }
    if (q.stage === 1 && freshDone(q)) {
      q.stage = 2;
      const r = QUEST_FRESH.reward;
      const got = addItem(p.bag, 'coins', r.coins);
      if (got < r.coins) p.bank.coins = (p.bank.coins || 0) + (r.coins - got);
      for (const [s, n] of Object.entries(r.xp)) this.giveXp(p, s, n);
      p.dirty = true;
      this.sendBag(p);
      this.sendQuests(p);
      this.broadcast({ t: 'sys', text: `${p.name} completed the quest A Fresh Start!` });
      return this.say(p, o, `Wonderful work! Take these ${r.coins} coins. Copperdeep lies southwest along the forest trail: mine copper there, smelt it at our furnace and shape it on the anvil.`);
    }
    const given = this.replaceTools(p);
    const lost = given.length ? ` Here, take a ${given.join(', ')}.` : '';
    if (q.stage === 1) {
      const left = [];
      if (q.logs < 3) left.push(`chop ${3 - q.logs} more log${3 - q.logs > 1 ? 's' : ''}`);
      if (q.fish < 3) left.push(`catch ${3 - q.fish} more fish`);
      if (q.cooked < 3) left.push(`cook ${3 - q.cooked} more fish`);
      if (!q.banked) left.push('store something in the bank');
      return this.say(p, o, `You still need to ${left.join(', ')}.${lost}`);
    }
    this.say(p, o, given.length
      ? `Good to see you, ${p.name}.${lost} Copperdeep is southwest along the forest trail.`
      : `Good to see you again, ${p.name}. Copper tools need oak handles: oaks grow thick in the west woods.`);
  }

  // ---------- leaderboard ----------
  // Every account's XP, from the saves, with online players' live XP on top.
  ranks() {
    const byName = new Map();
    for (const row of this.db.allData()) {
      let d = {};
      try { d = row.data ? JSON.parse(row.data) : {}; } catch { d = {}; }
      const xp = {};
      for (const [k] of Object.entries(SKILL_NAME)) if (okInt(d.xp?.[k], 1, 1e9)) xp[k] = d.xp[k];
      byName.set(row.name, xp);
    }
    for (const p of this.online()) byName.set(p.name, { ...p.xp });
    return [...byName].map(([name, xp]) => ({ name, xp }));
  }

  // ---------- messages ----------
  say(p, o, text) { send(p.ws, { t: 'say', name: o.name, text, x: o.x, y: o.y }); }
  game(p, text) { send(p.ws, { t: 'game', text }); }
  sendBag(p) { send(p.ws, { t: 'bag', bag: p.bag }); }
  sendBank(p) { if (p.banking) send(p.ws, { t: 'bank', bank: p.bank, order: p.bankOrder }); }
  sendQuests(p) { send(p.ws, { t: 'quests', quests: p.quests }); }

  broadcast(msg, except) {
    const data = JSON.stringify(msg);
    for (const s of this.sessions) {
      if (s !== except && s.player && s.ws.readyState === 1) s.ws.send(data);
    }
  }

  broadcastZone(zone, msg, except) {
    const data = JSON.stringify(msg);
    for (const s of this.sessions) {
      if (s !== except && s.player && s.player.zone === zone && s.ws.readyState === 1) s.ws.send(data);
    }
  }

  save(p) {
    if (this.closed) return;   // already saved everyone on shutdown, and the database is closed
    try {
      this.db.save(p.acct, p.x, p.y, { bag: p.bag, bank: p.bank, bankOrder: p.bankOrder, xp: p.xp, gear: p.gear, quests: p.quests, zone: deeps.baseZone(p.zone), hp: p.hp, spell: p.spell || null, bless: p.bless || null, hearth: p.hearth, beasts: p.beasts, staff: p.staff });
      p.dirty = false;
    } catch (e) {
      console.error('save failed:', e);
    }
  }

  saveAll() {
    for (const p of this.online()) if (p.dirty) this.save(p);
  }

  shutdown() {
    for (const t of this.timers) clearInterval(t);
    for (const p of this.online()) this.save(p);
    this.closed = true;
  }
}
