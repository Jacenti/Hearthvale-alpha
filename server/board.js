// Stage 8: the Hearth Board in Hearthvale. Three daily jobs per player, paid in coins and Hearth tokens,
// and a little shop of cosmetics (dyes, titles, followers) bought with the tokens.
// world.js calls in here with a few small hooks:
//   arrive()      -> openBoard() for the board
//   handle()      -> boardMessage() for boardBuy / cosmetic / boardClose
//   gathering, cooking, making, picking -> jobGet(p, item, n); killMob() -> jobKill(p, type)
//   enter()       -> boardGreet() (fresh jobs waiting); loadHearth() checks the saved part
import {
  JOBS, JOBS_PER_DAY, JOB_ALL_BONUS, jobPay, jobText, COSMETICS, MASTERY_TITLES, MAX_LEVEL, levelFor, addItem,
} from '../shared/game.js';
import { isNextTo } from '../shared/map.js';

// When jobs reset: 'midnight' (server time) or 'rolling' (24 hours after you took them).
export const JOB_RESET = process.env.GAME_JOB_RESET === 'rolling' ? 'rolling' : 'midnight';
const DAY_MS = 24 * 3600 * 1000;
const TEST_HOOKS = process.env.GAME_TEST_HOOKS === '1';

const send = (p, m) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); };
const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// Today's key for midnight resets, e.g. "2026-12-16" in the server's own time zone.
function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// When the current jobs run out (ms since 1970)
function jobsEnd(h) {
  if (JOB_RESET === 'rolling') return h.taken + DAY_MS;
  const d = new Date(h.taken); d.setHours(24, 0, 0, 0);
  return d.getTime();
}

// The saved Hearth part of a player, checked so a damaged save can't break anything.
export function loadHearth(raw) {
  const h = raw && typeof raw === 'object' ? raw : {};
  const out = {
    tokens: okInt(h.tokens, 0, 1e6) ? h.tokens : 0,
    owned: Array.isArray(h.owned) ? h.owned.filter((id) => Object.hasOwn(COSMETICS, id)) : [],
    dye: null, title: null, fol: null,
    taken: Number.isFinite(h.taken) ? h.taken : 0,
    jobs: [], bonus: !!h.bonus,
  };
  if (out.owned.includes(h.dye) && COSMETICS[h.dye].kind === 'dye') out.dye = h.dye;
  if (typeof h.title === 'string' && (out.owned.includes(h.title) ? COSMETICS[h.title].kind === 'title' : /^m_/.test(h.title) && MASTERY_TITLES[h.title.slice(2)])) out.title = h.title;
  if (out.owned.includes(h.fol) && COSMETICS[h.fol].kind === 'follower') out.fol = h.fol;
  if (Array.isArray(h.jobs)) {
    for (const j of h.jobs.slice(0, JOBS_PER_DAY)) {
      const t = j && JOBS[j.t];
      if (t && okInt(j.n, 1, 1000) && okInt(j.have, 0, 1000)) out.jobs.push({ t: j.t, n: j.n, have: Math.min(j.have, j.n), paid: !!j.paid });
    }
  }
  return out;
}

// A small seeded random, so the same player gets the same jobs all day (and tests can predict them).
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

const lvl = (w, p, skill) => skill === 'combat'
  ? Math.max(w.level(p, 'offense'), w.level(p, 'ranged'), w.level(p, 'magic')) : w.level(p, skill);

// Three new jobs sized to the player's levels: the best ones they can do, mostly from different skills.
function dealJobs(w, p) {
  const h = p.hearth;
  const rnd = seeded(hash(`${p.acct}:${JOB_RESET === 'midnight' ? dayKey() : Date.now()}`));
  // Each job is open if the player has its level; closer to their level counts for more.
  const open = JOBS.map((j, i) => ({ j, i, gap: lvl(w, p, j.skill) - j.level })).filter((x) => x.gap >= 0);
  const picked = [];
  const used = new Set();
  for (let k = 0; k < JOBS_PER_DAY && open.length; k++) {
    let pool = open.filter((x) => !used.has(x.j.skill) && !picked.includes(x));
    if (!pool.length) pool = open.filter((x) => !picked.includes(x));
    if (!pool.length) break;
    // weight: jobs within 10 levels of yours are far likelier than easy old ones
    const wts = pool.map((x) => (x.gap <= 10 ? 6 : 1) / (1 + x.gap * 0.05));
    let r = rnd() * wts.reduce((a, b) => a + b, 0), c = 0;
    while (c < pool.length - 1 && (r -= wts[c]) > 0) c++;
    picked.push(pool[c]);
    used.add(pool[c].j.skill);
  }
  h.jobs = picked.map(({ j, i }) => ({ t: i, n: j.n[0] + Math.floor(rnd() * (j.n[1] - j.n[0] + 1)), have: 0, paid: false }));
  h.taken = Date.now();
  h.bonus = false;
  p.dirty = true;
}

// Jobs still good? If they ran out, the next visit to the board deals new ones.
function fresh(p) {
  const h = p.hearth;
  return h.jobs.length && Date.now() < jobsEnd(h);
}

export function boardState(p) {
  const h = p.hearth;
  return {
    t: 'board', tokens: h.tokens, owned: h.owned, dye: h.dye, title: h.title, fol: h.fol, reset: JOB_RESET,
    ends: h.jobs.length ? jobsEnd(h) : 0,
    jobs: fresh(p) ? h.jobs.map((j) => ({ text: jobText({ ...JOBS[j.t], n: j.n }), n: j.n, have: j.have, paid: j.paid, ...jobPay(JOBS[j.t]) })) : [],
  };
}

