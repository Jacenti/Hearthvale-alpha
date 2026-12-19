// Browser side: login, drawing the world, sending clicks and chat to the server.
import { buildMap, objectAt, TILE, W, H, ZONES } from '/shared/map.js';
import { buildGround, buildScene, waterGlints, heroSprite, rnd, itemIcon, MONSTER_SPRITE, graveSprite, petSprite, pileSprite } from '/render.js';
import { faceDir, viewOf } from '/shared/facing.js';
import { ITEMS, SKILLS, SKILL_NAME, levelFor, XP_TABLE, MAX_LEVEL, BAG_SLOTS, QUEST_FRESH, freshDone, emptyBag, RECIPES, recipesAt, countItem, GEAR_SLOTS, MONSTERS, FOOD, SPELLS, SHOPS, VALUE, sellPrice, QUEST_CINDER, SUMMONS,
  BOWS, ARROWS, GODS, WOOD_TIER, blessText, totalLevel, QUEST_FLETCH, QUEST_PYRE, GEAR_STATS, SPELL_RANGE, MAGIC_XP_PER_DAMAGE } from '/shared/game.js';
import { QUEST_WYRM } from '/shared/game.js';   // stage 7: Embers of the Wyrm
import { COSMETICS, MASTERY_TITLES, masteryStars, MASTERY_STAR_XP, titleName, gearStats } from '/shared/game.js';
import { combatLevel, ignoresYou, calmIn } from '/shared/game.js';
import { moveSlot, bankIds, swapBank, dyeable, stackOf, MAKE_CATS, recipeCategory, TOOL_SKILL, TIER_BONUS, notedOf, RARITY, RARITY_NAMES } from '/shared/game.js';   // anvil and bench categories; wearable tools   // combat level and the aggro check   // stage 8; gearStats for inspecting players
import * as R from '/render.js';   // stage 8: followerSprite (newer drawing helpers are looked up when present)
import { openMaker, closeMaker } from '/maker.js';   // the hero maker and the looking glass
import * as HELD from '/held.js';
import { ABILITIES, FAMILIES, SLIME_EL_ORDER, SLIME_ELEMENTS, SLIME_TIERS, slimeKey, STAFF, staffOf, BESTIARY_STUDY } from '/shared/creatures.js';   // the bestiary and the prism staff
import { zoneImage, drawMinimap } from '/minimap.js';   // the minimap beside the orbs
import { toggleWorldMap, worldMapOpen, closeWorldMap } from '/worldmap.js';   // the world map (M)
import { uiIcon } from '/icons.js';   // tab symbols and spell cards  // sprite overhaul: weapons and tools in hand
// Stage 8: sound effects. Loaded on the side, so the game still runs if the file is missing.
let sfx = () => {};
let soundMod = null;
import('/sound.js').then((m) => { soundMod = m; sfx = (n) => { try { m.sfx(n); } catch {} }; renderMute(); }).catch(() => {});
// Music: each area has its own loop (public/music.js). On unless turned off, remembered in this browser.
let musicMod = null, music = null;
let musicOn = localStorage.getItem('hv-music') !== 'off';
import('/music.js').then((m) => { musicMod = m; music = m.createPlayer(); music.setVolume(0.5 * musicVol); renderMusicBtn(); zoneMusic(); }).catch(() => {});
let musicVol = (() => { const v = parseFloat(localStorage.getItem('hv-vol-music')); return v >= 0 && v <= 1 ? v : 0.7; })();   // the volume slider
function zoneMusic() {
  if (!music) return;
  const id = musicOn && zone ? musicMod.tuneFor(zone) : null;
  if (music.playing === id) return;
  try { if (id) music.play(id); else music.stop(); } catch {}
}

const $ = (id) => document.getElementById(id);
// Simple line icons, centred in their round buttons whatever the font
const ICON_CHAT = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 4.5h14a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-4 3v-3H3A1.5 1.5 0 0 1 1.5 13V6A1.5 1.5 0 0 1 3 4.5z" fill="#e8dcc0" stroke="#1a120c" stroke-width="1.2" stroke-linejoin="round"/><circle cx="6.5" cy="9.5" r="1.1" fill="#3a2a1c"/><circle cx="10" cy="9.5" r="1.1" fill="#3a2a1c"/><circle cx="13.5" cy="9.5" r="1.1" fill="#3a2a1c"/></svg>';
const ICON_MAP = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M2 4.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z" fill="#e8d6a0" stroke="#1a120c" stroke-width="1.2" stroke-linejoin="round"/><path d="M7 2.5v13M13 4.5v13" stroke="#8a6a3a" stroke-width="1.1"/><path d="M4 9.5c2-1 3 1 5 0s3-2 5-1" fill="none" stroke="#3a78c0" stroke-width="1.2"/><path d="M14.5 12.5l1.6 1.6m0-1.6l-1.6 1.6" stroke="#c83a3a" stroke-width="1.3"/></svg>';
const view = $('view'), over = $('over'), stage = $('stage');
const ctx = view.getContext('2d'), octx = over.getContext('2d');
ctx.imageSmoothingEnabled = false;

// Each area is built and drawn once, the first time you go there.
const areas = {};
let map, ground, scene, glints, elder, zone;
function setZone(z) {
  if (!areas[z]) {
    const m = buildMap(z);
    areas[z] = { map: m, ground: buildGround(m), scene: buildScene(m), glints: z === 'hearthvale' ? waterGlints(m) : [], mini: zoneImage(m) };
  }
  ({ map, ground, scene, glints } = areas[z]);
  elder = map.objs.find((o) => o.act === 'elder');
  if (zone && zone !== z) banner = { text: ZONES[z], t0: performance.now() };
  zone = z;
  $('minizone').textContent = ZONES[z] || '';
  if (worldMapOpen()) closeWorldMap();
  zoneMusic();
  smoke = [];
}
let banner = null;         // the area's name, shown big for a moment when you arrive

// ---------- state ----------
let ws = null;
let me = null;
let tickMs = 200;
const players = new Map();
let clickMark = null;
let zoom = 3, vw = 320, vh = 200, dpr = 1;
// The world canvas has RES detail pixels per world pixel. Old art is drawn doubled; "hd" art
// (a canvas with .hd = true, drawn at 2 detail pixels per world pixel) keeps its finer detail.
const RES = 2;
const HERO_TOP = 29;   // the hero's height in world px, plus a little (public/hero.js, Knight build)
function blit(img, x, y) { if (img.hd) ctx.drawImage(img, x, y, img.width / 2, img.height / 2); else ctx.drawImage(img, x, y); }
let smoke = [];
let hover = null;          // { obj, sx, sy } when the mouse is over something clickable
const npcBubbles = [];     // speech from bankers and other townsfolk
let bag = emptyBag();
let xp = {};
let quests = {};
let bankOrder = [];        // how you have arranged the vault
let bank = null;           // the open vault's contents, or null when closed
const downTrees = new Set(); // felled trees and emptied rocks, as "zone:x,y"
const floaters = [];       // rising "+6 Woodcutting" text
let gear = {};
let roster = [];           // everyone online, in every area
let station = null;        // the open anvil or bench menu: 'anvil' | 'bench'
const mobs = new Map();    // monsters in this area
const graves = new Map();  // bags dropped on death in this area
let spell = null;          // the spell you cast when you attack, or null for your weapon
const bolts = [];          // spells flying from caster to target
const splats = [];         // damage numbers popping off whoever got hit
const pulses = [];         // stage 8: the Gloam Warden's dark pulses
let stats = { hp: 10, maxHp: 10, spec: 0 };
let bless = null;          // the pyre blessing: { god, tier, until } or null
let beasts = { k: {}, s: {} };   // the bestiary: kills per creature, abilities seen
let ranks = [];            // the leaderboard: [{ name, xp }]
let rankSkill = 'total', rankPick = null;
let hearth = null;         // stage 8: the Hearth Board state { tokens, owned, dye, title, fol, jobs, ends }
let boardOpen = false;
let lastTouch = 0;         // when a finger last touched or left the screen (phones and tablets)
// Phones (and small windows): the side panel becomes a drawer. Must match the media query in style.css.
const COMPACT = matchMedia('(max-width: 700px), (max-height: 520px)');
let party = [];            // stage 8: party members [{ acct, name, id, zone, x, y, hp, max }], [] when not in one
let partyLeader = null;
const inParty = (id) => party.some((m) => m.id === id);
setZone('hearthvale');

// ---------- networking ----------
function send(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function connect() {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === 1) return resolve();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('Could not reach the server.'));
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage(m);
    };
    ws.onclose = () => {
      if (me !== null) showLogin('Disconnected from the server. Log in again to reconnect.');
      me = null;
      players.clear();
      roster = [];
      renderOnline();
    };
  });
}

function addMob(mb) {
  mobs.set(mb.id, { ...mb, fx: mb.x, fy: mb.y, t0: 0, face: -1, ph: Math.random() * 1000 });
}
function setZoneThings(m) {
  mobs.clear(); graves.clear();
  for (const mb of m.mobs || []) addMob(mb);
  for (const g of m.graves || []) graves.set(g.id, g);
}
// The bottom-right corner holds the bag, music, volume and log-out buttons, always in that order
function cornerAdd(b, order) { b.style.order = String(order); $('corner').append(b); }
// Stage 8: the sound button (bottom-right corner) (on or muted, remembered in this browser)
function renderMute() {
  let b = $('mute');
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.id = 'mute';
    b.addEventListener('click', (e) => { e.stopPropagation(); toggleVolWin(); });
    cornerAdd(b, 3);
  }
  const muted = soundMod ? soundMod.isMuted() : false;
  b.textContent = muted ? '\u{1F507}' : '\u{1F50A}';
  b.title = 'Volume: click for the music and sound sliders';
  b.setAttribute('aria-label', b.title);
  b.hidden = !soundMod;
}
// The volume window: sliders for music and sound effects (and their on/off switches)
function toggleVolWin(force) {
  let w = $('volwin');
  if (!w) {
    w = document.createElement('div');
    w.id = 'volwin'; w.hidden = true; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Volume');
    w.innerHTML = '<label><span>Music</span><input type="range" id="vol-music" min="0" max="100" step="1"><b id="vol-music-n"></b></label>'
      + '<label><span>Sound</span><input type="range" id="vol-sfx" min="0" max="100" step="1"><b id="vol-sfx-n"></b></label>';
    $('app').append(w);
    const mv = $('vol-music'), sv = $('vol-sfx');
    mv.addEventListener('input', () => {
      musicVol = mv.value / 100; localStorage.setItem('hv-vol-music', String(musicVol));
      if (music) music.setVolume(0.5 * musicVol);
      if (musicVol > 0 && !musicOn) { musicOn = true; localStorage.setItem('hv-music', 'on'); renderMusicBtn(); zoneMusic(); }
      if (musicVol === 0 && musicOn) { musicOn = false; localStorage.setItem('hv-music', 'off'); renderMusicBtn(); zoneMusic(); }
      syncVolWin();
    });
    sv.addEventListener('input', () => {
      if (!soundMod) return;
      soundMod.setVolume(sv.value / 100);
      soundMod.setMuted(sv.value === '0');
      renderMute(); syncVolWin();
    });
    sv.addEventListener('change', () => sfx('click'));
    w.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { w.hidden = true; view.focus(); } });
    document.addEventListener('mousedown', (e) => { if (!w.hidden && !w.contains(e.target) && e.target !== $('mute')) w.hidden = true; });
  }
  w.hidden = force === undefined ? !w.hidden : !force;
  syncVolWin();
  if (!w.hidden) $('vol-music').focus();
}
function syncVolWin() {
  if (!$('volwin')) return;
  const m = musicOn ? Math.round(musicVol * 100) : 0;
  const s = soundMod && !soundMod.isMuted() ? Math.round(soundMod.getVolume() * 100) : 0;
  $('vol-music').value = String(m); $('vol-music-n').textContent = m + '%';
  $('vol-sfx').value = String(s); $('vol-sfx-n').textContent = s + '%';
}
// The music button beside the sound button
function renderMusicBtn() {
  let b = $('musicbtn');
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.id = 'musicbtn';
    b.addEventListener('click', () => {
      musicOn = !musicOn;
      localStorage.setItem('hv-music', musicOn ? 'on' : 'off');
      if (musicOn && musicVol === 0) { musicVol = 0.7; localStorage.setItem('hv-vol-music', '0.7'); if (music) music.setVolume(0.5 * musicVol); }
      renderMusicBtn(); zoneMusic(); syncVolWin(); view.focus();
    });
    cornerAdd(b, 2);
  }
  b.textContent = '\u{1F3B5}';
  b.classList.toggle('off', !musicOn);
  b.title = musicOn ? 'Music is on. Click to turn it off.' : 'Music is off. Click to turn it on.';
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(musicOn));
}
// Health and special attack orbs above the tabs
function renderOrbs() {
  const hp = document.querySelector('.orb.hp'), sp = document.querySelector('.orb.sp');
  hp.querySelector('span').textContent = String(stats.hp);
  hp.title = `Health ${stats.hp} / ${stats.maxHp}. Eat cooked fish to heal; it also comes back slowly on its own.`;
  hp.classList.toggle('low', stats.hp <= stats.maxHp * 0.3);
  hp.style.setProperty('--fill', Math.round((stats.hp / stats.maxHp) * 100) + '%');
  sp.querySelector('span').textContent = stats.spec + '%';
  sp.title = `Special attack ${stats.spec}%. Fills as you land hits and fires on its own at 100%: a sure, extra-hard hit.`;
  sp.style.setProperty('--fill', stats.spec + '%');
}

// The pyre blessing, shown as a little flame beside the orbs, counting down
function renderBless() {
  let el = $('bless');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bless';
    $('hud').append(el);
  }
  const on = bless && bless.until > Date.now();
  el.hidden = !on;
  if (!on) return;
  const G = GODS[bless.god];
  const left = Math.max(0, Math.round((bless.until - Date.now()) / 1000));
  el.className = 'bless ' + bless.god;
  el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  el.title = `${G.name}'s blessing (${WOOD_TIER[bless.tier]} wood): ${blessText(bless)}. Feed the pyres in the Emberwall to keep it burning.`;
}
setInterval(() => { if (bless) renderBless(); }, 1000);

function showMaker(fresh) {
  const p = players.get(me);
  openMaker({ stage, fresh, look: p ? p.look : 0, gear: fresh ? {} : gear,
    onDone: (look) => send({ t: 'setLook', look }), onCancel: () => send({ t: 'lookClose' }) });
}

function addPlayer(p) {
  players.set(p.id, { ...p, fx: p.x, fy: p.y, t0: 0, face: 1, bubble: null });
}

function onMessage(m) {
  switch (m.t) {
    case 'authErr':
      setErr(m.msg);
      setBusy(false);
      break;
    case 'welcome':
      me = m.you;
      tickMs = m.tick;
      spell = m.spell || null;
      zone = null;
      setZone(m.zone);
      players.clear();
      for (const p of m.players) addPlayer(p);
      bag = m.bag; xp = m.xp; quests = m.quests; gear = m.gear || {};
      setZoneThings(m);
      stats = { hp: m.hp, maxHp: m.maxHp, spec: m.spec }; renderOrbs();
      bless = m.bless || null; renderBless();
      downTrees.clear();
      for (const k of m.down) downTrees.add(k);
      closeBankWindow(); closeMakeWindow(); closeShopWindow(); closeMarketWindow();
      hideLogin();
      renderOnline(); renderBag(); renderSkills(); renderQuests();
      logLine('sys', 'Welcome to Hearthvale. Click the ground to walk; press Enter to chat.');
      closeMaker();
      if (m.fresh) showMaker(true);
      break;
    case 'lookOpen':   // clicked the looking glass
      showMaker(false);
      break;
    case 'look': {
      const p = players.get(m.id);
      if (p) p.look = m.look;
      if (m.id === me) logLine('sys', 'Your new look suits you.');
      break;
    }
    case 'spell':
      spell = m.spell;
      renderSpells();
      break;
    case 'bag':
      bag = m.bag;
      renderBag();
      if (quests.cinder?.stage === 1) renderQuests();
      renderSpells();
      if (station) renderMake();
      if (shop) renderShop();
      if (market) renderMarket();
      break;
    case 'bank':
      bank = m.bank; bankOrder = m.order || [];
      renderBank();
      break;
    case 'bankClose':
      closeBankWindow();
      break;
    case 'xp': {
      xp[m.s] = m.xp;
      if (m.s === 'woodcutting') sfx('chop');
      else if (m.s === 'mining') sfx('mine');
      else if (m.s === 'fishing') sfx('fish');
      renderSkills();
      const p = players.get(me);
      if (p) floaters.push({ text: `+${m.gain} ${SKILL_NAME[m.s]}`, x: p.x * TILE + 8, y: p.y * TILE - 6, t0: performance.now(), gold: false });
      break;
    }
    case 'level': {
      logLine('level', `Congratulations! Your ${SKILL_NAME[m.s]} level is now ${m.level}.`);
      sfx('level');
      if (station) renderMake();
      const p = players.get(me);
      if (p) floaters.push({ text: `${SKILL_NAME[m.s]} level ${m.level}!`, x: p.x * TILE + 8, y: p.y * TILE - 14, t0: performance.now(), gold: true });
      break;
    }
    case 'quests':
      quests = m.quests;
      renderQuests();
      break;
    case 'node':
      if (m.down) downTrees.add(m.k); else downTrees.delete(m.k);
      break;
    case 'zone':
      setZone(m.zone);
      players.clear();
      for (const p of m.players) addPlayer(p);
      downTrees.clear();
      for (const k of m.down) downTrees.add(k);
      closeBankWindow(); closeMakeWindow(); closeShopWindow(); closeMarketWindow();
      clickMark = null; npcBubbles.length = 0; floaters.length = 0;
      setZoneThings(m);
      break;
    case 'mpos': {
      const now = performance.now();
      for (const [id, x, y] of m.m) {
        const mob = mobs.get(id);
        if (!mob) continue;
        const [rx, ry] = renderPos(mob, now);
        mob.fx = rx; mob.fy = ry; mob.x = x; mob.y = y; mob.t0 = now;
        if (x !== rx) mob.face = x > rx ? 1 : -1;
      }
      break;
    }
    case 'mobSpawn':
      addMob(m.m);
      break;
    case 'mobForm': {   // the Slime Overlord changes element
      const mob = mobs.get(m.id);
      if (mob) { mob.f = m.f || undefined; mob.hitT = performance.now(); }
      break;
    }
    case 'mobFx': {     // a creature uses an ability: a word rises over it
      const mob = mobs.get(m.id);
      if (mob) { const [x, y] = renderPos(mob, performance.now()); floaters.push({ text: m.text, x: x * TILE + 8, y: y * TILE - 8, t0: performance.now(), col: m.col }); }
      break;
    }
    case 'beasts':
      beasts = { k: m.k || {}, s: m.s || {} };
      if (m.staff) myStaff = m.staff;
      renderBeasts();
      break;
    case 'staffShop':
      showStaffShop(m);
      break;
    case 'mobHp': {
      const mob = mobs.get(m.id);
      if (mob) { mob.hp = m.hp; mob.max = m.max; }
      break;
    }
    case 'mobDie': {
      const mob = mobs.get(m.id);
      if (mob) { mob.dying = performance.now(); setTimeout(() => { if (mobs.get(m.id) === mob) mobs.delete(m.id); }, 500); }
      break;
    }
    case 'hit': {
      const now = performance.now();
      const target = m.who === 'm' ? mobs.get(m.id) : players.get(m.id);
      const attacker = m.who === 'm' || m.byP ? players.get(m.by) : mobs.get(m.by);
      if (target) {
        target.hp = m.hp; target.max = m.max; target.hitT = now;
        const [tx, ty] = renderPos(target, now);
        splats.push({ x: tx * TILE + 8, y: ty * TILE + (m.who === 'm' ? 4 : -4), dmg: m.dmg, spec: m.spec, t0: now + (m.spell ? 250 : 0) });
        if ((m.spell || m.arrow || m.spit) && attacker) {
          const [ax, ay] = renderPos(attacker, now);
          bolts.push({ x0: ax * TILE + 8, y0: ay * TILE - 4, x1: tx * TILE + 8, y1: ty * TILE + 4,
            col: m.arrow ? ARROWS[m.arrow]?.col || '#d07a36' : m.spit ? '#7acabc' : SPELLS[m.spell]?.col || '#fff', t0: now, arrow: !!m.arrow });
        }
        // Stage 8 sounds: your own hits and misses, and being hurt
        if (m.who === 'p' && m.id === me) sfx(m.dmg ? 'hurt' : 'miss');
        else if (m.by === me && (m.who === 'm' || m.byP)) sfx(m.dmg ? 'hit' : 'miss');
        if (attacker && m.pet) attacker.petSwingT = now;
        else if (attacker) {
          attacker.swingT = now;
          const [ax, ay] = renderPos(attacker, now);
          if (tx !== ax) attacker.face = tx > ax ? 1 : -1;
          if (players.has(m.by) && attacker === players.get(m.by)) attacker.dir = faceDir(tx - ax, ty - ay, attacker.dir);
        }
      }
      break;
    }
    case 'stats':
      stats = { hp: m.hp, maxHp: m.maxHp, spec: m.spec };
      renderOrbs();
      break;
    case 'bless':
      bless = m.bless;
      renderBless();
      break;
    case 'tl': {
      const p = players.get(m.id);
      if (p) { p.tl = m.tl; if (m.cb) p.cb = m.cb; }
      break;
    }
    case 'inspect':
      renderInspect(m);
      break;
    case 'ranks':
      ranks = m.list;
      renderRanks();
      break;
    case 'died':
      logLine('level', m.text);
      banner = { text: 'Oh dear, you are dead!', t0: performance.now(), red: true };
      break;
    case 'grave':
      graves.set(m.g.id, m.g);
      break;
    case 'graveGone':
      graves.delete(m.id);
      break;
    case 'roster':
      roster = m.list;
      renderOnline();
      break;
    case 'gear': {
      const p = players.get(m.id);
      if (p) p.gear = m.gear;
      if (m.id === me) { gear = m.gear; renderBag(); }
      break;
    }
    case 'pet': {
      const p = players.get(m.id);
      if (p) p.pet = m.pet;
      break;
    }
    case 'shopOpen':
      shop = m.shop;
      renderShop();
      break;
    case 'shopClose':
      closeShopWindow();
      break;
    case 'marketOpen':   // stage 7: the market board
      openMarketWindow();
      break;
    case 'market':
      marketData = m;
      renderMarket();
      break;
    case 'marketClose':
      closeMarketWindow();
      break;
    case 'makeOpen':
      station = m.station;
      $('make-title').textContent = m.name;
      if (COMPACT.matches) setPanel(false);   // on a phone the recipe list gets the whole screen
      $('make-foot').textContent = station === 'obelisk' ? 'Rebuild a creature from its remains and a summoning reagent. Magus Corvane sells reagents in Port Saltmere.'
        : "Pick how many to make. You keep working until it's done or you walk away.";
      renderMake();
      break;
    case 'makeClose':
      closeMakeWindow();
      break;
    case 'doing': {
      const p = players.get(m.id);
      if (!p) break;
      p.doing = m.a ? { a: m.a, x: m.x, y: m.y, tier: m.tier || 0 } : null;
      if (p.doing && p.doing.x !== p.x) p.face = p.doing.x > p.x ? 1 : -1;
      if (p.doing) p.dir = faceDir(p.doing.x - p.x, p.doing.y - p.y, p.dir);   // turn to the tree, rock, spot or anvil
      break;
    }
    case 'game':
      logLine('game', m.text);
      if (/^You eat /.test(m.text)) sfx('eat');
      else if (/^You (sell|buy|pick the|trade)|pays \d+ coins/.test(m.text)) sfx('coins');
      else if (/^You pick \d+ glowcap/.test(m.text)) sfx('pick');
      break;
    case 'join':
      addPlayer(m.p);
      break;
    case 'leave':
      players.delete(m.id);
      break;
    case 'pos': {
      const now = performance.now();
      for (const [id, x, y] of m.m) {
        const p = players.get(id);
        if (!p) continue;
        if (m.tele) { p.x = p.fx = x; p.y = p.fy = y; p.t0 = 0; continue; }
        const [rx, ry] = renderPos(p, now);
        p.fx = rx; p.fy = ry; p.x = x; p.y = y; p.t0 = now;
        if (x !== rx) p.face = x > rx ? 1 : -1;
        p.dir = faceDir(x - rx, y - ry, p.dir);   // face the way they walk (kept when they stop)
      }
      break;
    }
    case 'board': {   // stage 8: the Hearth Board (jobs, tokens, cosmetics)
      const before = hearth ? hearth.jobs.filter((j) => j.paid).length : null;
      hearth = m;
      if (m.open) boardOpen = true;
      renderBoard();
      renderQuests();
      renderSkills();
      if (before !== null && m.jobs.filter((j) => j.paid).length > before) sfx('job');
      break;
    }
    case 'boardClose':
      closeBoardWindow();
      break;
    case 'jobTick': {
      const p = players.get(me);
      if (p) floaters.push({ text: `Job ${m.have}/${m.n}`, x: p.x * TILE + 8, y: p.y * TILE - 20, t0: performance.now(), gold: false });
      if (hearth) { for (const j of hearth.jobs) if (!j.paid && j.have < m.have && j.n === m.n) { j.have = m.have; break; } renderQuests(); }
      break;
    }
    case 'cos': {
      const p = players.get(m.id);
      if (p) p.cos = m.cos;
      break;
    }
    case 'star':
      logLine('level', `Mastery star ${m.stars} in ${SKILL_NAME[m.s]}!`);
      sfx('level');
      break;
    case 'pulse': {   // the Gloam Warden's dark pulse
      const mb = mobs.get(m.id);
      if (mb) pulses.push({ x: mb.x * TILE + 8, y: mb.y * TILE + 8, r: m.r * TILE, t0: performance.now() });
      sfx('warden');
      break;
    }
    case 'party':   // stage 8: your party's members, where they are and how healthy
      party = m.members || [];
      partyLeader = m.leader ?? null;
      renderOnline();
      break;
    case 'partyAsk':
      showAsk(`${m.name} invites you to join their party.`, [['Join', { t: 'partyAccept', id: m.id }], ['No thanks', { t: 'partyNo', id: m.id }]]);
      break;
    case 'chat': {
      logLine(m.party ? 'party' : 'chat', m.text, m.party ? `[Party] ${m.name}` : m.name);
      const p = players.get(m.id);
      if (p) p.bubble = { text: m.text, until: performance.now() + 5000 };
      break;
    }
    case 'sys':
      logLine('sys', m.text);
      break;
    case 'say':
      logLine('npc', m.text, m.name);
      if (m.name === 'Cinder Wyrm') sfx('roar');
      npcBubbles.push({ x: m.x * TILE + 8, y: m.y * TILE + 2, text: m.text, until: performance.now() + 6000 });
      while (npcBubbles.length > 6) npcBubbles.shift();
      break;
    case 'pvpZone':   // stage 7: entered or left the Ashen Reach / the lair
      pvpOn = !!m.on;
      renderPvpHud();
      if (m.on) logLine('level', 'You are in a PvP area. Other players can attack you, and if you die everything you carry and wear drops.');
      break;
    case 'duel':
      duelFoe = m.on ? m.foe : null;
      renderPvpHud();
      if (m.go) banner = { text: 'Fight!', t0: performance.now(), red: true };
      break;
    case 'duelAsk':
      showDuelAsk(m.id, m.name);
      break;
    case 'kicked':
      me = null;
      showLogin(m.msg);
      break;
    case 'gatePrompt':
      showGatePrompt(m.text);
      break;
  }
}

// ---------- the Emberwall gate's warning (stage 7) ----------
// The gate asks before letting you into the Ashen Reach; only "Enter" sends you through.
function showGatePrompt(text) {
  let box = $('gatewin');
  if (!box) {
    box = document.createElement('div');
    box.id = 'gatewin'; box.className = 'modal';
    box.innerHTML = '<div class="gatebox" role="alertdialog" aria-modal="true" aria-labelledby="gate-title" aria-describedby="gate-text">'
      + '<h2 id="gate-title">The Ashen Reach</h2><p id="gate-text"></p>'
      + '<div class="row"><button type="button" id="gate-go">Enter</button><button type="button" id="gate-stay" class="alt">Stay back</button></div></div>';
    document.body.appendChild(box);
    const close = () => { box.hidden = true; view.focus(); };
    $('gate-go').addEventListener('click', () => { send({ t: 'gate' }); close(); });
    $('gate-stay').addEventListener('click', close);
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  }
  $('gate-text').textContent = text;
  box.hidden = false;
  $('gate-stay').focus();
}

// ---------- login ----------
let authMode = 'login';
function setErr(t) { $('err').textContent = t || ''; }
function setBusy(b) { $('btn-login').disabled = b; $('btn-reg').disabled = b; }
function showLogin(msg) {
  $('login').hidden = false;
  setBusy(false);
  setErr(msg);
  $('name').focus();
}
function hideLogin() {
  $('login').hidden = true;
  $('pass').value = '';
  setErr('');
  setBusy(false);
  view.focus();
}
async function submitAuth() {
  setErr('');
  const name = $('name').value.trim(), pass = $('pass').value;
  if (name.length < 3) return setErr('Enter a name of at least 3 characters.');
  if (pass.length < 6) return setErr('Enter a password of at least 6 characters.');
  setBusy(true);
  try {
    await connect();
    send({ t: 'auth', mode: authMode, name, pass });
  } catch (e) {
    setErr(e.message);
    setBusy(false);
  }
}
// Log out: close the connection (the server saves and removes you) and go back to the login box
function logout() {
  if (me === null) return;
  me = null;
  try { if (music) music.stop(); } catch {}
  if (ws) ws.close();
  showLogin('You have logged out.');
}
(function logoutBtn() {
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'logoutbtn';
  b.textContent = '\u{1F6AA}';
  b.title = 'Log out'; b.setAttribute('aria-label', 'Log out');
  b.addEventListener('click', logout);
  cornerAdd(b, 4);
})();
$('auth').addEventListener('submit', (e) => { e.preventDefault(); authMode = 'login'; submitAuth(); });
$('btn-reg').addEventListener('click', () => { authMode = 'register'; submitAuth(); });

// ---------- chat ----------
function logLine(kind, text, name) {
  const log = $('log');
  const div = document.createElement('div');
  div.className = kind;
  if (name) {
    const b = document.createElement('b');
    b.textContent = name + ': ';
    div.append(b);
  }
  div.append(document.createTextNode(kind === 'chat' || kind === 'party' ? text : tapWords(text)));
  log.append(div);
  while (log.children.length > 200) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  if (!chatOpen && (kind === 'chat' || kind === 'party')) $('chatbtn')?.classList.add('unread');   // someone spoke while it was closed
}
// The chat can be closed down to its button (beside the chat bar), so more of the map shows.
// Enter opens it again to type.
let chatOpen = localStorage.getItem('hv-chat') !== 'closed';
function setChat(open) {
  chatOpen = open;
  localStorage.setItem('hv-chat', open ? 'open' : 'closed');
  $('chat').classList.toggle('closed', !open);
  let b = $('chatbtn');
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.id = 'chatbtn';
    b.innerHTML = ICON_CHAT;
    b.addEventListener('click', () => { setChat(!chatOpen); if (chatOpen && COMPACT.matches) setPanel(false); view.focus(); });
    $('say').append(b);
  }
  if (open) { b.classList.remove('unread'); $('log').scrollTop = $('log').scrollHeight; }
  b.title = open ? 'Close the chat' : 'Open the chat';
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(open));
}
setChat(chatOpen);
// On a phone the drawer gets out of the way of the chat while you type
$('msg').addEventListener('focus', () => { if (COMPACT.matches) setPanel(false); });
$('say').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('msg');
  const text = input.value.trim();
  if (text) send({ t: 'chat', text });
  input.value = '';
  input.blur();
  view.focus();
});

// ---------- side panel ----------
const fmt = (n) => n.toLocaleString('en-US');

// Gear stats: what a piece of gear gives, and how it compares with what you wear in that slot now.
const GEAR_ROWS = [['acc', 'Melee accuracy'], ['str', 'Melee strength'], ['racc', 'Ranged accuracy'], ['rstr', 'Ranged strength'], ['range', 'Range (tiles)'],
  ['macc', 'Magic accuracy'], ['mdmg', 'Spell max hit'], ['def', 'Defence'], ['sneak', 'Stealth'],
  ['accPct', 'Hit chance', '%'], ['gather', 'Gathering luck', '%'], ['fireCut', 'Fire damage cut', '%']];
function itemStats(id) {
  const st = { ...(GEAR_STATS[id] || {}) }, b = BOWS[id];
  if (b) { st.racc = (st.racc || 0) + b.acc; st.rstr = (st.rstr || 0) + b.str; st.range = b.range; }
  return st;
}
// Lines for the tooltip and the right-click menu: [label, value, class]. worn: true when the item is the one being worn.
function gearLines(id, worn = false) {
  const it = ITEMS[id], cur = worn ? null : gear[it.slot];
  const a = itemStats(id), b = cur ? itemStats(cur) : {};
  const out = [];
  const num = (k, v) => (GEAR_ROWS.find((r) => r[0] === k)?.[2] ? Math.round(v * 100) + '%' : String(v));
  for (const [k, label] of GEAR_ROWS) {
    const v = a[k] || 0, w = b[k] || 0;
    if (!v && !w) continue;
    if (worn || cur === id) { out.push([label, (k === 'range' ? '' : '+') + num(k, v)]); continue; }
    const d = v - w;
    out.push([label, `${k === 'range' ? '' : '+'}${num(k, v)}${d ? ` (${d > 0 ? '+' : '\u2212'}${num(k, Math.abs(d))})` : ''}`, d > 0 ? 'up' : d < 0 ? 'down' : '']);
  }
  if (it.tool && TOOL_SKILL[it.tool]) {
    const sk = TOOL_SKILL[it.tool], have = levelFor(xp[sk] || 0);
    out.length = 0;
    out.push([`${SKILL_NAME[sk]} tool`, it.tier ? `+${Math.round(it.tier * TIER_BONUS * 100)}% speed` : 'basic', it.tier ? 'up' : '']);
    if (it.use) out.push([`Needs ${SKILL_NAME[sk]}`, String(it.use), have >= it.use ? '' : 'down']);
    out.push('Works from your bag or worn in its slot.');
  }
  if (!out.length) out.push(['No combat bonuses', '']);
  if (id === 'prism_staff') {
    const st = staffOf(myStaff);
    out.push(['Spells also strike', `${st.targets} more within ${st.radius} tile${st.radius > 1 ? 's' : ''}`]);
    out.push(['Against slimes', `+${Math.round((STAFF.vsSlime - 1) * 100)}% spell damage`, 'up']);
    if (st.speed) out.push(['Casts faster by', `${st.speed} tick${st.speed > 1 ? 's' : ''}`, 'up']);
  }
  if (it.need) {
    const have = levelFor(xp[it.need[0]] || 0);
    out.push([`Needs ${SKILL_NAME[it.need[0]]}`, String(it.need[1]), have >= it.need[1] ? '' : 'down']);
  }
  if (['head', 'body', 'legs'].includes(it.slot) && !dyeable(id)) out.push("Unique: it can't be dyed.");
  if (worn) out.push('You are wearing this.');
  else if (cur === id) out.push('You are wearing one of these.');
  else out.push(cur ? `Compared with your ${ITEMS[cur].name.toLowerCase()}` : `Nothing worn there now (${GEAR_LABEL[it.slot].toLowerCase()})`);
  return out;
}
function gearTip(id, worn, hint) { return [ITEMS[id].name, ...worthLines(id), ...gearLines(id, worn), ...(hint ? [hint] : [])]; }
// Rarity, what a thing is worth, and what a shop pays for it
function worthLines(id) {
  const out = [], r = RARITY[id] ?? 0;
  out.push(['Rarity', RARITY_NAMES[r], 'rar' + r]);
  if (id !== 'coins' && VALUE[id]) out.push(['Worth', fmt(VALUE[id]) + ' coins'], ['Shops pay', fmt(sellPrice(id)) + ' each']);
  else if (id !== 'coins') out.push(['Worth', 'no shop will buy it']);
  return out;
}
// The tooltip for a bag item: its name, rarity and worth, then what clicking does
function bagTip(i) {
  const s = bag[i];
  if (!s) return null;
  const it = ITEMS[s.id];
  if (it.slot && !market && !shop && !bank) return gearTip(s.id, false, 'Click to wear · right-click for options');
  const hint = market ? 'Click to list it on the market' : shop ? (sellPrice(s.id) && s.id !== 'coins' ? `Click: sell one for ${sellPrice(s.id)} coins · shift+click: sell all` : "The shop won't buy this")
    : bank ? `Click to store${it.noted ? ': it goes back in the vault as the real thing' : ''}` : it.noted ? 'A note: sell it or list it on the market as it is. Bank it to use it.'
    : it.summon ? 'Click to summon' : FOOD[s.id] ? `Click to eat: heals ${FOOD[s.id]}` : 'Right-click for options';
  return [`${it.name}${s.n > 1 ? ' \u00d7' + fmt(s.n) : ''}`, ...worthLines(s.id), hint];
}