export function openBoard(w, p, o) {
  if (!fresh(p)) {
    dealJobs(w, p);
    w.say(p, o, 'Fresh jobs, pinned up just for you. Finish them before they come down and the town will pay you well.');
  }
  p.atBoard = o;
  send(p, { ...boardState(p), open: true });
}

// Coins and tokens for a finished job, and the bonus for all three
function pay(w, p, j) {
  const h = p.hearth;
  const T = JOBS[j.t];
  const { coins, tokens } = jobPay(T);
  j.paid = true;
  const got = addItem(p.bag, 'coins', coins);
  if (got < coins) p.bank.coins = (p.bank.coins || 0) + (coins - got);
  h.tokens += tokens;
  let text = `Job done: ${jobText({ ...T, n: j.n })}. The Hearth Board pays ${coins} coins and ${tokens} Hearth token${tokens > 1 ? 's' : ''}.`;
  if (!h.bonus && h.jobs.length === JOBS_PER_DAY && h.jobs.every((x) => x.paid)) {
    h.bonus = true;
    h.tokens += JOB_ALL_BONUS;
    text += ` All of today's jobs are done: ${JOB_ALL_BONUS} bonus tokens!`;
  }
  p.dirty = true;
  w.game(p, text);
  w.sendBag(p);
  send(p, boardState(p));
}

function progress(w, p, kind, key, n) {
  if (!p.hearth || !fresh(p)) return;
  for (const j of p.hearth.jobs) {
    const T = JOBS[j.t];
    if (j.paid || T.kind !== kind || T.key !== key) continue;
    j.have = Math.min(j.n, j.have + n);
    p.dirty = true;
    if (j.have >= j.n) pay(w, p, j);
    else send(p, { t: 'jobTick', key, have: j.have, n: j.n });
  }
}
export const jobGet = (w, p, item, n = 1) => progress(w, p, 'get', item, n);
export const jobKill = (w, p, type) => progress(w, p, 'kill', type, 1);

export function boardGreet(w, p) {
  if (!fresh(p)) w.game(p, 'The Hearth Board in the town square has new jobs for you today.');
  send(p, boardState(p));
}

// Titles you may wear: bought ones, and one for every skill at level 30
export function titlesOf(p) {
  const out = p.hearth.owned.filter((id) => COSMETICS[id].kind === 'title');
  for (const s of Object.keys(MASTERY_TITLES)) if (levelFor(p.xp[s] || 0) >= MAX_LEVEL) out.push('m_' + s);
  return out;
}

export function cosPub(p) {
  const h = p.hearth;
  return h ? { dye: h.dye, title: h.title, fol: h.fol } : null;
}

export function boardMessage(w, p, m) {
  const h = p.hearth;
  switch (m.t) {
    case 'boardBuy': {
      const C = Object.hasOwn(COSMETICS, m.id) && COSMETICS[m.id];
      if (!C || !p.atBoard || !isNextTo(p.atBoard, p.x, p.y)) return;
      if (h.owned.includes(m.id)) return w.game(p, `You already have the ${C.name.toLowerCase()}.`);
      if (h.tokens < C.cost) return w.game(p, `The ${C.kind === 'title' ? 'title' : C.name.toLowerCase()} costs ${C.cost} Hearth tokens. You have ${h.tokens}.`);
      h.tokens -= C.cost;
      h.owned.push(m.id);
      p.dirty = true;
      w.game(p, `You trade ${C.cost} Hearth tokens for ${C.kind === 'title' ? `the title "${C.name}"` : `a ${C.name.toLowerCase()}`}. Wear it from the Hearth Board, or the Skills tab for titles.`);
      send(p, boardState(p));
      return;
    }
    case 'cosmetic': {
      // { kind: 'dye'|'title'|'follower', id: string|null }: wear (or take off) something you own
      const kind = m.kind;
      if (!['dye', 'title', 'follower'].includes(kind)) return;
      const field = kind === 'follower' ? 'fol' : kind;
      if (m.id === null) h[field] = null;
      else if (typeof m.id !== 'string') return;
      else if (kind === 'title') { if (!titlesOf(p).includes(m.id)) return; h.title = m.id; }
      else { if (!h.owned.includes(m.id) || COSMETICS[m.id].kind !== kind) return; h[field] = m.id; }
      p.dirty = true;
      w.broadcastZone(p.zone, { t: 'cos', id: p.id, cos: cosPub(p) });
      send(p, boardState(p));
      return;
    }
    case 'boardClose':
      p.atBoard = null;
      return;
    case 'testBoard':   // tests only: set tokens, or make today's jobs run out
      if (!TEST_HOOKS) return;
      if (okInt(m.tokens, 0, 1e6)) h.tokens = m.tokens;
      if (m.expire) h.taken = 0;
      if (Array.isArray(m.jobs)) {   // { jobs: [index into JOBS, n] ... } to pin known jobs
        h.jobs = m.jobs.filter(([t, n]) => JOBS[t] && okInt(n, 1, 1000)).map(([t, n]) => ({ t, n, have: 0, paid: false })).slice(0, JOBS_PER_DAY);
        h.taken = Date.now(); h.bonus = false;
      }
      p.dirty = true;
      send(p, boardState(p));
      return;
  }
}