// Bag: 28 slots. While the bank is open, clicking a slot stores every item of that kind.
const slots = [];
for (let i = 0; i < BAG_SLOTS; i++) {
  const d = document.createElement('button');
  d.type = 'button';
  d.className = 'slot';
  d.addEventListener('click', (e) => {
    if (!bag[i]) return;
    if (market) pickMarketItem(i);
    else if (shop) send({ t: 'sell', slot: i, all: e.shiftKey });
    else if (bank) send({ t: 'dep', slot: i });
    else if (ITEMS[bag[i].id].summon) send({ t: 'summon', slot: i });
    else if (ITEMS[bag[i].id].slot) send({ t: 'wear', slot: i });
    else if (FOOD[bag[i].id]) send({ t: 'eat', slot: i });
  });
  d.addEventListener('contextmenu', (e) => { e.preventDefault(); hideTip(); if (bag[i]) openMenu(e, i); });
  d.addEventListener('pointerdown', (e) => startDrag(e, i));
  tipOn(d, () => (drag?.ghost ? null : bagTip(i)));
  $('inv').append(d);
  slots.push(d);
}
// Drag an item onto another to swap the two, in the bag (where it also tops up a stack of the same thing) or
// in the bank. A press that
// moves less than DRAG_PX is still a click, so eating, wearing and selling work as before.
const DRAG_PX = { mouse: 5, pen: 8, touch: 14 };   // touch: past the 12 px that calls off a long press
let drag = null;   // { src, i, id, pid, x, y, far, ghost, over }
const BAG_DRAG = {
  cells: () => slots,
  id: (i) => bag[i]?.id,
  drop(i, to) {
    send({ t: 'moveSlot', a: i, b: to });
    moveSlot(bag, i, to);   // show it at once; the server's bag follows
    if (marketPick) marketPick.slot = marketPick.slot === i ? to : marketPick.slot === to ? i : marketPick.slot;
    renderBag();
  },
};
const BANK_DRAG = {
  cells: () => [...$('bank-items').children],
  id: (i) => (bank ? bankIds(bank, bankOrder)[i] : undefined),
  drop(i, to) {
    const a = this.id(i), b = this.id(to);
    send({ t: 'bankSwap', a, b });
    bankOrder = swapBank(bank, bankOrder, a, b) || bankOrder;
    renderBank();
  },
};
let dragEnd = 0;   // when the last drag ended: the click the browser sends after it is ignored
function startDrag(e, i, src = BAG_DRAG) {
  if (e.button !== 0 || !e.isPrimary || !src.id(i)) return;
  endDrag();
  drag = { src, i, id: src.id(i), pid: e.pointerId, x: e.clientX, y: e.clientY, far: DRAG_PX[e.pointerType] || 5, ghost: null, over: -1 };
}
function endDrag() {
  if (!drag) return;
  if (drag.ghost) {
    drag.ghost.remove(); dragEnd = performance.now();
    for (const d of drag.src.cells()) d.classList.remove('lifted', 'drop');
    document.body.classList.remove('dragging');
  }
  drag = null;
}
function slotAt(x, y) { return drag.src.cells().indexOf(document.elementFromPoint(x, y)?.closest?.('.slot')); }
// Holding an item near the top or bottom of a long bank scrolls it
function dragScroll() {
  if (!drag?.ghost || drag.src !== BANK_DRAG) return;
  const g = $('bank-items'), r = g.getBoundingClientRect(), { mx, my } = drag;
  if (mx > r.left && mx < r.right) {
    if (my < r.top + 22 && my > r.top - 30) g.scrollTop -= 5;
    else if (my > r.bottom - 22 && my < r.bottom + 30) g.scrollTop += 5;
  }
  requestAnimationFrame(dragScroll);
}
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < drag.far) return;
    if (!menu.hidden || drag.src.id(drag.i) !== drag.id) { drag = null; return; }   // a long press opened the menu, or the item is gone
    const g = drag.ghost = document.createElement('img');
    g.className = 'dragghost'; g.src = itemIcon(drag.id); g.alt = '';
    document.body.append(g);
    document.body.classList.add('dragging');
    drag.src.cells()[drag.i].classList.add('lifted');
    hideTip();
    requestAnimationFrame(dragScroll);
  }
  drag.mx = e.clientX; drag.my = e.clientY;
  drag.ghost.style.transform = `translate(${e.clientX - 20}px, ${e.clientY - 20}px)`;
  const over = slotAt(e.clientX, e.clientY);
  if (over !== drag.over) {
    const cells = drag.src.cells();
    cells[drag.over]?.classList.remove('drop');
    if (over !== drag.i) cells[over]?.classList.add('drop');
    drag.over = over;
  }
});
document.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  const { src, i, id, ghost } = drag, to = ghost ? slotAt(e.clientX, e.clientY) : -1;
  endDrag();
  if (to < 0 || to === i || src.id(i) !== id) return;
  src.drop(i, to);
});
document.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.pid) endDrag(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.ghost) { endDrag(); e.stopPropagation(); } }, true);
window.addEventListener('blur', endDrag);
for (const box of ['inv', 'bank-items']) $(box).addEventListener('click', (e) => { if (performance.now() - dragEnd < 80) { e.preventDefault(); e.stopPropagation(); } }, true);
// Worn gear: head, body, legs, weapon. Click to take off.
const GEAR_LABEL = { head: 'Head', body: 'Body', legs: 'Legs', cape: 'Cape', weapon: 'Weapon', charm: 'Charm', axe: 'Axe', pick: 'Pick', rod: 'Rod' };
const gearSlots = {};
for (const g of GEAR_SLOTS) {
  const d = document.createElement('button');
  d.type = 'button'; d.className = 'slot';
  d.addEventListener('click', () => { if (gear[g]) send({ t: 'unwear', s: g }); });
  d.addEventListener('contextmenu', (e) => { e.preventDefault(); hideTip(); if (gear[g]) openGearMenu(e, g); });
  tipOn(d, () => (gear[g] ? gearTip(gear[g], true, 'Click to take off') : null));
  $('gear').append(d);
  gearSlots[g] = d;
}
function renderGear() {
  for (const g of GEAR_SLOTS) {
    const d = gearSlots[g], id = gear[g];
    d.replaceChildren();
    d.classList.toggle('full', !!id);
    d.title = id ? '' : `${GEAR_LABEL[g]}: nothing worn`;
    if (id) { const img = document.createElement('img'); img.src = itemIcon(id); img.alt = ITEMS[id].name; d.append(img); }
    else { const em = document.createElement('em'); em.textContent = GEAR_LABEL[g]; d.append(em); }
  }
}

function renderBag() {
  renderGear();
  bag.forEach((s, i) => {
    const d = slots[i];
    d.replaceChildren();
    d.title = '';   // the rich tooltip (bagTip) shows the name, rarity, worth and what a click does
    d.classList.toggle('full', !!s);
    if (!s) return;
    const img = document.createElement('img');
    img.src = itemIcon(s.id); img.alt = ITEMS[s.id].name;
    d.append(img);
    if (s.n > 1) { const b = document.createElement('span'); b.textContent = s.n >= 1e5 ? Math.floor(s.n / 1000) + 'k' : String(s.n); d.append(b); }
  });
  const used = bag.filter(Boolean).length;
  $('bag-count').textContent = `${used} / ${BAG_SLOTS} slots used`;
}

// Right-click menu on a bag item
const menu = $('menu');
function openMenu(e, i) {
  const s = bag[i];
  menu.replaceChildren();
  const title = document.createElement('div');
  title.className = 'mt'; title.textContent = ITEMS[s.id].name;
  const drop = document.createElement('button');
  drop.type = 'button'; drop.textContent = 'Drop';
  drop.addEventListener('click', () => { send({ t: 'drop', slot: i }); closeMenu(); });
  menu.append(title);
  if (ITEMS[s.id].noted) {
    const n = document.createElement('div'); n.className = 'mnoted';
    n.textContent = 'A note: sell it or list it on the market as it is. Bank it to turn it back into the real thing.';
    menu.append(n);
  }
  if (ITEMS[s.id].slot) menu.append(statBlock(s.id, false));
  if (FOOD[s.id] && !bank) {
    const eat = document.createElement('button');
    eat.type = 'button'; eat.textContent = `Eat (heals ${FOOD[s.id]})`;
    eat.addEventListener('click', () => { send({ t: 'eat', slot: i }); closeMenu(); });
    menu.append(eat);
  }
  if (ITEMS[s.id].slot && !bank) {
    const wear = document.createElement('button');
    wear.type = 'button'; wear.textContent = 'Wear';
    wear.addEventListener('click', () => { send({ t: 'wear', slot: i }); closeMenu(); });
    menu.append(wear);
  }
  if (ITEMS[s.id].summon && !bank && !shop) {
    const sm = document.createElement('button');
    sm.type = 'button'; sm.textContent = 'Summon';
    sm.addEventListener('click', () => { send({ t: 'summon', slot: i }); closeMenu(); });
    menu.append(sm);
  }
  if (shop && sellPrice(s.id) && s.id !== 'coins') {
    for (const [label, all] of [[`Sell 1 (${sellPrice(s.id)} coins)`, false], ['Sell all', true]]) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', () => { send({ t: 'sell', slot: i, all }); closeMenu(); });
      menu.append(b);
    }
  }
  menu.append(drop);
  if (bank) {
    const dep = document.createElement('button');
    dep.type = 'button'; dep.textContent = 'Store in bank';
    dep.addEventListener('click', () => { send({ t: 'dep', slot: i }); closeMenu(); });
    menu.append(dep);
  }
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
}
function statBlock(id, worn) {
  const box = document.createElement('div'); box.className = 'mstats';
  for (const l of gearLines(id, worn)) {
    const d = document.createElement('div');
    if (Array.isArray(l)) { const a = document.createElement('span'); a.textContent = l[0]; const b = document.createElement('b'); b.textContent = l[1]; if (l[2]) b.className = l[2]; d.append(a, b); }
    else { d.className = 'mnote'; d.textContent = tapWords(l); }
    box.append(d);
  }
  return box;
}
// Right-click on worn gear: its stats, and take it off
function openGearMenu(e, g) {
  const id = gear[g];
  menu.replaceChildren();
  const title = document.createElement('div'); title.className = 'mt'; title.textContent = ITEMS[id].name;
  const off = document.createElement('button'); off.type = 'button'; off.textContent = 'Take off';
  off.addEventListener('click', () => { send({ t: 'unwear', s: g }); closeMenu(); });
  menu.append(title, statBlock(id, true), off);
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
}
function closeMenu() { menu.hidden = true; }
document.addEventListener('mousedown', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });

// Bank window
function renderBank() {
  if (!bank) return;
  $('bankwin').hidden = false;
  const grid = $('bank-items');
  const top = grid.scrollTop;
  grid.replaceChildren();
  const ids = bankIds(bank, bankOrder);
  for (const [i, id] of ids.entries()) {
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'slot full';
    const asNote = bankNotes && notedOf(id);
    d.title = `${ITEMS[id].name} x${fmt(bank[id])} (click: take out ${asNote ? '5 as notes' : "a slot's worth"}, shift+click: take out all${asNote ? ' as notes' : ' that fit'}, drag: swap places)`;
    d.addEventListener('pointerdown', (e) => startDrag(e, i, BANK_DRAG));
    const img = document.createElement('img'); img.src = itemIcon(asNote || id); img.alt = ITEMS[id].name;
    const b = document.createElement('span'); b.textContent = bank[id] >= 1e5 ? Math.floor(bank[id] / 1000) + 'k' : String(bank[id]);
    d.append(img, b);
    d.addEventListener('click', (e) => send({ t: 'wd', id, all: e.shiftKey, noted: bankNotes && !!notedOf(id) }));
    d.addEventListener('contextmenu', (e) => {   // right-click (or hold a finger on it): take out some or all
      e.preventDefault();
      menu.replaceChildren();
      const t = document.createElement('div'); t.className = 'mt'; t.textContent = `${ITEMS[id].name} ×${fmt(bank[id])}`;
      menu.append(t);
      for (const [label, all] of [[asNote ? 'Take out 5 as notes' : 'Take out', false], [asNote ? 'Take out all as notes' : 'Take out all that fit', true]]) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
        b.addEventListener('click', () => { send({ t: 'wd', id, all, noted: bankNotes && !!notedOf(id) }); closeMenu(); });
        menu.append(b);
      }
      menu.hidden = false;
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(e.clientX, innerWidth - r.width - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8)) + 'px';
    });
    grid.append(d);
  }
  // A bank too long for its window must still scroll by finger: there, start a drag sideways
  grid.classList.toggle('scrolls', grid.scrollHeight > grid.clientHeight);
  grid.scrollTop = top;
  $('bank-empty').hidden = ids.length > 0;
  renderBag();
  showTab('inv');
}
function closeBankWindow() {
  bank = null;
  $('bankwin').hidden = true;
  renderBag();
}
$('bank-close').addEventListener('click', () => { send({ t: 'closeBank' }); closeBankWindow(); });
$('bank-depall').addEventListener('click', () => send({ t: 'depAll' }));
// Take things out as notes: any number in one bag slot, for carrying to the market. Remembered here.
let bankNotes = localStorage.getItem('hv-bank-notes') === '1';
function renderBankNotes() {
  const b = $('bank-notes');
  b.textContent = bankNotes ? 'Taking out: notes' : 'Taking out: items';
  b.classList.toggle('on', bankNotes);
  b.setAttribute('aria-pressed', String(bankNotes));
  b.title = bankNotes ? 'Things come out as notes, any number to a slot. Notes can only be sold or listed on the market; bank them to use them. Click to take out real items.' : 'Things come out as they are. Click to take them out as notes instead (for selling and the market).';
}
$('bank-notes').addEventListener('click', () => { bankNotes = !bankNotes; localStorage.setItem('hv-bank-notes', bankNotes ? '1' : '0'); renderBankNotes(); renderBank(); });
renderBankNotes();

// Anvil and crafting bench: a list of what can be made here, with 1 / 5 / All buttons.
// Recipes are sorted into categories (Parts, Tools, Weapons, Arrows, Armour, Capes, Quest) with a tab
// each; armour is grouped by set. The tab you picked is remembered for each station.
const makeTab = {};
let makeOnly = localStorage.getItem('hv-make-only') === '1';
$('make-only-box').checked = makeOnly;
$('make-only-box').addEventListener('change', (e) => { makeOnly = e.target.checked; localStorage.setItem('hv-make-only', makeOnly ? '1' : '0'); renderMake(); });
function renderMake() {
  if (!station) return;
  $('makewin').hidden = false;
  const ul = $('make-list');
  ul.replaceChildren();
  const all = recipesAt(station).map(([id, r], i) => {
    const lvl = levelFor(xp[r.skill] || 0);
    const most = Math.min(...Object.entries(r.in).map(([k, n]) => Math.floor(countItem(bag, k) / n)));
    const needOk = !r.need || levelFor(xp[r.need[0]] || 0) >= r.need[1];   // a second skill (the frost ward needs Runecrafting)
    return { id, r, i, lvl, most, needOk, ok: lvl >= r.level && needOk && most > 0, cat: recipeCategory(id) };
  });
  const cats = MAKE_CATS.filter(([c]) => all.some((x) => x.cat === c));
  if (!cats.some(([c]) => c === makeTab[station])) makeTab[station] = (cats.find(([c]) => all.some((x) => x.cat === c && x.ok)) || cats[0])?.[0];
  const tabs = $('make-tabs');
  tabs.hidden = cats.length < 2; $('make-only').hidden = all.length < 6;
  $('makewin').classList.toggle('cats', cats.length > 1);
  tabs.replaceChildren(...cats.map(([c, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.cat = c;
    b.className = c === makeTab[station] ? 'on' : '';
    const can = all.filter((x) => x.cat === c && x.ok).length;
    b.innerHTML = `${label}${can ? ` <i title="You can make ${can} of these now">${can}</i>` : ''}`;
    b.addEventListener('click', () => { makeTab[station] = c; renderMake(); });
    return b;
  }));
  const setOf = (x) => ITEMS[x.id].name.split(' ')[0];
  let shown = all.filter((x) => (cats.length < 2 || x.cat === makeTab[station]) && (!makeOnly || x.ok)).sort((a, b) => a.r.level - b.r.level || a.i - b.i);
  const grouped = makeTab[station] === 'armour' && cats.length > 1;
  if (grouped) {   // armour by set, sets in the order you reach them
    const first = {};
    for (const x of shown) first[setOf(x)] ??= x.r.level;
    shown = shown.sort((a, b) => first[setOf(a)] - first[setOf(b)] || a.r.level - b.r.level || a.i - b.i);
  }
  if (!shown.length) {
    const li = document.createElement('li'); li.className = 'none';
    li.textContent = makeOnly ? 'Nothing here you can make right now. Untick the box to see it all.' : 'Nothing to make here.';
    ul.append(li);
  }
  let lastSet = null;
  for (const { id, r, lvl, most, needOk, ok } of shown) {
    if (grouped && setOf({ id }) !== lastSet) {
      lastSet = setOf({ id });
      const h = document.createElement('li'); h.className = 'sub'; h.textContent = lastSet + ' set';
      ul.append(h);
    }
    const parts = Object.entries(r.in);
    const li = document.createElement('li');
    if (!ok) li.classList.add('no');
    const img = document.createElement('img'); img.src = itemIcon(id); img.alt = '';
    const info = document.createElement('div');
    const b = document.createElement('b'); b.textContent = (r.out > 1 ? r.out + ' ' : '') + ITEMS[id].name;
    const need = document.createElement('small');
    need.textContent = parts.map(([k, n]) => `${n} ${ITEMS[k].name.toLowerCase()} (${countItem(bag, k)})`).join(' + ');
    if (most === 0) need.classList.add('lack');
    const lv = document.createElement('small');
    lv.textContent = `${SKILL_NAME[r.skill]} ${r.level}${r.need ? ` + ${SKILL_NAME[r.need[0]]} ${r.need[1]}` : ''} · ${r.xp} XP each`;
    if (lvl < r.level || !needOk) lv.classList.add('lack');
    info.append(b, need, lv);
    const btns = document.createElement('div'); btns.className = 'btns';
    for (const [label, n] of [['1', 1], ['5', 5], ['All', 0]]) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = label;
      bt.disabled = !ok;
      bt.title = ok ? `Make ${n ? n : 'as many as you can'}` : lvl < r.level ? `Needs ${SKILL_NAME[r.skill]} level ${r.level}` : 'Not enough materials';
      bt.addEventListener('click', () => { send(n ? { t: 'make', id, n } : { t: 'make', id, all: true }); });
      btns.append(bt);
    }
    li.append(img, info, btns);
    ul.append(li);
  }
}
function closeMakeWindow() {
  station = null;
  $('makewin').hidden = true;
}
$('make-close').addEventListener('click', () => { send({ t: 'closeMake' }); closeMakeWindow(); });

// Shops in Port Saltmere: buy from the list; click things in your bag to sell them.
let shop = null;
function renderShop() {
  if (!shop) return;
  const sh = SHOPS[shop];
  $('shopwin').hidden = false;
  $('shop-title').textContent = sh.name;
  const ul = $('shop-list');
  ul.replaceChildren();
  const coins = countItem(bag, 'coins');
  for (const id of sh.stock) {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.src = itemIcon(id); img.alt = '';
    const info = document.createElement('div');
    const b = document.createElement('b'); b.textContent = ITEMS[id].name;
    const pr = document.createElement('small'); pr.textContent = `${VALUE[id]} coins`;
    if (coins < VALUE[id]) pr.classList.add('lack');
    info.append(b, pr);
    const btns = document.createElement('div'); btns.className = 'btns';
    for (const n of stackOf(id) >= 50 ? [1, 5, 25] : [1, 5]) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = 'Buy ' + n; bt.disabled = coins < VALUE[id];
      bt.addEventListener('click', () => send({ t: 'buy', id, n }));
      btns.append(bt);
    }
    li.append(img, info, btns);
    ul.append(li);
  }
  $('shop-coins').textContent = `You have ${fmt(coins)} coins.`;
  renderBag();
  showTab('inv');
}
function closeShopWindow() {
  if (!shop) return;
  shop = null;
  $('shopwin').hidden = true;
  renderBag();
}
$('shop-close').addEventListener('click', () => { send({ t: 'closeShop' }); closeShopWindow(); });

// Stage 7: the market board in Port Saltmere. Browse and buy listings; click a bag item to list it.
let market = false, marketData = { listings: [], coins: 0, max: 10 }, marketPick = null;
function openMarketWindow() {
  market = true;
  marketPick = null;
  $('market-sell').hidden = true;
  $('marketwin').hidden = false;
  renderMarket();
  renderBag();
  showTab('inv');
}
function closeMarketWindow() {
  if (!market) return;
  market = false; marketPick = null;
  $('marketwin').hidden = true;
  renderBag();
}
function renderMarket() {
  if (!market) return;
  const ul = $('market-list');
  ul.replaceChildren();
  const coins = countItem(bag, 'coins');
  const q = $('market-search').value.trim().toLowerCase();
  const list = marketData.listings
    .filter((l) => ITEMS[l.item] && (!q || ITEMS[l.item].name.toLowerCase().includes(q) || l.seller.toLowerCase().includes(q)))
    .sort((a, b) => (b.mine - a.mine) || ITEMS[a.item].name.localeCompare(ITEMS[b.item].name) || a.price - b.price);
  for (const l of list) {
    const li = document.createElement('li');
    if (l.mine) li.className = 'mine';
    const img = document.createElement('img'); img.src = itemIcon(l.item); img.alt = '';
    const info = document.createElement('div');
    const b = document.createElement('b'); b.textContent = `${ITEMS[l.item].name} x${fmt(l.qty)}`;
    const pr = document.createElement('small');
    pr.textContent = `${fmt(l.price)} coins each · ${l.mine ? 'your listing' : l.seller}`;
    if (!l.mine && coins < l.price) pr.classList.add('lack');
    info.append(b, pr);
    const btns = document.createElement('div'); btns.className = 'btns';
    if (l.mine) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = 'Cancel';
      bt.addEventListener('click', () => send({ t: 'marketCancel', id: l.id }));
      btns.append(bt);
    } else {
      const n = document.createElement('input');
      n.type = 'number'; n.min = '1'; n.max = String(l.qty); n.value = '1'; n.title = 'How many to buy';
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = 'Buy'; bt.disabled = coins < l.price;
      bt.addEventListener('click', () => {
        const k = Math.max(1, Math.min(l.qty, Math.floor(Number(n.value)) || 1));
        send({ t: 'marketBuy', id: l.id, n: k });
      });
      btns.append(n, bt);
    }
    li.append(img, info, btns);
    ul.append(li);
  }
  if (!list.length) {
    const li = document.createElement('li'); li.className = 'none';
    li.textContent = q ? 'Nothing listed matches that.' : 'Nothing is listed yet. Click an item in your bag to sell it here.';
    ul.append(li);
  }
  const mine = marketData.listings.filter((l) => l.mine).length;
  $('market-coins').textContent = `Waiting for you: ${fmt(marketData.coins)} coins`;
  $('market-collect').disabled = !marketData.coins;
  $('market-hint').textContent = `Your listings: ${mine} / ${marketData.max}. Click an item in your bag to list it.`;
  if (marketPick && !(bag[marketPick.slot] && bag[marketPick.slot].id === marketPick.id)) { marketPick = null; $('market-sell').hidden = true; }
}
function pickMarketItem(i) {
  const s = bag[i];
  if (!s) return;
  if (s.id === 'coins' || ITEMS[s.id].noTrade) { logLine('game', "You can't list that on the market."); return; }
  marketPick = { slot: i, id: s.id };
  $('market-sell-icon').src = itemIcon(s.id);
  $('market-sell-name').textContent = ITEMS[s.id].name;
  $('market-sell-n').value = String(countItem(bag, s.id));
  $('market-sell-n').max = String(countItem(bag, s.id));
  $('market-sell-price').value = String(Math.max(1, VALUE[s.id] || 1));
  $('market-sell').hidden = false;
}
$('market-close').addEventListener('click', () => { send({ t: 'marketClose' }); closeMarketWindow(); });
$('market-collect').addEventListener('click', () => send({ t: 'marketCollect' }));
$('market-search').addEventListener('input', () => renderMarket());
$('market-sell-go').addEventListener('click', () => {
  if (!marketPick) return;
  const n = Math.floor(Number($('market-sell-n').value));
  const price = Math.floor(Number($('market-sell-price').value));
  if (!(n >= 1)) return logLine('game', 'Pick how many to list.');
  if (!(price >= 1 && price <= 1e6)) return logLine('game', 'Prices are 1 to 1,000,000 coins each.');
  send({ t: 'marketList', slot: marketPick.slot, n, price });
  marketPick = null;
  $('market-sell').hidden = true;
});

// Skills: level, XP and a bar toward the next level
// The Spells tab: each spell with its level and runes; click one to cast it when you attack.
function renderSpells() {
  const ul = $('spells');
  if (!ul) return;
  ul.replaceChildren();
  const mag = levelFor(xp.magic || 0);
  for (const [id, sp] of Object.entries(SPELLS)) {
    const li = document.createElement('li');
    const bt = document.createElement('button');
    bt.type = 'button';
    const locked = mag < sp.level;
    const have = Math.min(...Object.entries(sp.runes).map(([r, n]) => Math.floor(countItem(bag, r) / n)));
    bt.className = 'spellcard' + (locked ? ' locked' : '') + (spell === id ? ' on' : '') + (!locked && !have ? ' dry' : '');
    bt.style.setProperty('--sc', sp.col);
    bt.setAttribute('aria-pressed', String(spell === id));
    bt.setAttribute('aria-label', spellTip(id).join('. '));
    const img = document.createElement('img'); img.src = uiIcon('spell:' + id); img.alt = '';
    const nm = document.createElement('b'); nm.textContent = sp.name;
    const sub = document.createElement('small');
    sub.textContent = locked ? `Level ${sp.level}` : spell === id ? 'Picked' : `${have} cast${have === 1 ? '' : 's'}`;
    bt.append(img, nm, sub);
    bt.addEventListener('click', () => { if (!locked) send({ t: 'spell', id: spell === id ? null : id }); });
    tipOn(bt, () => spellTip(id));
    li.append(bt);
    ul.append(li);
  }
  const hint = $('spell-hint');
  if (hint) hint.textContent = spell && SPELLS[spell] ? `Casting ${SPELLS[spell].name}: attack to cast it from up to ${SPELL_RANGE} tiles away. Click it again to put it away.`
    : 'Click a spell to set it as your attack, then attack: you cast from a distance and use up runes.';
}
// Cast info for the spell tooltip: first line is the title
function spellTip(id) {
  const sp = SPELLS[id], mag = levelFor(xp.magic || 0), st = gearStats(gear);
  const runes = Object.entries(sp.runes).map(([r, n]) => `${n} ${ITEMS[r].name.toLowerCase()} (you have ${fmt(countItem(bag, r))})`).join(', ');
  const have = Math.min(...Object.entries(sp.runes).map(([r, n]) => Math.floor(countItem(bag, r) / n)));
  const lines = [sp.name,
    mag >= sp.level ? `Magic level ${sp.level} (you have ${mag})` : `Needs Magic level ${sp.level} (you have ${mag})`,
    `Runes per cast: ${runes}`,
    `Casts in your bag: ${have}`,
    `Max hit: ${sp.max + st.mdmg}${st.mdmg ? ` (${sp.max} +${st.mdmg} from gear)` : ''}`,
    `Range: ${SPELL_RANGE} tiles · one cast a second`,
    `XP: ${MAGIC_XP_PER_DAMAGE} Magic per damage`];
  if (st.macc) lines.push(`Your gear: +${st.macc} magic accuracy`);
  if (SPELL_NOTE[id]) lines.push(SPELL_NOTE[id]);
  lines.push(mag < sp.level ? 'Locked' : spell === id ? 'Picked: click to put it away' : 'Click to set it as your attack');
  return lines;
}
const SPELL_NOTE = { frost_bolt: 'Burns the Cinder Wyrm for extra damage.', ember_burst: 'Fire barely hurts the Cinder Wyrm.' };

// On a touch screen, hints say "tap" and "hold" instead of "click" and "right-click"
const tapWords = (s) => (document.body.classList.contains('touch') ? s.replace(/\s*\([Ss]hift\+click[^)]*\)/g, '').replace(/[Ss]hift\+click[^.;,]*[.;,]? ?/g, '').replace(/[Rr]ight-click/g, 'Hold').replace(/\bClick/g, 'Tap').replace(/\bclick/g, 'tap').replace(/press Enter to chat/g, 'tap the chat bar to talk') : s);
// A floating tooltip for spells and gear: lines of text, the first one the title
const tip = document.createElement('div');
tip.id = 'tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
document.body.append(tip);
function showTip(lines, x, y, above) {
  clearTimeout(tipHideAt);
  tip.replaceChildren();
  lines.forEach((l, i) => {
    const d = document.createElement('div');
    if (Array.isArray(l)) { d.className = 'tl'; const a = document.createElement('span'); a.textContent = l[0]; const b = document.createElement('b'); b.textContent = l[1]; if (l[2]) b.className = l[2]; d.append(a, b); }
    else { d.textContent = tapWords(l); if (i === 0) d.className = 'tt'; }
    tip.append(d);
  });
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  if (above) {   // touch: above the finger, so the finger doesn't hide it
    tip.style.left = Math.max(8, Math.min(x - r.width / 2, innerWidth - r.width - 8)) + 'px';
    tip.style.top = (y - r.height - 28 >= 8 ? y - r.height - 28 : Math.min(y + 28, innerHeight - r.height - 8)) + 'px';
    return;
  }
  tip.style.left = Math.max(8, Math.min(x - r.width - 14, innerWidth - r.width - 8)) + 'px';
  tip.style.top = Math.max(8, Math.min(y + 12, innerHeight - r.height - 8)) + 'px';
}
let tipHideAt = 0;
function hideTip() { tip.hidden = true; }
function tipOn(el, lines) {
  el._tip = lines;   // a long-press on a touch screen shows it too
  const at = (x, y) => {
    const L = lines();
    if (!L) { hideTip(); return; }
    const touched = performance.now() - lastTouch < 800;   // a tap: show it above the finger for a moment
    showTip(L, x, y, touched);
    if (touched) tipHideAt = setTimeout(hideTip, 2500);
  };
  el.addEventListener('mouseenter', (e) => at(e.clientX, e.clientY));
  el.addEventListener('mousemove', (e) => at(e.clientX, e.clientY));
  el.addEventListener('mouseleave', hideTip);
  el.addEventListener('focus', () => { const r = el.getBoundingClientRect(); at(r.left, r.bottom); });
  el.addEventListener('blur', hideTip);
}

function renderSkills() {
  const ul = $('skills');
  ul.replaceChildren();
  let total = 0;
  for (const [key, name] of SKILLS) {
    const x = xp[key] || 0, lvl = levelFor(x);
    total += lvl;
    const li = document.createElement('li');
    const next = lvl < MAX_LEVEL ? XP_TABLE[lvl + 1] : null;
    const frac = next ? (x - XP_TABLE[lvl]) / (next - XP_TABLE[lvl]) : 1;
    // Stage 8 mastery: past level 30 the bar fills toward the next star (every 50,000 XP)
    const stars = masteryStars(x);
    const starFrac = next ? frac : ((x - XP_TABLE[MAX_LEVEL]) % MASTERY_STAR_XP) / MASTERY_STAR_XP;
    li.title = next ? `${fmt(x)} XP. Next level at ${fmt(next)} XP (${fmt(next - x)} to go).`
      : `${fmt(x)} XP. Mastered: title "${MASTERY_TITLES[key]}". ${stars} mastery star${stars === 1 ? '' : 's'}; the next in ${fmt(MASTERY_STAR_XP - ((x - XP_TABLE[MAX_LEVEL]) % MASTERY_STAR_XP))} XP.`;
    li.innerHTML = `<span></span><b></b><i><em></em></i>`;
    li.children[0].textContent = name + (stars ? ' ' + '★'.repeat(Math.min(stars, 5)) + (stars > 5 ? stars : '') : '');
    li.children[1].textContent = `${lvl}`;
    li.querySelector('em').style.width = Math.round((next ? frac : starFrac) * 100) + '%';
    if (lvl === MAX_LEVEL) li.classList.add('max');
    ul.append(li);
  }
  $('total-level').textContent = `Combat level ${combatLevel(xp)} · Total level ${total} · ${fmt(SKILLS.reduce((t, [k]) => t + (xp[k] || 0), 0))} XP`;
  $('total-level').title = 'Combat level comes from Defense, Health, your best of Offense, Ranged and Magic, and Summoning. Aggressive monsters leave you alone once it is more than 8 above theirs.';
  renderTitlePick();
  renderSpells();
}

// Stage 8: pick a title to show over your name (bought at the Hearth Board, or earned at level 30)
function renderTitlePick() {
  let sel = $('title-pick');
  if (!sel) {
    const lab = document.createElement('label');
    lab.id = 'title-row';
    lab.textContent = 'Title ';
    sel = document.createElement('select');
    sel.id = 'title-pick';
    sel.addEventListener('change', () => send({ t: 'cosmetic', kind: 'title', id: sel.value || null }));
    lab.append(sel);
    $('total-level').after(lab);
  }
  const have = [...(hearth?.owned || []).filter((id) => COSMETICS[id].kind === 'title'),
    ...SKILLS.filter(([k]) => levelFor(xp[k] || 0) >= MAX_LEVEL).map(([k]) => 'm_' + k)];
  sel.replaceChildren(new Option(have.length ? 'None' : 'None yet', ''));
  for (const id of have) sel.append(new Option(titleName(id), id));
  sel.value = hearth?.title && have.includes(hearth.title) ? hearth.title : '';
  sel.disabled = !have.length;
  $('title-row').title = 'Buy titles at the Hearth Board, or earn one by reaching level 30 in a skill.';
}

// Quests
function renderQuests() {
  const box = $('quests');
  box.replaceChildren();
  renderJobs(box);
  renderFresh(box);
  renderCinder(box);
  renderFletch(box);
  renderPyreQuest(box);
  renderWyrmQuest(box);
}
function questHead(box, name) {
  const h = document.createElement('h3');
  h.textContent = name;
  const state = document.createElement('p');
  state.className = 'qstate';
  box.append(h, state);
  return state;
}
function questList(box, rows) {
  const ul = document.createElement('ul');
  for (const [label, done] of rows) {
    const li = document.createElement('li');
    li.textContent = label;
    if (done) li.classList.add('done');
    ul.append(li);
  }
  box.append(ul);
}
function renderFletch(box) {
  const q = quests.fletch, Q = QUEST_FLETCH;
  const state = questHead(box, Q.name);
  if (!q) { state.textContent = 'Not started. Talk to Fletcher Rowan in the Oakwild clearing.'; return; }
  if (q.stage === 2) { state.textContent = "Complete! Rowan's fletchery is open to you."; state.classList.add('done'); return; }
  state.textContent = 'In progress: wear the bow, then report to Fletcher Rowan.';
  const hides = countItem(bag, 'boar_hide');
  questList(box, [
    [`Bring down boars with arrows (${Math.min(q.kills, Q.kills)}/${Q.kills})`, q.kills >= Q.kills],
    [`Boar hides (${Math.min(hides, 2)}/2 in your bag)`, hides >= 2],
  ]);
}
// Stage 7: Embers of the Wyrm (server/wyrm.js runs it)
function renderWyrmQuest(box) {
  const q = quests.wyrm, Q = QUEST_WYRM;
  const state = questHead(box, Q.name);
  if (!q) { state.textContent = 'Not started. Talk to Captain Isolde Brack by the south pier in Port Saltmere.'; return; }
  if (q.stage >= 5) { state.textContent = 'Complete! The crater door opens for you, and the wyrm wakes again every few minutes.'; state.classList.add('done'); return; }
  const tips = {
    1: 'In progress: Lady Vane, a noble in the Saltmere plaza, carries the old map (Thieving 18).',
    2: 'In progress: smith a frost-iron ward at an anvil: 2 frost-iron bars and 10 frost runes (Smithing 15, Runecrafting 18).',
    3: 'In progress: find the three seals in the Ashen Reach, then use them on the crater door.',
    4: 'In progress: the crater is open. Slay the Cinder Wyrm (bring friends, frost spells, and the ward in your bag).',
  };
  state.textContent = tips[q.stage] || '';
  const sealName = { seal_drake: 'from a drake', seal_demon: 'from a fire demon', seal_chest: 'from a locked ruin chest' };
  questList(box, [
    ['Get the old map', q.stage >= 2],
    ['Smith a frost-iron ward', q.stage >= 3],
    ...(q.stage === 3 ? Q.seals.map((id) => [`${ITEMS[id].name} (${sealName[id]})`, countItem(bag, id) > 0]) : []),
    ['Open the crater door with the three seals', q.stage >= 4],
    ['Slay the Cinder Wyrm', false],
  ]);
}
function renderPyreQuest(box) {
  const q = quests.pyre, Q = QUEST_PYRE;
  const state = questHead(box, Q.name);
  if (!q) { state.textContent = 'Not started. Talk to Pyrekeeper Odran at the pyres in the Emberwall.'; return; }
  if (q.stage === 2) { state.textContent = 'Complete! Feed the pyres whenever you want a blessing.'; state.classList.add('done'); return; }
  const all = Object.entries(Q.need).every(([id, n]) => (q[id] || 0) >= n);
  state.textContent = all ? 'All done. Go back to Pyrekeeper Odran.' : 'In progress: offer logs on either pyre.';
  questList(box, Object.entries(Q.need).map(([id, n]) => [`Offer ${ITEMS[id].name.toLowerCase()} (${Math.min(q[id] || 0, n)}/${n})`, (q[id] || 0) >= n]));
}

// Stage 8: today's Hearth Board jobs, at the top of the Quests tab
function renderJobs(box) {
  const h = document.createElement('h3');
  h.textContent = 'Hearth Board jobs';
  const state = document.createElement('p');
  state.className = 'qstate';
  box.append(h, state);
  if (!hearth || !hearth.jobs.length) { state.textContent = 'Read the Hearth Board in the Hearthvale town square for today\'s jobs.'; return; }
  const left = hearth.jobs.filter((j) => !j.paid).length;
  state.textContent = left ? `${left} to do. ${hearth.tokens} Hearth tokens saved. ${resetText()}` : `All done for today! ${hearth.tokens} Hearth tokens saved. ${resetText()}`;
  if (!left) state.classList.add('done');
  const ul = document.createElement('ul');
  for (const j of hearth.jobs) {
    const li = document.createElement('li');
    li.textContent = `${j.text} (${j.have}/${j.n})`;
    if (j.paid) li.classList.add('done');
    ul.append(li);
  }
  box.append(ul);
}
function resetText() {
  if (!hearth || !hearth.ends) return '';
  const mins = Math.max(0, Math.round((hearth.ends - Date.now()) / 60000));
  return `New jobs in ${mins >= 60 ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min.`;
}

// Stage 8: the Hearth Board window: jobs, then the cosmetics you can buy with tokens
function boardWin() {
  let box = $('boardwin');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'boardwin'; box.hidden = true;
  box.innerHTML = '<header><h2>Hearth Board</h2><button type="button" id="board-close" aria-label="Close board">&times;</button></header>'
    + '<ul id="board-jobs"></ul><h3 id="board-tokens"></h3><ul id="board-shop"></ul>'
    + '<footer>Jobs pay as soon as they are done. Finish all three for bonus tokens.</footer>';
  stage.append(box);
  $('board-close').addEventListener('click', () => { send({ t: 'boardClose' }); closeBoardWindow(); });
  return box;
}
function renderBoard() {
  if (!boardOpen || !hearth) return;
  const box = boardWin();
  box.hidden = false;
  const jobs = $('board-jobs');
  jobs.replaceChildren();
  for (const j of hearth.jobs) {
    const li = document.createElement('li');
    if (j.paid) li.className = 'done';
    const b = document.createElement('b'); b.textContent = j.text;
    const bar = document.createElement('i'); const em = document.createElement('em');
    em.style.width = Math.round((j.have / j.n) * 100) + '%'; bar.append(em);
    const s = document.createElement('small');
    s.textContent = j.paid ? 'Done and paid' : `${j.have}/${j.n} · pays ${j.coins} coins and ${j.tokens} token${j.tokens > 1 ? 's' : ''}`;
    li.append(b, bar, s);
    jobs.append(li);
  }
  $('board-tokens').textContent = `Hearth tokens: ${hearth.tokens}. ${resetText()}`;
  const shopUl = $('board-shop');
  shopUl.replaceChildren();
  const field = { dye: 'dye', title: 'title', follower: 'fol' };
  for (const [id, C] of Object.entries(COSMETICS)) {
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'sw ' + C.kind;
    if (C.col) sw.style.background = `linear-gradient(135deg, ${C.col[2]}, ${C.col[1]} 55%, ${C.col[0]})`;
    if (C.kind === 'title') sw.textContent = '“”';
    if (C.kind === 'follower') sw.textContent = '♥';
    const info = document.createElement('div');
    const b = document.createElement('b'); b.textContent = C.name;
    const sm = document.createElement('small');
    sm.textContent = `${C.kind === 'dye' ? 'Dyes helmet and armour, not unique drops' : C.kind === 'title' ? 'Title' : 'Follower'} · ${C.cost} tokens`;
    info.append(b, sm);
    const bt = document.createElement('button'); bt.type = 'button';
    const owned = hearth.owned.includes(id), on = hearth[field[C.kind]] === id;
    if (!owned) {
      bt.textContent = 'Buy'; bt.disabled = hearth.tokens < C.cost;
      bt.addEventListener('click', () => send({ t: 'boardBuy', id }));
    } else {
      bt.textContent = on ? 'Take off' : 'Wear';
      bt.addEventListener('click', () => send({ t: 'cosmetic', kind: C.kind, id: on ? null : id }));
    }
    li.append(sw, info, bt);
    shopUl.append(li);
  }
}
function closeBoardWindow() {
  boardOpen = false;
  const box = $('boardwin');
  if (box) box.hidden = true;
}

// The Ranks tab: everyone's levels, sorted by one skill, total level or total XP. Click a name to see their skills.
function rankLevel(r, key) { return key === 'total' ? totalLevel(r.xp) : key === 'totalxp' ? rankXp(r, 'total') : levelFor(r.xp[key] || 0); }
function rankXp(r, key) { return key === 'total' || key === 'totalxp' ? SKILLS.reduce((t, [k]) => t + (r.xp[k] || 0), 0) : r.xp[key] || 0; }
function renderRanks() {
  const sel = $('rank-skill');
  if (!sel.options.length) {
    for (const [k, name] of [['total', 'Total level'], ['totalxp', 'Total XP'], ...SKILLS]) sel.append(new Option(name, k));
    sel.addEventListener('change', () => { rankSkill = sel.value; renderRanks(); });
  }
  const ol = $('ranks');
  ol.replaceChildren();
  const list = [...ranks].sort((a, b) => rankLevel(b, rankSkill) - rankLevel(a, rankSkill) || rankXp(b, rankSkill) - rankXp(a, rankSkill) || a.name.localeCompare(b.name));
  const myName = players.get(me)?.name;
  list.slice(0, 50).forEach((r, i) => {
    const li = document.createElement('li');
    li.innerHTML = '<i></i><span></span><b></b>';
    li.children[0].textContent = `${i + 1}.`;
    li.children[1].textContent = r.name;
    li.children[2].textContent = rankSkill === 'totalxp' ? fmt(rankLevel(r, rankSkill)) : String(rankLevel(r, rankSkill));
    li.title = `${fmt(rankXp(r, rankSkill))} XP. Click to see ${r.name}'s skills.`;
    if (r.name === myName) li.classList.add('me');
    if (r.name === rankPick) li.classList.add('on');
    li.addEventListener('click', () => { rankPick = rankPick === r.name ? null : r.name; renderRanks(); });
    ol.append(li);
  });
  const card = $('rank-card');
  card.replaceChildren();
  const r = ranks.find((x) => x.name === rankPick);
  if (!r) { card.hidden = true; return; }
  card.hidden = false;
  const h = document.createElement('h3');
  h.textContent = `${r.name}: total level ${totalLevel(r.xp)}`;
  const ul = document.createElement('ul');
  for (const [k, name] of SKILLS) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><b></b>';
    li.children[0].textContent = name;
    const st = masteryStars(r.xp[k] || 0);
    li.children[1].textContent = String(levelFor(r.xp[k] || 0)) + (st ? ' ' + '★'.repeat(Math.min(st, 5)) + (st > 5 ? st : '') : '');
    ul.append(li);
  }
  card.append(h, ul);
}
function renderCinder(box) {
  const q = quests.cinder;
  const h = document.createElement('h3');
  h.textContent = QUEST_CINDER.name;
  const state = document.createElement('p');
  state.className = 'qstate';
  box.append(h, state);
  if (!q) { state.textContent = 'Not started. Talk to Lamplighter Hask in Port Saltmere.'; return; }
  if (q.stage === 2) { state.textContent = 'Complete! The cinder door in the Emberwall opens for you.'; state.classList.add('done'); return; }
  state.textContent = 'In progress: bring these to Lamplighter Hask.';
  const ul = document.createElement('ul');
  for (const [id, n] of Object.entries(QUEST_CINDER.need)) {
    const have = countItem(bag, id);
    const li = document.createElement('li');
    li.textContent = `${ITEMS[id].name} (${Math.min(have, n)}/${n} in your bag)`;
    if (have >= n) li.classList.add('done');
    ul.append(li);
  }
  box.append(ul);
}
function renderFresh(box) {
  const q = quests.fresh;
  const h = document.createElement('h3');
  h.textContent = QUEST_FRESH.name;
  const state = document.createElement('p');
  state.className = 'qstate';
  box.append(h, state);
  if (!q) {
    state.textContent = 'Not started. Talk to Elder Maren in the town square.';
    return;
  }
  if (q.stage === 2) {
    state.textContent = 'Complete! Reward: 25 coins and XP in Woodcutting, Fishing and Cooking.';
    state.classList.add('done');
    return;
  }
  state.textContent = freshDone(q) ? 'All done. Go back to Elder Maren for your reward.' : 'In progress';
  const ul = document.createElement('ul');
  for (const [label, done] of [
    [`Chop logs (${Math.min(q.logs, 3)}/3)`, q.logs >= 3],
    [`Catch fish at Mirren Pond (${Math.min(q.fish, 3)}/3)`, q.fish >= 3],
    [`Cook fish at the range by the cook house (${Math.min(q.cooked, 3)}/3)`, q.cooked >= 3],
    ['Store something in the bank', q.banked],
  ]) {
    const li = document.createElement('li');
    li.textContent = label;
    if (done) li.classList.add('done');
    ul.append(li);
  }
  box.append(ul);
}
renderBag(); renderSkills(); renderQuests();

function renderOnline() {
  const ul = $('online');
  ul.replaceChildren();
  // Stage 8: your party first, with health and where each member is
  let box = $('partybox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'partybox';
    ul.before(box);
  }
  box.replaceChildren();
  box.hidden = !party.length;
  if (party.length) {
    const h = document.createElement('h3');
    h.textContent = `Party (${party.length}/4)`;
    const leave = document.createElement('button');
    leave.type = 'button'; leave.textContent = 'Leave';
    leave.addEventListener('click', () => send({ t: 'partyLeave' }));
    h.append(leave);
    box.append(h);
    for (const m of party) {
      const d = document.createElement('div');
      d.className = 'pm' + (m.id == null ? ' away' : '');
      const n = document.createElement('b');
      n.textContent = m.name + (m.acct === partyLeader ? ' ★' : '');
      const z = document.createElement('span');
      z.className = 'zone';
      z.textContent = m.id == null ? 'logged out' : ZONES[m.zone] || '';
      d.append(n, z);
      if (m.id != null) {
        const bar = document.createElement('i');
        const em = document.createElement('em');
        em.style.width = Math.round((m.hp / m.max) * 100) + '%';
        bar.title = `Health ${m.hp} / ${m.max}`;
        bar.append(em);
        d.append(bar);
      }
      box.append(d);
    }
    const tip = document.createElement('p');
    tip.className = 'soon';
    tip.textContent = 'Type /p before a chat line to talk to the party.';
    box.append(tip);
  }
  const list = [...roster].sort((a, b) => a.name.localeCompare(b.name));
  for (const p of list) {
    const li = document.createElement('li');
    li.textContent = p.name + (p.id === me ? ' (you)' : '') + ' ';
    const z = document.createElement('span'); z.className = 'zone'; z.textContent = ZONES[p.zone] || '';
    li.append(z);
    ul.append(li);
  }
  $('count').textContent = String(list.length);
}

// Clicking the tab that is already open minimizes the panel down to just the tab names;
// clicking any tab (or keys 1-7, a shop or the bank) opens it again.
let panelMin = localStorage.getItem('hv-panel-min') === '1';
function setPanelMin(min) {
  panelMin = min;
  localStorage.setItem('hv-panel-min', min ? '1' : '0');
  $('panel').classList.toggle('min', min);
}
setPanelMin(panelMin);
function showTab(name) {
  setPanel(true);
  setPanelMin(false);
  if (name === 'ranks') send({ t: 'ranks' });
  for (const b of document.querySelectorAll('.tabrow button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t.id === 'tab-' + name);
}
for (const b of document.querySelectorAll('.tabrow button')) {
  b.addEventListener('click', () => {
    if (b.classList.contains('on') && !panelMin) { setPanelMin(true); hideTip(); return; }   // the open tab: minimize
    showTab(b.dataset.tab);
  });
  const img = document.createElement('img'); img.src = uiIcon('tab:' + b.dataset.tab); img.alt = ''; img.className = 'tabico';
  b.prepend(img);
}
// The side panel can be closed so the right side of the map is easy to click. Opening any tab
// (keys 1-6, a shop or the bank) brings it back; B or the bag button toggles it.
// On a phone the panel is a drawer that starts shut (remembered apart from the desktop setting).
const panelKey = () => (COMPACT.matches ? 'hv-panel-m' : 'hv-panel');
let panelOpen = localStorage.getItem(panelKey()) === 'open' || (!COMPACT.matches && localStorage.getItem('hv-panel') !== 'closed');
function setPanel(open) {
  panelOpen = open;
  localStorage.setItem(panelKey(), open ? 'open' : 'closed');
  $('panel').hidden = !open;
  $('app').classList.toggle('panel-open', open);
  if (!$('panel-x')) {   // the drawer's close button (shown on phones only)
    const x = document.createElement('button');
    x.type = 'button'; x.id = 'panel-x'; x.textContent = '×';
    x.title = 'Close'; x.setAttribute('aria-label', 'Close the panel');
    x.addEventListener('click', () => { setPanel(false); view.focus(); });
    $('tabs').append(x);
  }
  let b = $('panelbtn');
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.id = 'panelbtn';
    b.textContent = '\u{1F392}';
    b.addEventListener('click', () => { setPanel(!panelOpen); view.focus(); });
    cornerAdd(b, 1);   // the bottom-right corner, with the sound and log-out buttons
  }
  b.classList.toggle('off', !open);
  b.title = open ? 'Hide the side panel (B)' : 'Show the side panel (B)';
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(open));
}
setPanel(panelOpen);

// ---------- input ----------
let cam = { x: 0, y: 0 };
// The thing to use on a tile. The altars and the laboratory stand taller than their tiles, so the one above counts too.
function thingAt(tx, ty) {
  const o = objectAt(map, tx, ty), tall = o ? null : objectAt(map, tx, ty + 1);
  return o || (tall?.kind === 'altar' || tall?.kind === 'obelisk' ? tall : null);
}
function tileUnder(e) {
  const r = view.getBoundingClientRect();
  const tx = Math.floor(((e.clientX - r.left) / zoom + cam.x) / TILE);
  const ty = Math.floor(((e.clientY - r.top) / zoom + cam.y) / TILE);
  const wx = (e.clientX - r.left) / zoom + cam.x, wy = (e.clientY - r.top) / zoom + cam.y;   // world pixels
  return { tx, ty, wx, wy, sx: e.clientX - r.left, sy: e.clientY - r.top, ok: tx >= 0 && ty >= 0 && tx < W && ty < H };
}
view.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || me === null || touchEcho(e)) return;
  const { tx, ty, wx, wy, ok } = tileUnder(e);
  if (!ok) return;
  const foe = fightablePlayer(wx, wy);   // stage 7: in a PvP area or a duel, clicking a player attacks them
  if (foe) { send({ t: 'attackP', id: foe.id }); clickMark = { x: tx * TILE + 8, y: ty * TILE + 8, t0: performance.now(), act: true }; return; }
  const mob = mobAt(wx, wy), grave = graveAt(tx, ty);
  const obj = mob || grave ? null : thingAt(tx, ty);
  if (mob) send({ t: 'attack', id: mob.id });
  else if (grave) send({ t: 'grave', id: grave.id });
  else if (obj) send({ t: 'act', x: tx, y: Math.max(ty, obj.y) });
  else send({ t: 'move', x: tx, y: ty });
  clickMark = { x: tx * TILE + 8, y: ty * TILE + 8, t0: performance.now(), act: !!(obj || mob || grave) };
});
// The hover label is worked out every frame, since the camera moves under a still mouse.
let mouse = null;
view.addEventListener('mousemove', (e) => { mouse = { clientX: e.clientX, clientY: e.clientY }; });
view.addEventListener('mouseleave', () => { mouse = null; });
// The monster under the mouse: anywhere on its body counts, wherever it is mid-hop,
// so moving targets are easy to click. The closest wins.
function mobAt(wx, wy) {
  const now = performance.now();
  let best = null, bestD = 13;
  for (const mb of mobs.values()) {
    if (mb.dying) continue;
    const [rx, ry] = renderPos(mb, now);
    const d = Math.max(Math.abs(rx * TILE + 8 - wx), Math.abs(ry * TILE + 8 - wy));
    if (d < bestD) { best = mb; bestD = d; }
  }
  return best;
}
// The player under the mouse, the same way as monsters
function playerAt(wx, wy) {
  const now = performance.now();
  let best = null, bestD = 11;
  for (const p of players.values()) {
    const [rx, ry] = renderPos(p, now);
    const d = Math.max(Math.abs(rx * TILE + 8 - wx), Math.abs(ry * TILE + 2 - wy));
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}
function graveAt(tx, ty) {
  for (const g of graves.values()) if (g.x === tx && g.y === ty) return g;
  return null;
}
// ---------- stage 7: PvP, death piles and duels ----------
let pvpOn = false;         // standing in the Ashen Reach or the lair
let duelFoe = null;        // the other duellist's id while in a duel
const PVP_LABEL = Object.assign(document.createElement('div'), { id: 'pvp-hud' });
PVP_LABEL.style.cssText = 'position:absolute;top:8px;left:50%;transform:translateX(-50%);padding:3px 12px;border-radius:3px;'
  + 'background:rgba(120,20,16,0.85);border:2px solid #e0503a;color:#ffe0c8;font-weight:800;font-size:15px;letter-spacing:1px;pointer-events:none;z-index:5;display:none';
stage.append(PVP_LABEL);
function renderPvpHud() {
  PVP_LABEL.textContent = duelFoe != null ? `DUEL vs ${players.get(duelFoe)?.name || '?'}` : 'PvP ZONE: players can attack you';
  PVP_LABEL.style.display = pvpOn || duelFoe != null ? 'block' : 'none';
}
// The other player under the mouse, when you're somewhere you can fight them
function fightablePlayer(wx, wy) {
  if (!pvpOn && duelFoe == null) return null;
  if (mobAt(wx, wy)) return null;
  const pl = playerAt(wx, wy);
  if (!pl || pl.id === me) return null;
  return duelFoe == null || pl.id === duelFoe ? pl : null;
}
// Right-click a player: Attack in a PvP area or a duel, Challenge in Port Saltmere
view.addEventListener('contextmenu', (e) => {
  if (me === null) return;
  const { wx, wy, ok } = tileUnder(e);
  const pl = ok && !mobAt(wx, wy) ? playerAt(wx, wy) : null;
  if (!pl || pl.id === me) return;
  const opts = [['Inspect ' + pl.name, () => send({ t: 'inspect', id: pl.id })]];
  if (fightablePlayer(wx, wy) && !inParty(pl.id)) opts.push(['Attack ' + pl.name, () => send({ t: 'attackP', id: pl.id })]);
  else if (zone === 'saltmere' && duelFoe == null) opts.push(['Challenge ' + pl.name + ' to a duel', () => send({ t: 'duel', id: pl.id })]);
  if (!inParty(pl.id) && (!party.length || players.get(me) && party.find((m) => m.id === me)?.acct === partyLeader)) {
    opts.push(['Invite ' + pl.name + ' to your party', () => send({ t: 'partyInvite', id: pl.id })]);
  }
  menu.replaceChildren();
  const title = document.createElement('div'); title.className = 'mt'; title.textContent = `${pl.name} (combat ${pl.cb ?? '?'}, total level ${pl.tl ?? '?'})`;
  menu.append(title);
  for (const [label, fn] of opts) {
    const b = document.createElement('button'); b.textContent = label;
    b.addEventListener('click', () => { fn(); closeMenu(); });
    menu.append(b);
  }
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
});
// Inspect a player: their worn gear, what it adds up to, health and every skill
const STAT_NAME = [['acc', 'Accuracy'], ['str', 'Strength'], ['def', 'Defence'], ['racc', 'Ranged accuracy'], ['rstr', 'Ranged strength'], ['macc', 'Magic accuracy'], ['mdmg', 'Magic damage'], ['sneak', 'Stealth'], ['gather', 'Gathering']];
function renderInspect(m) {
  let box = $('inspectwin');
  if (!box) {
    box = document.createElement('div');
    box.id = 'inspectwin'; box.setAttribute('role', 'dialog');
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { box.hidden = true; view.focus(); } });
    $('stage').append(box);
  }
  box.replaceChildren();
  const head = document.createElement('header');
  const h = document.createElement('h2');
  const title = m.cos?.title ? titleName(m.cos.title) : '';
  h.textContent = title ? `${m.name}, ${title}` : m.name;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '\u00d7'; x.title = 'Close'; x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', () => { box.hidden = true; view.focus(); });
  head.append(h, x);
  const sub = document.createElement('p');
  sub.textContent = `Combat level ${combatLevel(m.xp)} · Total level ${totalLevel(m.xp)} · ${m.maxHp} health`;
  // Worn gear, slot by slot
  const g = document.createElement('div'); g.className = 'igear';
  for (const s of GEAR_SLOTS) {
    const id = m.gear?.[s], d = document.createElement('div');
    d.className = 'slot' + (id ? ' full' : '');
    d.title = id ? ITEMS[id].name : `${GEAR_LABEL[s]}: nothing worn`;
    if (id) { const img = document.createElement('img'); img.src = itemIcon(id); img.alt = ITEMS[id].name; d.append(img); }
    else { const em = document.createElement('em'); em.textContent = GEAR_LABEL[s]; d.append(em); }
    g.append(d);
  }
  const worn = GEAR_SLOTS.filter((s) => m.gear?.[s]).map((s) => ITEMS[m.gear[s]].name);
  const wl = document.createElement('p'); wl.className = 'iworn';
  wl.textContent = worn.length ? 'Wearing: ' + worn.join(', ') + '.' : 'Wearing nothing special.';
  // Bonuses from that gear
  const st = gearStats(m.gear), bon = document.createElement('ul'); bon.className = 'istats';
  for (const [k, name] of STAT_NAME) if (st[k]) { const li = document.createElement('li'); li.innerHTML = '<span></span><b></b>'; li.children[0].textContent = name; li.children[1].textContent = '+' + st[k]; bon.append(li); }
  if (!bon.children.length) { const li = document.createElement('li'); li.textContent = 'No gear bonuses.'; bon.append(li); }
  // Skills
  const sk = document.createElement('ul'); sk.className = 'iskills';
  for (const [k, name] of SKILLS) {
    const li = document.createElement('li'); li.innerHTML = '<span></span><b></b>';
    const stars = masteryStars(m.xp[k] || 0);
    li.children[0].textContent = name;
    li.children[1].textContent = String(levelFor(m.xp[k] || 0)) + (stars ? ' ' + '\u2605'.repeat(Math.min(stars, 5)) : '');
    sk.append(li);
  }
  const h3a = document.createElement('h3'); h3a.textContent = 'Gear bonuses';
  const h3b = document.createElement('h3'); h3b.textContent = 'Skills';
  box.append(head, sub, g, wl, h3a, bon, h3b, sk);
  box.hidden = false;
  x.focus();
}
// A question from someone else (a party invitation), with a button per answer; it goes away after 30 seconds
let askBox = null;
function showAsk(text, answers) {
  if (askBox) askBox.remove();
  const box = askBox = document.createElement('div');
  box.className = 'askbox';
  const t = document.createElement('div'); t.textContent = text;
  box.append(t);
  for (const [label, msg] of answers) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.addEventListener('click', () => { send(msg); box.remove(); if (askBox === box) askBox = null; view.focus(); });
    box.append(b);
  }
  stage.append(box);
  setTimeout(() => { box.remove(); if (askBox === box) askBox = null; }, 30000);
}
// Someone challenged you: Accept or Decline (it runs out after 30 seconds)
let duelBox = null;
function showDuelAsk(id, who) {
  if (duelBox) duelBox.remove();
  const box = duelBox = document.createElement('div');
  box.id = 'duelbox';
  box.style.cssText = 'position:absolute;top:44px;left:50%;transform:translateX(-50%);z-index:6;padding:8px 12px;text-align:center;'
    + 'background:#2a221c;border:2px solid #d8aa2a;border-radius:3px;box-shadow:0 8px 20px rgba(0,0,0,0.5);color:#f4ecd0;font-size:15px';
  const t = document.createElement('div'); t.textContent = `${who} challenges you to a duel. Nothing is lost.`; t.style.marginBottom = '6px';
  box.append(t);
  const btn = (label, msg) => {
    const b = document.createElement('button'); b.textContent = label; b.style.margin = '0 4px';
    b.addEventListener('click', () => { send(msg); box.remove(); if (duelBox === box) duelBox = null; view.focus(); });
    box.append(b);
  };
  btn('Accept', { t: 'duelAccept', id });
  btn('Decline', { t: 'duelNo', id });
  stage.append(box);
  setTimeout(() => { box.remove(); if (duelBox === box) duelBox = null; }, 30000);
}

function updateHover() {
  if (!mouse) { hover = null; return; }
  const { tx, ty, wx, wy, sx, sy, ok } = tileUnder(mouse);
  const mob = ok ? mobAt(wx, wy) : null, grave = ok && !mob ? graveAt(tx, ty) : null;
  const pl = ok && !mob && !grave ? playerAt(wx, wy) : null;
  const myName = players.get(me)?.name;
  const M = mob && MONSTERS[mob.type];
  const calm = M && M.aggro && (calmIn(mob.type, zone) || ignoresYou(M, combatLevel(xp))) ? ', leaves you be' : '';
  const obj = mob ? { verb: 'Attack', name: `${M.name} (level ${M.level}${calm})`, mob: true }
    : pl ? { verb: pl.id !== me && fightablePlayer(wx, wy) ? 'Attack' : '', name: `${pl.name}${pl.id === me ? ' (you)' : ''}: combat ${pl.cb ?? '?'}, total level ${pl.tl ?? '?'}`, player: true }
    : grave ? { verb: grave.owner === myName ? 'Pick up' : grave.open ? 'Loot' : 'Look at', name: grave.owner === myName ? 'your things' : `${grave.owner}'s things${grave.pile && !grave.open ? ' (theirs for now)' : ''}` }
    : ok ? thingAt(tx, ty) : null;
  hover = obj ? { obj, sx, sy } : null;
}
view.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('keydown', (e) => {
  const typing = document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (e.key === 'Escape' && typing) { document.activeElement.blur(); view.focus(); return; }
  if (typing || me === null) return;
  if (e.key === 'Escape') {
    closeMenu();
    closeWorldMap();
    if ($('inspectwin')) $('inspectwin').hidden = true;
    if (bank) { send({ t: 'closeBank' }); closeBankWindow(); }
    if (station) { send({ t: 'closeMake' }); closeMakeWindow(); }
    if (shop) { send({ t: 'closeShop' }); closeShopWindow(); }
    if (market) { send({ t: 'marketClose' }); closeMarketWindow(); }
    if (boardOpen) { send({ t: 'boardClose' }); closeBoardWindow(); }
  }
  else if (e.key === 'Enter') { e.preventDefault(); if (!chatOpen) setChat(true); if (COMPACT.matches) setPanel(false); $('msg').focus(); }
  else if (e.key === '1') showTab('online');
  else if (e.key === '2') showTab('inv');
  else if (e.key === '3') showTab('skills');
  else if (e.key === '4') showTab('quests');
  else if (e.key === '5') showTab('spells');
  else if (e.key === '6') showTab('ranks');
  else if (e.key === '7') showTab('beasts');
  else if (e.key === 'b' || e.key === 'B') setPanel(!panelOpen);
  else if (e.key === 'm' || e.key === 'M') openWorldMap();
});

// ---------- touch: phones and tablets ----------
// A tap is a click. Holding a finger still for a moment is the right-click: it opens the bag, gear
// and player menus, or shows the tooltip (or title) of whatever is under the finger.
const LONG_PRESS_MS = 450;
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
let press = null;          // the finger that is down: { x, y, t, timer }, null once it moves or lifts
let swallow = false;       // a long-press just fired: eat the click the browser may send when it lifts
// The mouse events a browser makes up after a real tap (the tap itself is handled on pointerup)
function touchEcho(e) { return e.isTrusted && performance.now() - lastTouch < 800; }
function longPress(t, x, y) {
  swallow = true;
  navigator.vibrate?.(12);
  const wasOpen = !menu.hidden;
  t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
  if (!menu.hidden && !wasOpen) {   // a menu opened: add what the tooltip would say
    const src = t.closest?.('.slot');
    const L = src?._tip?.();
    if (L && L.length > 1 && !menu.querySelector('.mstats')) {
      const box = document.createElement('div'); box.className = 'mstats';
      for (const l of L.slice(1)) {
        const d = document.createElement('div');
        if (Array.isArray(l)) { const a = document.createElement('span'); a.textContent = l[0]; const b = document.createElement('b'); b.textContent = l[1]; if (l[2]) b.className = l[2]; d.append(a, b); }
        else { d.className = 'mnote'; d.textContent = tapWords(l); }
        box.append(d);
      }
      menu.children[0].after(box);
    }
    return;
  }
  for (let el = t; el && el !== document.body; el = el.parentElement) {
    if (el._tip) { const L = el._tip(); if (L) showTip(L, x, y, true); return; }
    if (el.title) { showTip([el.title], x, y, true); return; }
    if (el.getAttribute?.('aria-label') && el.matches('button')) { showTip([el.getAttribute('aria-label')], x, y, true); return; }
  }
  if (t === view) { const m = mouse = { clientX: x, clientY: y }; setTimeout(() => { if (mouse === m) mouse = null; }, 2500); }   // name what is there
}
document.addEventListener('pointerdown', (e) => {
  swallow = false;
  if (e.pointerType !== 'touch') return;
  if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); touchWords(); }
  lastTouch = performance.now();
  if (!menu.hidden && !menu.contains(e.target)) closeMenu();
  if (!tip.hidden) hideTip();
  clearTimeout(press?.timer);
  const t = e.target, x = e.clientX, y = e.clientY;
  press = { x, y, t, timer: setTimeout(() => { press = null; longPress(t, x, y); }, LONG_PRESS_MS) };
}, true);
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) { clearTimeout(press.timer); press = null; }
}, true);
document.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  lastTouch = performance.now();
  const tap = press;
  if (tap) { clearTimeout(tap.timer); press = null; }
  if (!tap || tap.t !== e.target) return;
  // A tap on the world or the minimap: handled here, at once, instead of by the made-up mouse events
  if (e.target === view || e.target === minicv) {
    e.target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, button: 0 }));
    if (e.target === view) {   // show what you tapped for a moment
      mouse = { clientX: e.clientX, clientY: e.clientY };
      const m = mouse; setTimeout(() => { if (mouse === m) mouse = null; }, 1200);
    }
  } else if (e.target.closest('.help')) showTip([e.target.closest('.help').title], e.clientX, e.clientY, true);
}, true);
document.addEventListener('pointercancel', (e) => { if (e.pointerType === 'touch' && press) { clearTimeout(press.timer); press = null; } }, true);
// The browser's own long-press menu, and the click a long-press may leave behind
document.addEventListener('contextmenu', (e) => {
  if (e.isTrusted && (press || swallow || performance.now() - lastTouch < 800)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
for (const type of ['click', 'mousedown', 'mouseup']) {
  document.addEventListener(type, (e) => { if (swallow && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
document.addEventListener('gesturestart', (e) => e.preventDefault());   // no pinch zoom on iPhones
// The on-screen keyboard: keep the game the size of what is left visible, so the chat sits above it
const vv = window.visualViewport;
function fitViewport() {
  if (!vv) return;
  document.documentElement.style.setProperty('--app-h', Math.round(vv.height) + 'px');
  document.documentElement.style.setProperty('--app-top', Math.round(vv.offsetTop) + 'px');
}
vv?.addEventListener('resize', fitViewport);
vv?.addEventListener('scroll', fitViewport);
fitViewport();
// Words that say "click" and "Enter" read better as "tap" on a touch screen
function touchWords() {
  if (!document.body.classList.contains('touch')) return;
  $('msg').placeholder = 'Tap to chat (/p for party)';
  for (const el of document.querySelectorAll('#bank-empty, #shopwin footer, #market-hint, #spell-hint')) {
    for (const n of el.childNodes) if (n.nodeType === 3) n.textContent = tapWords(n.textContent);
  }
  document.querySelector('#orbs .help').title = 'Tap to walk, use things or attack. Tap gear to wear it, food to eat it. Drag bag items to move them. Hold a finger on a bag item, a player or anything else for more. '
    + 'The bag button (bottom right) opens your bag and tabs; tap the minimap to walk there, or the map button for the world map.';
}
touchWords();

// ---------- sizing ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  dpr = window.devicePixelRatio || 1;
  zoom = Math.max(2, Math.min(4, Math.round(Math.min(w / 400, h / 250))));
  vw = Math.ceil(w / zoom); vh = Math.ceil(h / zoom);
  view.width = vw * RES; view.height = vh * RES;
  view.style.width = vw * zoom + 'px'; view.style.height = vh * zoom + 'px';
  over.width = Math.round(w * dpr); over.height = Math.round(h * dpr);
  over.style.width = w + 'px'; over.style.height = h + 'px';
  ctx.imageSmoothingEnabled = false;
}
new ResizeObserver(resize).observe(stage);
resize();

// ---------- minimap and world map ----------
let miniAt = 0;
const minicv = $('minicv'), minig = minicv.getContext('2d');
function paintMinimap(now) {
  const a = areas[zone];
  if (!a) return;
  const mine = players.get(me);
  const pos = (p) => { const [x, y] = renderPos(p, now); return { id: p.id, x, y }; };
  drawMinimap(minig, a.mini, {
    m: map, now, me: mine ? pos(mine) : null,
    mobs: [...mobs.values()].filter((mb) => !mb.dead).map((mb) => ({ type: mb.type, ...pos(mb) })),
    players: [...players.values()].filter((p) => p.id !== me).map(pos),
    view: { x: cam.x / TILE, y: cam.y / TILE, w: vw / TILE, h: vh / TILE },
  });
}
// Click the minimap to walk there
minicv.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || me === null || touchEcho(e)) return;
  e.preventDefault(); e.stopPropagation();
  const r = minicv.getBoundingClientRect();
  const tx = Math.floor((e.clientX - r.left) / r.width * W), ty = Math.floor((e.clientY - r.top) / r.height * H);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
  send({ t: 'move', x: tx, y: ty });
  clickMark = { x: tx * TILE + 8, y: ty * TILE + 8, t0: performance.now(), act: false };
  view.focus();
});
function openWorldMap() {
  const mine = players.get(me);
  toggleWorldMap(zone, { you: mine ? { x: mine.x, y: mine.y } : null, onClose: () => view.focus() });
}
$('mapbtn').innerHTML = ICON_MAP;
$('mapbtn').addEventListener('click', (e) => { e.stopPropagation(); openWorldMap(); });

// ---------- drawing ----------
function renderPos(p, now) {
  const k = p.t0 ? Math.min(1, (now - p.t0) / tickMs) : 1;
  return [p.fx + (p.x - p.fx) * k, p.fy + (p.y - p.fy) * k, k < 1];
}

function frame(now) {
  requestAnimationFrame(frame);
  const mine = players.get(me);
  if (mine) {
    const [rx, ry] = renderPos(mine, now);
    cam.x = rx * TILE + 8 - vw / 2;
    cam.y = ry * TILE + 8 - vh / 2;
  } else {
    cam.x = map.spawn.x * TILE - vw / 2 + Math.sin(now / 4000) * 60;
    cam.y = map.spawn.y * TILE - vh / 2;
  }
  const mw = W * TILE, mh = H * TILE;
  cam.x = vw >= mw ? (mw - vw) / 2 : Math.max(0, Math.min(mw - vw, cam.x));
  cam.y = vh >= mh ? (mh - vh) / 2 : Math.max(0, Math.min(mh - vh, cam.y));
  cam.x = Math.round(cam.x); cam.y = Math.round(cam.y);
  updateHover();
  if (now - miniAt > 90) { miniAt = now; paintMinimap(now); }

  ctx.setTransform(RES, 0, 0, RES, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = ({ copperdeep: '#1a1412', frostspire: '#1a1412', emberwall: '#1a1412', saltmere: '#1f5090', deeps1: '#0c0e14', deeps2: '#0c0e14', deeps3: '#0c0e14' })[zone] || '#1a3a1a';
  ctx.fillRect(0, 0, vw, vh);
  ctx.drawImage(ground, -cam.x, -cam.y);

  // Glints on the lake
  for (const [x, y, ph] of glints) {
    const sx = x - cam.x, sy = y - cam.y;
    if (sx < -2 || sy < -2 || sx > vw + 2 || sy > vh + 2) continue;
    const s = Math.sin(now / 500 + ph);
    if (s > 0.7) {
      ctx.fillStyle = s > 0.93 ? '#f0f8ff' : '#a8d4f4';
      ctx.fillRect(sx - 1, sy, 3, 1);
    }
  }

  // Fishing spots: rings spreading on the water, and now and then a fish jumps
  for (const s of scene.spots) {
    if (downTrees.has(s.key)) continue;   // fished out for now: calm water
    const sx = s.x - cam.x, sy = s.y - cam.y;
    if (sx < -12 || sy < -12 || sx > vw + 12 || sy > vh + 12) continue;
    if (R.drawSpot) { R.drawSpot(ctx, s, sx, sy, now); continue; }   // sprite overhaul (public/art-nodes.js)
    // Dark shapes of fish circling under the surface
    for (let k = 0; k < 2; k++) {
      const ang = now / (900 + k * 300) + s.ph + k * 3;
      ctx.fillStyle = 'rgba(8,24,48,0.55)';
      ctx.fillRect(Math.round(sx + Math.cos(ang) * 3) - 2, Math.round(sy + Math.sin(ang) * 1.5), 4, 1);
    }
    for (let k = 0; k < 3; k++) {
      const a = ((now / 1500 + s.ph + k / 3) % 1);
      const r = 1.5 + a * 7;
      ctx.fillStyle = `rgba(235,248,255,${0.95 * (1 - a)})`;
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        ctx.fillRect(Math.round(sx + Math.cos(ang) * r), Math.round(sy + Math.sin(ang) * r * 0.45), 1, 1);
      }
    }
    // Bubbles
    if ((now / 250 + s.ph) % 3 < 1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(sx + Math.sin(now / 170 + s.ph) * 2), sy - 1, 1, 1); }
    const j = (now / 1000 + s.ph * 3) % 5;
    if (j < 0.5) {
      const k = j / 0.5;
      ctx.fillStyle = '#c0ccd6';
      ctx.fillRect(Math.round(sx - 4 + k * 8), Math.round(sy - Math.sin(k * Math.PI) * 7), 2, 1);
    }
  }

  // Click marker
  if (clickMark) {
    const age = (now - clickMark.t0) / 400;
    if (age > 1) clickMark = null;
    else {
      const r = Math.round(4 - age * 3), x = clickMark.x - cam.x, y = clickMark.y - cam.y;
      ctx.fillStyle = clickMark.act ? '#ff5a4a' : '#ffe066';
      for (let i = -r; i <= r; i++) { ctx.fillRect(x + i, y + i, 1, 1); ctx.fillRect(x + i, y - i, 1, 1); }
    }
  }

  // The summoning laboratory throws bigger sparks while someone is at work there
  const lab = scene.sprites.find((s) => s.lab);
  if (lab) lab.busy = [...players.values()].some((p) => p.doing?.a === 'make' && p.doing.x === lab.lab.x && p.doing.y === lab.lab.y);
  // Everything that stands up, sorted so nearer things cover farther ones
  const items = [];
  for (const s of scene.sprites) {
    if (s.x - cam.x > vw || s.y - cam.y > vh || s.x + s.img.width - cam.x < 0 || s.y + s.img.height - cam.y < 0) continue;
    if (s.key && downTrees.has(s.key)) items.push({ ...s.stump, sortY: s.sortY });
    else items.push(s);
  }
  for (const g of graves.values()) {
    const img = g.pile ? pileSprite(!!g.open) : graveSprite();
    items.push({ img, x: g.x * TILE + 8 - 7, y: g.y * TILE + 15 - 13, sortY: g.y * TILE + 8 });
  }
  for (const mb of mobs.values()) {
    const [rx, ry, moving] = renderPos(mb, now);
    const bx = Math.round(rx * TILE + 8), by = Math.round(ry * TILE + 14);
    items.push({ mob: mb, bx, by, moving, sortY: by + 0.4 });
  }
  const drawnPlayers = [];
  for (const p of players.values()) {
    const [rx, ry, moving] = renderPos(p, now);
    const fr = moving ? 1 + (Math.floor(now / 110) % 2) : 0;
    const bx = Math.round(rx * TILE + 8), by = Math.round(ry * TILE + 14);
    items.push({ player: p, bx, by, fr, sortY: by + 0.5 });
    if (p.pet) {
      const side = p.face < 0 ? 1 : -1;
      items.push({ pet: p, bx: bx + side * 11, by: by - 1, sortY: by - 0.5 });
    }
    // Stage 8: a cosmetic follower trots behind (on the other side when a summoned creature is out)
    if (p.cos?.fol && R.followerSprite) {
      const side = (p.face < 0 ? 1 : -1) * (p.pet ? -1 : 1);
      const lag = moving ? Math.sin(now / 90) : 0;
      items.push({ img: R.followerSprite(p.cos.fol, moving ? Math.floor(now / 160) % 2 : 0), x: bx + side * 12 - 5 + lag, y: by - 9 - (p.cos.fol === 'fol_moth' ? 6 + Math.sin(now / 200) * 2 : 0), sortY: by - 0.6 });
    }
    drawnPlayers.push({ p, bx, by });
  }
  items.sort((a, b) => a.sortY - b.sortY);
  for (const it of items) {
    if (it.mob) { drawMob(it, now); continue; }
    if (it.pet) { drawPet(it, now); continue; }
    if (it.player) {
      const { bx, by, fr, player } = it;
      ctx.fillStyle = 'rgba(10,20,10,0.35)';
      ctx.beginPath(); ctx.ellipse(bx - cam.x, by - cam.y, 6, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      // The hero faces the way it last walked (player.dir): front, back or side view
      const img = heroSprite(player.look, fr, player.gear || {}, player.cos?.dye || null, undefined, player.dir || 'down');
      const v = img.view === 'old' ? { mirror: player.face < 0, f: player.face < 0 ? -1 : 1 } : viewOf(player.dir);
      const iw = img.hd ? img.width / 2 : img.width, ih = img.hd ? img.height / 2 : img.height;
      const dx = bx - cam.x - iw / 2, dy = by - cam.y - ih;
      if (v.mirror) {
        ctx.save(); ctx.translate(dx + iw, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, iw, ih); ctx.restore();
      } else ctx.drawImage(img, dx, dy, iw, ih);
      // Held weapons and tools (public/held.js), in the hero's weapon hand for this view
      const hand = img.hand ? { x: (v.mirror ? -img.hand.x : img.hand.x) * v.f, y: img.hand.y, f: v.f } : null;
      if (player.swingT && now - player.swingT < 350) HELD.drawSwing(ctx, player, bx - cam.x, by - cam.y, now, hand);
      else if (player.doing && fr === 0) HELD.drawTool(ctx, player, bx - cam.x, by - cam.y, now, cam, hand);
      else if (BOWS[player.gear?.weapon] && !player.doing) HELD.drawBow(ctx, player, bx - cam.x, by - cam.y, false, hand);
      else if (player.gear?.weapon && !player.doing) HELD.drawSword(ctx, player, bx - cam.x, by - cam.y, hand);
      const pm = player.id === me ? { hp: stats.hp, max: stats.maxHp } : player.hitT && now - player.hitT < 8000 ? { hp: player.hp, max: player.max } : null;
      if (pm && pm.hp < pm.max) hpBar(bx - cam.x, by - cam.y - HERO_TOP - 3, pm.hp, pm.max);
      if (player.id === me) {
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(bx - cam.x - 1, by - cam.y - HERO_TOP - 1, 3, 1);
        ctx.fillRect(bx - cam.x, by - cam.y - HERO_TOP, 1, 1);
      }
    } else {
      blit(it.img, it.x - cam.x, it.y - cam.y);
      if (it.anim) it.anim(ctx, it.x - cam.x, it.y - cam.y, now);
    }
  }

  // Forge smoke
  for (const c of scene.chimneys) {
    if (rnd(Math.floor(now / 90) + c.x) > 0.6) smoke.push({ x: c.x + (Math.random() - 0.5) * 4, y: c.y, t0: now });
  }
  smoke = smoke.filter((s) => now - s.t0 < 2400);
  for (const s of smoke) {
    const a = (now - s.t0) / 2400;
    ctx.fillStyle = `rgba(${200 - a * 60},${200 - a * 60},${210 - a * 60},${0.55 * (1 - a)})`;
    const sz = 2 + Math.floor(a * 3);
    ctx.fillRect(Math.round(s.x + Math.sin(a * 6 + s.t0) * 3 + a * 10 - cam.x), Math.round(s.y - a * 26 - cam.y), sz, sz);
  }

  // Firelight from the furnace, crucible and hot anvil
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of scene.lights) {
    const x = l.x - cam.x, y = l.y - cam.y;
    if (x < -l.r || y < -l.r || x > vw + l.r || y > vh + l.r) continue;
    const f = 0.85 + Math.sin(now / 90 + l.x) * 0.06 + Math.sin(now / 37 + l.y) * 0.05;
    const g = ctx.createRadialGradient(x, y, 1, x, y, l.r * f);
    if (l.col === 'teal') {   // stage 8: glowcaps in the Deeps
      g.addColorStop(0, 'rgba(80,220,200,0.30)');
      g.addColorStop(0.5, 'rgba(50,170,180,0.11)');
      g.addColorStop(1, 'rgba(40,120,160,0)');
    } else {
      g.addColorStop(0, 'rgba(255,140,50,0.32)');
      g.addColorStop(0.5, 'rgba(255,100,30,0.12)');
      g.addColorStop(1, 'rgba(255,80,20,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
  }
  ctx.restore();

  drawAmbience(now);   // butterflies, leaves, gulls, snow, embers, spores...

  // The Gloam Warden's pulses: a dark ring spreading out from it
  for (let i = pulses.length - 1; i >= 0; i--) {
    const pl = pulses[i], a = (now - pl.t0) / 600;
    if (a > 1) { pulses.splice(i, 1); continue; }
    ctx.strokeStyle = `rgba(110,230,210,${0.7 * (1 - a)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(pl.x - cam.x, pl.y - cam.y, pl.r * a + 4, (pl.r * a + 4) * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Soft darkening at the edges, deeper down in the quarry, and darkest of all in the Deeps
  const deep = zone === 'copperdeep';
  const deeper = zone.startsWith('deeps');
  const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * (deeper ? 0.18 : deep ? 0.35 : 0.45), vw / 2, vh / 2, Math.max(vw, vh) * (deeper ? 0.6 : 0.75));
  vg.addColorStop(0, 'rgba(20,10,40,0)');
  vg.addColorStop(1, deeper ? 'rgba(4,6,14,0.82)' : deep ? 'rgba(14,8,20,0.55)' : 'rgba(20,10,40,0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);

  drawOverlay(now, drawnPlayers);
}

// The tool in a working player's hands: a swinging axe, a rod with its line in the water, or a pan over the fire.
// Metal colours for each tool tier: crude stone, then copper.
// A summoned creature trots beside its owner and lunges when it attacks.
function drawPet(it, now) {
  const p = it.pet;
  const img = petSprite(p.pet, Math.floor(now / 200) % 2);
  const lunge = p.petSwingT && now - p.petSwingT < 220 ? (p.face < 0 ? -3 : 3) : 0;
  const bob = p.pet === 'wisp' || p.pet === 'sprite' || p.pet === 'imp' ? Math.round(Math.sin(now / 250) * 1.5) - 3 : 0;
  const x = it.bx - cam.x + lunge, y = it.by - cam.y;
  ctx.fillStyle = 'rgba(10,20,10,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y, img.width / 3, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  const dx = Math.round(x - img.width / 2), dy = Math.round(y - img.height + 1 + bob);
  if (p.face > 0) { ctx.save(); ctx.translate(dx + img.width, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
  else ctx.drawImage(img, dx, dy);
}

function hpBar(x, y, hp, max) {
  const w = 16, f = Math.max(0, Math.round((hp / max) * w));
  ctx.fillStyle = '#1a0a0a'; ctx.fillRect(Math.round(x - w / 2) - 1, y - 1, w + 2, 4);
  ctx.fillStyle = '#c8282a'; ctx.fillRect(Math.round(x - w / 2), y, w, 2);
  ctx.fillStyle = '#4ad04a'; ctx.fillRect(Math.round(x - w / 2), y, f, 2);
}

function drawMob(it, now) {
  const { mob, bx, by } = it;
  const x = bx - cam.x, y = by - cam.y;
  const lunge = mob.swingT && now - mob.swingT < 200 ? mob.face * 2 : 0;
  let img, hop = 0;
  const MD = MONSTERS[mob.type] || {};
  if (MD.family === 'slime') {
    const t = (now + mob.ph) / (MD.boss ? 260 : 160);
    const f = it.moving || Math.floor(t) % 6 === 0 ? Math.floor(t) % 2 : 0;
    img = mob.type === 'slime' ? MONSTER_SPRITE.slime(f) : R.slimeSpriteFor(mob.type, f, mob.f);
    if (it.moving) hop = f ? 0 : 2;
    if (MD.el === 'air') hop += 2 + Math.round(Math.sin((now + mob.ph) / 260) * 1.5);   // air slimes float
  } else {
    const fn = MONSTER_SPRITE[mob.type] || MONSTER_SPRITE.spider;
    img = fn(it.moving ? Math.floor(now / 110) % 2 : Math.floor((now + mob.ph) / 600) % 2);
    if (mob.type === 'ice_spirit') hop = 2 + Math.round(Math.sin((now + mob.ph) / 300) * 1.5);
  }
  if (mob.dying) ctx.globalAlpha = Math.max(0, 1 - (now - mob.dying) / 500);
  ctx.fillStyle = 'rgba(10,20,10,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, img.width / 2.6, 2, 0, 0, Math.PI * 2); ctx.fill();
  const dx = Math.round(x - img.width / 2 + lunge), dy = Math.round(y - img.height + 1 - hop);
  if (mob.face > 0) { ctx.save(); ctx.translate(dx + img.width, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
  else ctx.drawImage(img, dx, dy);
  if (MD.gold || MD.boss) {   // the golden slime gleams, the Overlord shimmers
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 + 0.14 * Math.sin(now / 200); ctx.drawImage(img, dx, dy);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = mob.dying ? Math.max(0, 1 - (now - mob.dying) / 500) : 1;
  }
  if (mob.hitT && now - mob.hitT < 120) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(img, dx, dy); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha = 1;
  if (!mob.dying && mob.hp < mob.max) hpBar(x, Math.round(y - img.height - 4), mob.hp, mob.max);
}

// An attack: the sword (or a fist) thrust toward whatever you're fighting.
// A bow: held upright at the side, or raised and drawn toward the target when shooting
// Names, signs and chat bubbles, drawn sharp at full screen resolution.
// Same fonts as the side panel: clear Nunito for reading, the pixel font only for big titles.
const UI = 'Nunito, "Segoe UI", system-ui, sans-serif', TITLE = '"Pixelify Sans", Nunito, system-ui, sans-serif';
const F = (weight, size, family = UI) => `${weight} ${size}px ${family}`;
function drawOverlay(now, drawn) {
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, over.width, over.height);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.textAlign = 'center';
  octx.textBaseline = 'bottom';
  octx.lineJoin = 'round';
  const S = (x, y) => [(x - cam.x) * zoom, (y - cam.y) * zoom];

  octx.font = F(800, 14);
  for (const s of scene.signs) {
    const [x, y] = S(s.x, s.y);
    if (x < -80 || y < -20 || x > over.width / dpr + 80 || y > over.height / dpr + 20) continue;
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(20,12,8,0.9)'; octx.strokeText(s.label, x, y);
    octx.fillStyle = '#e8d4a8'; octx.fillText(s.label, x, y);
  }

  for (const { p, bx, by } of drawn) {
    const [x, y] = S(bx, by - HERO_TOP - 4);
    octx.font = F(800, 15);
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,6,14,0.95)'; octx.strokeText(p.name, x, y);
    octx.fillStyle = p.id === me ? '#ffe066' : inParty(p.id) ? '#8ff0a8' : '#ffffff'; octx.fillText(p.name, x, y);
    const tt = titleName(p.cos?.title);   // stage 8: a title over the name
    if (tt) {
      octx.font = F(700, 12);
      octx.lineWidth = 3; octx.strokeText(tt, x, y - 15);
      octx.fillStyle = '#e8c878'; octx.fillText(tt, x, y - 15);
    }
    if (p.bubble && now < p.bubble.until) drawBubble(p.bubble.text, x, y - 16);
  }

  // Stage 8: party members in this area but off screen get a small green arrow at the edge, pointing to them
  const sw = over.width / dpr, sh = over.height / dpr;
  for (const m of party) {
    if (m.id == null || m.id === me || m.zone !== zone) continue;
    const pl = players.get(m.id);
    const [px, py] = S((pl ? pl.x : m.x) * TILE + 8, (pl ? pl.y : m.y) * TILE + 8);
    if (px >= 0 && py >= 0 && px <= sw && py <= sh) continue;
    const cx = sw / 2, cy = sh / 2, dx = px - cx, dy = py - cy;
    const k = Math.min((sw / 2 - 28) / Math.abs(dx || 1), (sh / 2 - 28) / Math.abs(dy || 1));
    const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx);
    octx.save();
    octx.translate(ax, ay); octx.rotate(ang);
    octx.fillStyle = '#8ff0a8'; octx.strokeStyle = 'rgba(10,6,14,0.9)'; octx.lineWidth = 2;
    octx.beginPath(); octx.moveTo(12, 0); octx.lineTo(-6, -8); octx.lineTo(-6, 8); octx.closePath(); octx.stroke(); octx.fill();
    octx.restore();
    octx.font = F(800, 13);
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,6,14,0.95)'; octx.strokeText(m.name, ax, ay - 10);
    octx.fillStyle = '#8ff0a8'; octx.fillText(m.name, ax, ay - 10);
  }

  // Elder Maren's marker: ! when she has a quest for you, ? when you can hand it in
  if (elder && me !== null) {
    const q = quests.fresh;
    const mark = !q ? '!' : freshDone(q) ? '?' : '';
    if (mark) {
      const [x, y] = S(elder.x * TILE + 8, elder.y * TILE - 12 + Math.sin(now / 250) * 1.5);
      octx.font = F(800, 28, TITLE);
      octx.lineWidth = 4; octx.strokeStyle = '#3a2408'; octx.strokeText(mark, x, y);
      octx.fillStyle = '#ffd84a'; octx.fillText(mark, x, y);
    }
    const [nx, ny] = S(elder.x * TILE + 8, elder.y * TILE - 6);
    octx.font = F(800, 14);
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,6,14,0.9)'; octx.strokeText('Elder Maren', nx, ny + 30);
    octx.fillStyle = '#c8a8f0'; octx.fillText('Elder Maren', nx, ny + 30);
  }

  // XP and level-up text rising from your character
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i], a = (now - f.t0) / (f.gold ? 2600 : 1400);
    if (a > 1) { floaters.splice(i, 1); continue; }
    const [x, y] = S(f.x, f.y - a * 18);
    octx.font = f.gold ? F(800, 20) : F(800, 16);
    octx.globalAlpha = Math.min(1, 2 - a * 2);
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,6,14,0.95)'; octx.strokeText(f.text, x, y);
    octx.fillStyle = f.col || (f.gold ? '#ffd84a' : '#a8f0a0'); octx.fillText(f.text, x, y);
    octx.globalAlpha = 1;
  }

  for (const b of npcBubbles) {
    if (now < b.until) { const [x, y] = S(b.x, b.y); drawBubble(b.text, x, y); }
  }

  // Spells in flight: a glowing ball with a short trail
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i], a = (now - b.t0) / 250;
    if (a > 1) { bolts.splice(i, 1); continue; }
    if (b.arrow) {   // an arrow: a thin shaft with a bright tip
      const [x, y] = S(b.x0 + (b.x1 - b.x0) * a, b.y0 + (b.y1 - b.y0) * a);
      const d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1, ux = (b.x1 - b.x0) / d, uy = (b.y1 - b.y0) / d;
      octx.lineWidth = zoom * 0.8; octx.strokeStyle = '#e8d8b0';
      octx.beginPath(); octx.moveTo(x - ux * 7 * zoom, y - uy * 7 * zoom); octx.lineTo(x, y); octx.stroke();
      octx.fillStyle = b.col; octx.beginPath(); octx.arc(x, y, zoom * 0.9, 0, Math.PI * 2); octx.fill();
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const t = Math.max(0, a - k * 0.08);
      const [x, y] = S(b.x0 + (b.x1 - b.x0) * t, b.y0 + (b.y1 - b.y0) * t);
      octx.globalAlpha = 1 - k * 0.25;
      octx.fillStyle = k ? b.col : '#ffffff';
      octx.beginPath(); octx.arc(x, y, (k ? 5 - k : 3) * zoom / 2, 0, Math.PI * 2); octx.fill();
    }
    octx.globalAlpha = 1;
  }

  // Damage numbers: red for a hit, blue for a miss, gold for a special attack
  for (let i = splats.length - 1; i >= 0; i--) {
    const sp = splats[i], a = (now - sp.t0) / 900;
    if (a > 1) { splats.splice(i, 1); continue; }
    const [x, y] = S(sp.x, sp.y - a * 8);
    const r = sp.spec ? 15 : 12;
    octx.globalAlpha = a > 0.75 ? (1 - a) / 0.25 : 1;
    octx.fillStyle = sp.spec ? '#d89a10' : sp.dmg ? '#b81e22' : '#2a5ab0';
    octx.strokeStyle = 'rgba(10,6,14,0.95)'; octx.lineWidth = 2;
    octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill(); octx.stroke();
    octx.font = F(800, sp.spec ? 17 : 15);
    octx.textBaseline = 'middle';
    octx.fillStyle = '#ffffff'; octx.fillText(String(sp.dmg), x, y + 1);
    octx.textBaseline = 'bottom';
    octx.globalAlpha = 1;
  }

  // The area's name when you walk into it
  if (banner) {
    const a = (now - banner.t0) / (banner.red ? 4000 : 2800);
    if (a > 1) banner = null;
    else {
      const w = over.width / dpr;
      octx.globalAlpha = a < 0.15 ? a / 0.15 : a > 0.7 ? (1 - a) / 0.3 : 1;
      octx.font = F(600, 36, TITLE);
      octx.lineWidth = 5; octx.strokeStyle = 'rgba(14,8,6,0.95)'; octx.strokeText(banner.text, w / 2, 70);
      octx.fillStyle = banner.red ? '#ff6a5a' : '#ffd84a'; octx.fillText(banner.text, w / 2, 70);
      octx.globalAlpha = 1;
    }
  }

  // Hover label, like "Talk to Banker" or "Use Anvil"
  view.style.cursor = hover && !hover.obj.player ? 'pointer' : 'default';
  if (hover && me !== null) {
    octx.font = F(700, 16);
    octx.textAlign = 'left';
    const verb = hover.obj.verb ? hover.obj.verb + ' ' : '', name = hover.obj.name;
    const x = hover.sx + 14, y = hover.sy + 4;
    const w1 = octx.measureText(verb).width, w2 = octx.measureText(name).width;
    octx.fillStyle = 'rgba(20,14,10,0.85)';
    octx.fillRect(x - 6, y - 18, w1 + w2 + 12, 22);
    octx.fillStyle = '#ffffff'; octx.fillText(verb, x, y);
    octx.fillStyle = '#ffd84a'; octx.fillText(name, x + w1, y);
    octx.textAlign = 'center';
  }
}

function wrap(text, max) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? line + ' ' + w : w;
    if (octx.measureText(tryLine).width > max && line) { lines.push(line); line = w; }
    else line = tryLine;
  }
  if (line) lines.push(line);
  return lines.slice(0, 7);
}

function drawBubble(text, x, y) {
  octx.font = F(700, 16);
  const lines = wrap(text, 250);
  const lh = 19;
  const w = Math.min(272, Math.max(...lines.map((l) => octx.measureText(l).width)) + 16);
  const h = lines.length * lh + 8;
  const left = x - w / 2, top = y - h;
  octx.fillStyle = 'rgba(250,244,226,0.96)';
  octx.strokeStyle = '#3a2a1a';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.roundRect(left, top, w, h, 4);
  octx.fill(); octx.stroke();
  octx.beginPath();
  octx.moveTo(x - 5, top + h); octx.lineTo(x, top + h + 6); octx.lineTo(x + 5, top + h);
  octx.fill();
  octx.fillStyle = '#2a1a10';
  lines.forEach((l, i) => octx.fillText(l, x, top + 4 + (i + 1) * lh));
}

requestAnimationFrame(frame);
$('name').focus();

// ---------- ambience: what drifts through the air of each area ----------
// Drawn over the world, under names and the vignette. Every particle is a fixed function of time and
// its index, laid out on a tile that repeats across the map, so nothing needs storing and nothing jumps.
const AMBIENCE = {
  hearthvale: { flies: 8, motes: 10, ducks: 2 },
  oakwild: { leaves: 18, fireflies: 16, beams: 3, tint: 'rgba(20,60,20,0.07)' },
  saltmere: { gulls: 4, motes: 6, tint: 'rgba(120,180,230,0.04)' },
  copperdeep: { dust: 28, tint: 'rgba(80,50,20,0.06)' },
  emberwall: { embers: 12, ash: 20, tint: 'rgba(120,50,20,0.05)' },
  frostspire: { snow: 70, tint: 'rgba(170,200,255,0.09)' },
  ashen: { ash: 40, embers: 24, tint: 'rgba(130,30,10,0.12)' },
  lair: { embers: 36, tint: 'rgba(150,30,0,0.14)' },
  deeps: { spores: 24, drips: 5 },
  gelmire: { spores: 14, flies: 6, motes: 8, tint: 'rgba(110,60,170,0.05)' },   // glistening marsh air
  howlwood: { snow: 24, leaves: 6, tint: 'rgba(30,50,80,0.11)' },              // cold dark pines
};
function drawAmbience(now) {
  const A = AMBIENCE[zone.startsWith('deeps') ? 'deeps' : zone];
  if (!A) return;
  const t = now / 1000, PAD = 24, SW = vw + PAD * 2, SH = vh + PAD * 2;
  const wrap = (v, n) => ((v % n) + n) % n;
  const R1 = (i, s) => rnd(i * 13.37 + s * 7.77);
  // where particle i is: a random start, a steady drift, anchored to the world (par 1) or nearer the eye (> 1)
  const at = (i, s, vx, vy, par = 1) => [wrap(R1(i, s) * SW + vx * t - cam.x * par, SW) - PAD, wrap(R1(i, s + 1) * SH + vy * t - cam.y * par, SH) - PAD];
  if (A.tint) { ctx.fillStyle = A.tint; ctx.fillRect(0, 0, vw, vh); }
  // Soft shafts of sunlight through the canopy
  if (A.beams) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < A.beams; i++) {
      const x = wrap(R1(i, 1) * SW - cam.x * 0.4, SW) - PAD, a = 0.035 + Math.sin(t * 0.4 + i * 2) * 0.02;
      ctx.fillStyle = `rgba(255,240,170,${a})`;
      ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x + 26, -10); ctx.lineTo(x + 26 + vh * 0.5, vh + 10); ctx.lineTo(x + vh * 0.5, vh + 10); ctx.fill();
    }
    ctx.restore();
  }
  // Butterflies flutter over the fields
  for (let i = 0; i < (A.flies || 0); i++) {
    let [x, y] = at(i, 2, 6 + R1(i, 3) * 6, -2);
    x += Math.sin(t * 1.3 + i * 4) * 10; y += Math.sin(t * 2.1 + i) * 6 + Math.sin(t * 9 + i) * 1.2;
    const col = ['#ffd84a', '#ffffff', '#ff9ad0', '#9ad0ff'][i % 4], open = Math.sin(t * 22 + i * 3) > 0;
    ctx.fillStyle = 'rgba(10,20,10,0.18)'; ctx.fillRect(Math.round(x), Math.round(y + 12), 2, 1);
    ctx.fillStyle = col;
    if (open) { ctx.fillRect(Math.round(x) - 2, Math.round(y) - 1, 2, 2); ctx.fillRect(Math.round(x) + 1, Math.round(y) - 1, 2, 2); }
    else ctx.fillRect(Math.round(x) - 1, Math.round(y) - 2, 1, 2), ctx.fillRect(Math.round(x) + 1, Math.round(y) - 2, 1, 2);
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 2);
  }
  // Specks of pollen or sea spray, catching the light
  for (let i = 0; i < (A.motes || 0); i++) {
    const [x, y] = at(i, 5, 4, -3);
    const a = Math.max(0, Math.sin(t * 1.7 + i * 2.3));
    ctx.fillStyle = `rgba(255,250,210,${0.55 * a})`; ctx.fillRect(Math.round(x + Math.sin(t + i) * 4), Math.round(y), 1, 1);
  }
  // Ducks paddle round the west end of Mirren Pond, leaving a little wake
  for (let k = 0; k < (A.ducks || 0); k++) {
    const a = t * 0.12 + k * Math.PI * 0.9, dir = Math.sin(a) > 0 ? -1 : 1;   // which way it is swimming
    const x = (19.2 + Math.cos(a) * 3.2) * TILE - cam.x, y = (32.3 + Math.sin(a) * 1.1) * TILE - cam.y + Math.sin(t * 2 + k) * 0.4;
    if (x < -10 || y < -10 || x > vw + 10 || y > vh + 10) continue;
    ctx.fillStyle = 'rgba(220,240,255,0.5)';
    for (let w = 1; w <= 3; w++) { ctx.fillRect(Math.round(x - dir * (4 + w * 2)), Math.round(y + 1 - w * 0.6), 1, 1); ctx.fillRect(Math.round(x - dir * (4 + w * 2)), Math.round(y + 2 + w * 0.6), 1, 1); }
    const bx = Math.round(x), by = Math.round(y);
    ctx.fillStyle = k ? '#8a6a4a' : '#f4f0e4'; ctx.fillRect(bx - 3, by - 2, 7, 3);
    ctx.fillStyle = k ? '#6a4e34' : '#d8d2c0'; ctx.fillRect(bx - 3, by, 7, 1);
    ctx.fillStyle = k ? '#7a5a3a' : '#2a6a3a'; ctx.fillRect(bx + dir * 3 - (dir < 0 ? 1 : 0), by - 5, 2, 3);   // head
    ctx.fillStyle = '#ffa030'; ctx.fillRect(bx + dir * 5 - (dir < 0 ? 1 : 0), by - 4, 1, 1);   // beak
    ctx.fillStyle = '#101010'; ctx.fillRect(bx + dir * 3 + (dir > 0 ? 1 : -1) - (dir < 0 ? 0 : 0), by - 4, 1, 1);
  }
  // Leaves drifting down through the trees
  for (let i = 0; i < (A.leaves || 0); i++) {
    let [x, y] = at(i, 7, 3, 9);
    x += Math.sin(t * 1.4 + i * 1.7) * 8;
    const flip = Math.sin(t * 3 + i) > 0;
    ctx.fillStyle = ['#c8762a', '#8aa030', '#d8a03a', '#6a8a2a'][i % 4];
    ctx.fillRect(Math.round(x), Math.round(y), flip ? 2 : 1, flip ? 1 : 2);
  }
  // Fireflies blinking in the shade
  if (A.fireflies) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < A.fireflies; i++) {
      let [x, y] = at(i, 11, 0, 0);
      x += Math.sin(t * 0.5 + i * 2) * 14; y += Math.cos(t * 0.37 + i) * 9;
      const a = Math.max(0, Math.sin(t * 1.3 + i * 2.7)) ** 2;
      if (a < 0.05) continue;
      ctx.fillStyle = `rgba(200,255,120,${0.18 * a})`; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      ctx.fillStyle = `rgba(240,255,170,${0.9 * a})`; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.restore();
  }
  // Gulls wheeling over the harbour, their shadows sliding over the ground below
  for (let i = 0; i < (A.gulls || 0); i++) {
    const dir = i % 2 ? 1 : -1;
    let [x, y] = at(i, 13, 26 * dir, 0, 1);
    y += Math.sin(t * 0.8 + i * 2) * 10;
    const up = Math.sin(t * 7 + i * 2) > 0 ? -1 : 1, X = Math.round(x), Y = Math.round(y);
    ctx.fillStyle = 'rgba(10,20,30,0.16)'; ctx.fillRect(X - 3, Y + 34, 7, 1);
    ctx.fillStyle = '#f4f4f0';
    ctx.fillRect(X - 1, Y, 3, 1);
    ctx.fillRect(X - 3, Y + up, 2, 1); ctx.fillRect(X + 2, Y + up, 2, 1);
    ctx.fillStyle = '#5a5a60'; ctx.fillRect(X - 4, Y + up * 2, 1, 1); ctx.fillRect(X + 4, Y + up * 2, 1, 1);
  }
  // Dust hanging in the quarry air
  for (let i = 0; i < (A.dust || 0); i++) {
    const [x, y] = at(i, 17, 2, 1.5);
    const a = 0.25 + 0.25 * Math.sin(t * 0.9 + i * 1.9);
    ctx.fillStyle = `rgba(230,200,150,${a})`; ctx.fillRect(Math.round(x + Math.sin(t * 0.6 + i) * 5), Math.round(y), 1, 1);
  }
  // Ash flakes falling, and embers rising and flickering out
  for (let i = 0; i < (A.ash || 0); i++) {
    let [x, y] = at(i, 19, 5, 10);
    x += Math.sin(t * 1.1 + i * 1.3) * 5;
    ctx.fillStyle = i % 3 ? 'rgba(170,165,160,0.7)' : 'rgba(90,85,85,0.7)'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  for (let i = 0; i < (A.embers || 0); i++) {
    let [x, y] = at(i, 23, 4, -18);
    x += Math.sin(t * 2 + i * 1.7) * 4;
    const f = Math.sin(t * 6 + i * 3);
    ctx.fillStyle = f > 0.3 ? '#ffd060' : f > -0.5 ? '#ff8a2a' : '#c8401a'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  // Snow, in two layers so it has depth
  for (let i = 0; i < (A.snow || 0); i++) {
    const near = i % 3 === 0;
    let [x, y] = at(i, 29, near ? 10 : 6, near ? 26 : 15, near ? 1.25 : 1);
    x += Math.sin(t * (near ? 1.6 : 1.1) + i) * (near ? 6 : 4);
    ctx.fillStyle = near ? 'rgba(255,255,255,0.95)' : 'rgba(225,235,250,0.7)';
    ctx.fillRect(Math.round(x), Math.round(y), near ? 2 : 1, near ? 2 : 1);
  }
  // Glowing spores rising through the dark, and water dripping from the roof of the cave
  if (A.spores) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < A.spores; i++) {
      let [x, y] = at(i, 31, 1, -5);
      x += Math.sin(t * 0.8 + i * 2.1) * 6;
      const a = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.6 + i * 1.3));
      ctx.fillStyle = `rgba(70,220,210,${0.18 * a})`; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.fillStyle = `rgba(170,255,240,${0.8 * a})`; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.restore();
  }
  for (let i = 0; i < (A.drips || 0); i++) {
    const cyc = (t / 2.7 + R1(i, 37)) % 1, [x, y0] = at(i, 41, 0, 0);
    if (cyc < 0.3) { ctx.fillStyle = 'rgba(150,210,230,0.8)'; ctx.fillRect(Math.round(x), Math.round(y0 + (cyc / 0.3) ** 2 * 40), 1, 2); }
    else if (cyc < 0.5) {
      const r = (cyc - 0.3) / 0.2 * 4;
      ctx.fillStyle = `rgba(150,210,230,${0.7 * (1 - (cyc - 0.3) / 0.2)})`;
      ctx.fillRect(Math.round(x - r), Math.round(y0 + 41), 1, 1); ctx.fillRect(Math.round(x + r), Math.round(y0 + 41), 1, 1);
    }
  }
}

// ---------- the bestiary (Beasts tab) and Gelwright Pell's staff tuning ----------
// Every creature you have fought, by family. Abilities stay hidden until one is used on you,
// or until you have defeated BESTIARY_STUDY of that creature.
let myStaff = null;   // your prism staff upgrades: { radius, targets, speed }
function beastPic(type, M, met) {
  const fn = M.family === 'slime' && type !== 'slime' ? (f) => R.slimeSpriteFor(type, f) : MONSTER_SPRITE[type];
  const c = document.createElement('canvas');
  c.width = 44; c.height = 30; c.className = 'beastpic';
  if (!fn) return c;
  const img = fn(0), k = Math.min(1.6, 40 / img.width, 28 / img.height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (!met) g.filter = 'brightness(0) opacity(0.45)';
  g.drawImage(img, Math.round((44 - img.width * k) / 2), Math.round(30 - img.height * k), Math.round(img.width * k), Math.round(img.height * k));
  return c;
}
function beastRow(ul, type) {
  const M = MONSTERS[type];
  if (!M) return;
  const n = beasts.k[type] || 0, base = M.base || type;
  const known = (a) => n >= BESTIARY_STUDY || !!beasts.s[`${base}:${a}`];
  const met = n > 0 || (M.abil || []).some(known);
  const li = document.createElement('li');
  li.className = 'beast' + (met ? '' : ' unmet') + (M.boss ? ' boss' : '') + (M.gold ? ' gold' : '') + (M.elite ? ' elite' : '');
  const info = document.createElement('div');
  const name = document.createElement('b'); name.textContent = met ? M.name : '???';
  const sub = document.createElement('span'); sub.textContent = `Level ${M.level}${n ? `, ${n} defeated` : met ? ', not yet defeated' : ''}`;
  info.append(name, sub);
  if (M.abil?.length) {
    const ab = document.createElement('div'); ab.className = 'abil';
    for (const a of M.abil) {
      const chip = document.createElement('i');
      chip.textContent = known(a) ? ABILITIES[a].name : '???';
      if (!known(a)) chip.className = 'unk';
      tipOn(chip, () => known(a) ? [ABILITIES[a].name, ABILITIES[a].text] : ['Unknown ability', `See it used on you, or defeat ${BESTIARY_STUDY} to study it.`]);
      ab.append(chip);
    }
    info.append(ab);
  }
  li.append(beastPic(type, M, met), info);
  ul.append(li);
}
function renderBeasts() {
  const box = $('beasts');
  if (!box) return;
  box.replaceChildren();
  const kinds = Object.keys(beasts.k).length, total = Object.values(beasts.k).reduce((a, b) => a + b, 0);
  const top = document.createElement('p'); top.className = 'soon';
  top.textContent = total ? `You have defeated ${total} creature${total > 1 ? 's' : ''} of ${kinds} kind${kinds > 1 ? 's' : ''}.` : 'Creatures you fight are noted here, with the tricks you have seen them use.';
  box.append(top);
  const section = (title, types, sub) => {
    const list = types.filter(Boolean);
    if (!list.length) return;
    const h = document.createElement(sub ? 'h4' : 'h3'); h.textContent = title;
    const ul = document.createElement('ul');
    for (const t of list) beastRow(ul, t);
    box.append(h, ul);
  };
  const metType = (t) => (beasts.k[t] ? t : null);
  section(FAMILIES.slime, ['slime', 'golden_slime', 'slime_overlord']);
  for (const el of SLIME_EL_ORDER) {
    const kinds2 = [];
    for (let tier = 1; tier < SLIME_TIERS.length; tier++) kinds2.push(slimeKey(el, tier), metType(slimeKey(el, tier, true)));
    section(`${SLIME_ELEMENTS[el].name} slimes`, kinds2, true);
  }
  section(FAMILIES.wolf, ['wolf_pup', 'wolf', 'timber_wolf', 'dire_wolf', 'wolf_alpha']);
  section(FAMILIES.other, Object.keys(MONSTERS).filter((t) => !MONSTERS[t].family && !MONSTERS[t].boss || (!MONSTERS[t].family && beasts.k[t])).sort((a, b) => MONSTERS[a].level - MONSTERS[b].level));
}
function showStaffShop(m) {
  myStaff = m.ups;
  const st = staffOf(m.ups);
  const rows = [];
  for (const [k, U] of Object.entries(STAFF.up)) {
    const lvl = m.ups?.[k] || 0;
    if (lvl >= U.max) continue;
    const [gel, coins] = U.cost[lvl];
    rows.push([`${U.name} ${lvl + 1}: ${gel} gel, ${coins} coins`, { t: 'staffUp', k }]);
  }
  rows.push(['Not now', { t: 'closeShop' }]);
  showAsk(`Gelwright Pell tunes prismatic slime staffs. Yours strikes ${st.targets} more monsters within ${st.radius} tile${st.radius > 1 ? 's' : ''}`
    + `${st.speed ? ` and casts ${st.speed} tick${st.speed > 1 ? 's' : ''} faster` : ''}. You have ${m.gel} prism gel.`
    + (m.has ? '' : ' You have no staff yet: make one at a crafting bench (Crafting 20) from 5 prism gel, 10 slime gel and 2 willow logs.'), rows);
}
renderBeasts();
