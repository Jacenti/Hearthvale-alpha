// Weapons and tools in a player's hands, drawn over the hero sprite.
// Everything is built once as a small hd canvas (2 detail px per world px) pointing straight up
// (or forward, for the pan and tongs) with a grip point, then drawn in the hand with
// translate / scale(face) / rotate, so swings and chops turn smoothly through an arc.
// (x, y) is always the player's feet in camera-relative world px; the world context already
// carries a 2x transform with smoothing off.
import { TILE } from '/shared/map.js';
import { BOWS } from '/shared/game.js';

// The hero's front hand, world px from the feet, facing right.
export const HAND = { x: 3.8, y: -9.5 };
let HN = HAND;   // the hand for the current call (the hero canvas's .hand when the client passes it)
// Which way the held item points (1 = screen right): the hand's own f when the client gives one (it
// depends on the hero's view, see viewOf in shared/facing.js), else the player's left/right facing.
const fOf = (p, hand) => (hand && hand.f) || (p.face < 0 ? -1 : 1);

// ---------- colour and sprite helpers ----------
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const dk = (c, t = 0.35) => mix(c, '#000000', t);
const lt = (c, t = 0.25) => mix(c, '#ffffff', t);
const q = (v) => Math.round(v * 2) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeIn = (t) => { t = clamp01(t); return t * t; };
const easeOut = (t) => { t = clamp01(t); return 1 - (1 - t) * (1 - t); };
const hash = (k, s) => { const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

const PAD = 3;
// A sprite: w x h detail px, grip point (gx, gy) in detail px. paint(P) draws with P(x, y, col).
function sprite(w, h, gx, gy, paint) {
  const c = document.createElement('canvas');
  c.width = w + PAD * 2; c.height = h + PAD * 2;
  const g = c.getContext('2d');
  const P = (x, y, col, ww = 1, hh = 1) => { if (!col) return; g.fillStyle = col; g.fillRect(Math.round(x) + PAD, Math.round(y) + PAD, ww, hh); };
  paint(P, g);
  return { c, gx: gx + PAD, gy: gy + PAD };
}
function grid(rows, pal, gx, gy) {
  return sprite(rows[0].length, rows.length, gx, gy, (P) => rows.forEach((r, y) => [...r].forEach((k, x) => P(x, y, pal[k]))));
}
// A soft halo around the pixels of the given colours, for glowing edges.
function glowOf(s, cols, glow) {
  const { width: w, height: h } = s.c;
  const src = s.c.getContext('2d').getImageData(0, 0, w, h).data;
  const want = cols.map(rgb);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = glow;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] && want.some(([r, gg, b]) => r === src[i] && gg === src[i + 1] && b === src[i + 2])) {
      g.globalAlpha = 0.5; g.fillRect(x - 1, y - 1, 3, 3);
      g.globalAlpha = 0.25; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
    }
  }
  return { c, gx: s.gx, gy: s.gy };
}
const cache = new Map();
const memo = (key, make) => { let v = cache.get(key); if (!v) { v = make(); cache.set(key, v); } return v; };

// Draw a sprite with its grip at (hx, hy), mirrored by f, turned by ang (radians, clockwise, 0 = as built).
function put(ctx, s, hx, hy, f, ang = 0, alpha = 1) {
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  if (!ang) {
    // unrotated: snap to the detail grid so it stays perfectly crisp
    const w = s.c.width / 2, h = s.c.height / 2;
    const dx = f < 0 ? hx + s.gx / 2 - w : hx - s.gx / 2;
    if (f < 0) { ctx.translate(q(dx) + w, q(hy - s.gy / 2)); ctx.scale(-1, 1); ctx.drawImage(s.c, 0, 0, w, h); }
    else ctx.drawImage(s.c, q(dx), q(hy - s.gy / 2), w, h);
  } else {
    ctx.translate(hx, hy);
    if (f < 0) ctx.scale(-1, 1);
    ctx.rotate(ang);
    ctx.drawImage(s.c, -s.gx / 2, -s.gy / 2, s.c.width / 2, s.c.height / 2);
  }
  ctx.restore();
}
// Where a point (lx, ly) world px from the grip, in the sprite's own frame, lands on screen.
function at(hx, hy, f, ang, lx, ly) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [hx + f * (lx * c - ly * s), hy + (lx * s + ly * c)];
}
// A faint motion smear between two angles (for a sprite built pointing up), radii r0..r1 from the grip.
function smear(ctx, hx, hy, f, a0, a1, r0, r1, col, alpha) {
  if (Math.abs(a1 - a0) < 0.05 || alpha <= 0) return;
  ctx.save();
  ctx.translate(hx, hy); if (f < 0) ctx.scale(-1, 1);
  ctx.globalAlpha *= alpha; ctx.fillStyle = col;
  const lo = Math.min(a0, a1) - Math.PI / 2, hi = Math.max(a0, a1) - Math.PI / 2;
  ctx.beginPath(); ctx.arc(0, 0, r1, lo, hi); ctx.arc(0, 0, r0, hi, lo, true); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// Flying bits (chips, sparks, embers) from (cx, cy). t is 0..1 through their flight.
// dir is the mean direction facing right (radians, 0 = forward, -PI/2 = up).
function burst(ctx, cx, cy, f, t, cols, n, dir, spread, dist, grav, seed) {
  if (t < 0 || t > 1) return;
  ctx.save();
  ctx.globalAlpha *= 1 - t * t;
  for (let k = 0; k < n; k++) {
    const a = dir + (hash(k, seed) - 0.5) * spread, sp = dist * (0.5 + hash(k, seed + 1) * 0.7);
    const px = cx + f * Math.cos(a) * sp * easeOut(t), py = cy + Math.sin(a) * sp * easeOut(t) + grav * t * t;
    const sz = hash(k, seed + 2) < 0.35 ? 1 : 0.5;
    ctx.fillStyle = cols[k % cols.length];
    ctx.fillRect(q(px), q(py), sz, sz);
  }
  ctx.restore();
}
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---------- swords ----------
// t tip, h lit edge, m blade, f fuller, s shaded edge, g/G/d guard light/mid/dark, q gem, l/L grip wrap, p pommel
const SWORD_ROWS = [
  '...t...',
  '..tms..',
  '..hms..',
  '..hms..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hfs..',
  '..hms..',
  '..hms..',
  'dggqggd',
  '.dGGGd.',
  '..lLl..',
  '..Lll..',
  '..lLl..',
  '..Lll..',
  '..pqp..',
  '...p...',
];
// The Cinder Wyrm's blade: broader, with a serrated spine and swept guard.
const WYRM_ROWS = [
  '...tt....',
  '..hmms...',
  '..hmms...',
  '..hmfsS..',
  '..hmfs...',
  '..hmfs...',
  '..hmfsS..',
  '..hmfs...',
  '..hmfs...',
  '..hmfsS..',
  '..hmfs...',
  '..hmfs...',
  '..hmfsS..',
  '..hmfs...',
  '..hmfs...',
  '..hmfsS..',
  '..hmms...',
  'dGgqqgGd.',
  'd.dGGd.d.',
  '...lL....',
  '...Ll....',
  '...lL....',
  '...Ll....',
  '..pqqp...',
  '...pp....',
];
// The prismatic slime staff: a willow shaft with a claw holding a ball of prism gel. Drawn like a sword
// (held at the grip and turned upside down), so the rows run from the butt down to the orb.
const STAFF_ROWS = [
  '...w...',
  '...w...',
  '...w...',
  '...l...',
  '...L...',
  '...l...',
  '...L...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '...w...',
  '.c.w.c.',
  '..cwc..',
  '.ooOoo.',
  '.oOOOo.',
  '.oOOWo.',
  '..ooo..',
];
const SWORDS = {
  prism_staff: { rows: STAFF_ROWS, grip: [3.5, 5], glow: '#c070ff', glowCols: ['#e08af0', '#ffffff'],
    pal: { t: '#ffffff', h: '#e08af0', w: '#aea67e', l: '#5e3416', L: '#40220e', c: '#86805a', o: '#7a3ab8', O: '#e08af0', W: '#ffffff' } },
  copper_sword: { rows: SWORD_ROWS, grip: [3.5, 21], pal: { t: '#ffe2bc', h: '#ffd09a', m: '#d07a36', f: '#a85a26', s: '#8a4418', g: '#b87840', G: '#7a4420', d: '#4a2a14', q: '#ffd09a', l: '#7a3c18', L: '#4a2410', p: '#b87840' } },
  frost_sword: { rows: SWORD_ROWS, grip: [3.5, 21], pal: { t: '#ffffff', h: '#f0fbff', m: '#9ac8e8', f: '#7aa8d0', s: '#5a88b0', g: '#c8d8ec', G: '#7a8aa8', d: '#4a5a7a', q: '#9ad4ff', l: '#2a3a5a', L: '#18223a', p: '#c8d8ec' } },
  ember_sword: { rows: SWORD_ROWS, grip: [3.5, 21], glow: '#ff6a1a', glowCols: ['#ffb040', '#e8641a', '#fff0a0'],
    pal: { t: '#fff0a0', h: '#ffb040', m: '#5a4a4a', f: '#3e3232', s: '#e8641a', g: '#3a2e2e', G: '#241c1c', d: '#1a1414', q: '#ff7a2a', l: '#6a2a1a', L: '#3a160c', p: '#e8641a' } },
  wyrmscale_blade: { rows: WYRM_ROWS, grip: [4, 21], glow: '#ff5a1a', glowCols: ['#ffb060', '#ffe0a0'],
    pal: { t: '#ffe0a0', h: '#ffb060', m: '#c23a1a', f: '#8a2612', s: '#5a1a10', S: '#3a0e08', g: '#6a2416', G: '#3a120c', d: '#24100a', q: '#ffb060', l: '#2a1a14', L: '#140c08', p: '#5a1a10' } },
};
function swordOf(p) {
  const id = SWORDS[p.gear?.weapon] ? p.gear.weapon : 'copper_sword';
  return memo('sw|' + id, () => {
    const d = SWORDS[id];
    const s = grid(d.rows, d.pal, d.grip[0], d.grip[1]);
    s.hi = d.pal.h; s.trail = d.pal.t;
    if (d.glow) { s.glow = glowOf(s, d.glowCols, d.glow); s.glowCol = d.glow; }
    return s;
  });
}
function putSword(ctx, s, hx, hy, f, ang, now) {
  if (s.glow) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    put(ctx, s.glow, hx, hy, f, ang, 0.35 + 0.2 * Math.sin(now / 170));
    ctx.restore();
  }
  put(ctx, s, hx, hy, f, ang);
}

// ---------- tools ----------
// Metal for each tool tier: [main, highlight]: crude stone, copper, frost-iron, ember-steel.
const TOOL_METAL = [['#7c7c88', '#c0c0d0'], ['#a85a26', '#f0a058'], ['#5a8ab0', '#d0f0ff'], ['#4a3a3a', '#ff8a2a']];
const metalOf = (tier) => TOOL_METAL[tier] || TOOL_METAL[0];
const woodOf = (tier) => (tier ? '#5a3a1a' : '#7a5232');
function wrap(P, x0, y0, y1, w = 2) {   // a leather-wrapped grip
  for (let y = y0; y <= y1; y++) for (let i = 0; i < w; i++) P(x0 + i, y, (y + i) % 2 ? '#6a4430' : '#3e261a');
}

function axeSprite(tier) {
  return memo('axe|' + tier, () => {
    const [m1, m2] = metalOf(tier), wood = woodOf(tier);
    const s = sprite(11, 26, 3, 21, (P) => {
      const md = dk(m1), ml = lt(m1, 0.2);
      for (let y = 2; y < 26; y++) { P(2, y, lt(wood, 0.18)); P(3, y, dk(wood, 0.3)); }
      wrap(P, 2, 18, 23);
      P(2, 25, dk(wood, 0.3)); P(3, 25, dk(wood, 0.55));
      for (let y = 1; y <= 6; y++) { P(1, y, md); P(2, y, y === 1 ? ml : m1); P(3, y, md); P(4, y, dk(m1, 0.5)); }
      for (let y = 2; y <= 5; y++) P(0, y, dk(m1, 0.5));
      const edge = [6, 8, 9, 10, 10, 9, 8, 6];
      for (let y = 0; y < 8; y++) for (let x = 5; x <= edge[y]; x++)
        P(x, y, x === edge[y] ? m2 : x === edge[y] - 1 ? ml : y < 2 ? ml : y > 5 ? md : m1);
    });
    if (tier === 3) s.glow = glowOf(s, [m2], '#ff6a1a');
    return s;
  });
}
function pickSprite(tier) {
  return memo('pick|' + tier, () => {
    const [m1, m2] = metalOf(tier), wood = woodOf(tier);
    const s = sprite(18, 26, 9, 21, (P) => {
      const md = dk(m1), ml = lt(m1, 0.2);
      for (let y = 3; y < 26; y++) { P(8, y, lt(wood, 0.18)); P(9, y, dk(wood, 0.3)); }
      wrap(P, 8, 18, 23);
      P(8, 25, dk(wood, 0.3)); P(9, 25, dk(wood, 0.55));
      // the head: a curved bar, thick in the middle, drooping to a point at each end (longer forward)
      for (let x = 1; x <= 17; x++) {
        const d = x - 8.5, y = Math.round(d * d * 0.045) + 1;
        const thick = Math.abs(d) < 5 ? 2 : 1;
        const tip = x === 1 || x === 17;
        P(x, y, tip ? m2 : thick === 2 ? ml : m1);
        if (thick === 2) P(x, y + 1, md);
        if (!tip && Math.abs(d) >= 5) P(x, y + 1, dk(m1, 0.5));
      }
      P(17, 5, m2); P(16, 4, lt(m2, 0.2));
      for (let y = 0; y <= 3; y++) { P(7, y, dk(m1, 0.5)); P(10, y, dk(m1, 0.5)); }
      P(8, 0, ml); P(9, 0, md); P(8, 2, m2);
    });
    if (tier === 3) s.glow = glowOf(s, [m2], '#ff6a1a');
    return s;
  });
}
const hammerSprite = () => memo('hammer', () => sprite(11, 18, 5, 14, (P) => {
  for (let y = 4; y < 18; y++) { P(4, y, '#7a5230'); P(5, y, '#4a2e18'); }
  wrap(P, 4, 11, 16);
  P(4, 17, '#3a2412'); P(5, 17, '#2a1a0c');
  for (let x = 2; x <= 8; x++) P(x, 0, '#9a9aae');
  for (let y = 1; y <= 3; y++) for (let x = 2; x <= 8; x++) P(x, y, x === 2 ? '#3a3a48' : '#646478');
  for (let x = 2; x <= 8; x++) P(x, 4, '#3a3a48');
  for (let y = 0; y <= 4; y++) P(9, y, y === 0 ? '#e0e0f0' : '#b8b8cc');   // the striking face
  P(1, 1, '#58586a'); P(1, 2, '#3a3a48'); P(1, 3, '#2e2e3a');              // a tapered peen
  P(4, 2, '#8a8a9e'); P(5, 2, '#2e2e3a');                                  // the wedge
}));
// tongs, built pointing forward; the jaws sit 6 world px ahead of the grip
const tongsSprite = () => memo('tongs', () => sprite(16, 7, 2, 3, (P) => {
  const a = '#2e2e3a', b = '#5a5a6e';
  for (let x = 0; x <= 6; x++) { P(x, 1 + Math.round(x / 3), b); P(x, 5 - Math.round(x / 3), a); }
  P(6, 3, '#8a8a9e'); P(7, 3, '#3a3a48');
  for (let x = 8; x <= 15; x++) { P(x, x < 12 ? 2 : 1, b); P(x, x < 12 ? 4 : 5, a); }
  P(15, 2, b); P(15, 4, a);
}));
// a frying pan, built pointing forward; the pan's middle sits 6.5 world px ahead of the grip
const panSprite = () => memo('pan', () => sprite(19, 6, 2, 2, (P) => {
  for (let x = 0; x <= 6; x++) { P(x, 2, x < 5 ? '#6a4430' : '#3a3a48'); P(x, 3, x < 5 ? '#3e261a' : '#24242e'); }
  P(0, 2, '#7a5236');
  P(7, 2, '#3a3a48');
  for (let x = 7; x <= 18; x++) P(x, 1, x === 7 || x === 18 ? '#5a6070' : '#8a92a4');   // the rim
  for (let x = 8; x <= 17; x++) { P(x, 2, '#3a3e4e'); P(x, 3, '#2e3240'); }
  for (let x = 9; x <= 16; x++) P(x, 4, '#1e2028');
  P(8, 2, '#5a6070'); P(17, 2, '#24262e');
}));
const rodSprite = () => memo('rod', () => sprite(4, 30, 2, 25, (P) => {
  for (let y = 0; y <= 21; y++) P(1, y, y < 8 ? '#c8a070' : y < 15 ? '#a8784a' : '#8a5a30');
  for (const y of [4, 10, 16]) P(2, y, '#d0d0d8');            // line guides
  P(1, 0, '#f0e0c0');
  P(0, 20, '#8a8a9e'); P(0, 21, '#5a5a6e'); P(0, 22, '#8a8a9e'); P(3, 21, '#3a3a48');   // the reel
  for (let y = 22; y <= 28; y++) { P(1, y, y % 2 ? '#d8b07a' : '#c09060'); P(2, y, y % 2 ? '#a87a4a' : '#98683a'); }
  P(1, 29, '#3a2412'); P(2, 29, '#2a1a0c');
}));

// Chop / mine / hammer timing: raise slowly, strike fast, hold on the hit, ease back. Returns
// { ang, hx, hy (hand offset facing right), hit (0..1 after the strike, or -1), sm (smear 0..1) }.
function strikeCycle(t, rest, high, low, hand0, handUp, handHit) {
  let ang, hand, hit = -1, sm = 0, prev = null;
  if (t < 0.45) { const u = smooth(t / 0.45); ang = lerp(rest, high, u); hand = [lerp(hand0[0], handUp[0], u), lerp(hand0[1], handUp[1], u)]; }
  else if (t < 0.56) {
    const u = easeIn((t - 0.45) / 0.11);
    ang = lerp(high, low, u); hand = [lerp(handUp[0], handHit[0], u), lerp(handUp[1], handHit[1], u)];
    sm = u; prev = lerp(high, low, Math.max(0, u - 0.45));
  } else if (t < 0.78) { ang = low; hand = handHit; hit = (t - 0.56) / 0.22; if (hit < 0.4) { sm = 1 - hit / 0.4; prev = lerp(high, low, 0.55); } }
  else { const u = smooth((t - 0.78) / 0.22); ang = lerp(low, rest, u); hand = [lerp(handHit[0], hand0[0], u), lerp(handHit[1], hand0[1], u)]; hit = 1; }
  return { ang, hand, hit, sm, prev };
}

/**
 * The tool in a working player's hands, by p.doing.a: an axe chopping, a pickaxe mining,
 * a hammer at the anvil ('make'), tongs over the furnace ('smelt'), a rod with its line out
 * to the fishing spot (p.doing.x/y tile, cam = {x, y}), or a pan over the fire ('cook').
 */
export function drawTool(ctx, p, x, y, now, cam, hand) {
  HN = hand || HAND;
  const d = p.doing; if (!d) return;
  const f = fOf(p, hand);
  x = q(x); y = q(y);
  const H = (dx, dy) => [x + f * dx, y + dy];
  if (d.a === 'chop' || d.a === 'mine') {
    const pick = d.a === 'mine';
    const spr = pick ? pickSprite(d.tier | 0) : axeSprite(d.tier | 0);
    const t = (now % 800) / 800;
    const c = strikeCycle(t, 1.25, -0.75, 1.55, [HN.x, HN.y], [HN.x - 1.5, HN.y - 6], [HN.x + 1.5, HN.y - 1]);
    const [hx, hy] = H(c.hand[0], c.hand[1]);
    const [m1, m2] = metalOf(d.tier | 0);
    if (c.sm > 0) smear(ctx, hx, hy, f, c.prev, c.ang, 9, 11, lt(m2, 0.4), 0.2 * c.sm);
    if (spr.glow) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; put(ctx, spr.glow, hx, hy, f, c.ang, 0.4 + 0.2 * Math.sin(now / 150)); ctx.restore(); }
    put(ctx, spr, hx, hy, f, c.ang);
    if (c.hit >= 0 && c.hit < 1) {
      const [ix, iy] = at(hx, hy, f, c.ang, pick ? 4.2 : 3, pick ? -10.5 : -9.5);
      if (pick) {
        burst(ctx, ix, iy, f, c.hit * 1.6, ['#fff4b0', '#ffd84a', '#ffb04a', '#ff8a3a'], 9, -2.2, 2.6, 6, 3, 7);
        burst(ctx, ix, iy, f, c.hit, ['#8a8a96', '#5a5a66', m1], 5, -1.6, 1.6, 4, 7, 3);
        if (c.hit < 0.15) { ctx.fillStyle = '#fffbe0'; ctx.fillRect(q(ix) - 0.5, q(iy) - 0.5, 1.5, 1.5); }
      } else {
        burst(ctx, ix, iy, f, c.hit, ['#e8c878', '#d8b07a', '#c8a070', '#a8804a'], 7, -2.0, 2.0, 6, 8, 11);
        burst(ctx, ix, iy, f, c.hit, ['#5a8a3a', '#7aa84a'], 3, -1.4, 1.2, 4, 6, 5);   // a leaf or two
      }
    }
  } else if (d.a === 'make') {
    const t = (now % 700) / 700;
    const c = strikeCycle(t, 1.0, -0.35, 1.55, [HN.x, HN.y], [HN.x - 0.5, HN.y - 3.5], [HN.x + 1, HN.y - 0.5]);
    const [hx, hy] = H(c.hand[0], c.hand[1]);
    if (c.sm > 0) smear(ctx, hx, hy, f, c.prev, c.ang, 4.5, 6.5, '#d0d0e0', 0.25 * c.sm);
    put(ctx, hammerSprite(), hx, hy, f, c.ang);
    if (c.hit >= 0 && c.hit < 1) {
      const [ix, iy] = at(hx, hy, f, c.ang, 2.5, -6);
      burst(ctx, ix, iy, f, c.hit * 1.4, ['#fff4b0', '#ffd84a', '#ff9a3a'], 8, -1.6, 3.2, 5, 4, 19);
      if (c.hit < 0.12) { ctx.fillStyle = '#fffbe0'; ctx.fillRect(q(ix) - 1, q(iy) - 0.5, 2, 1); }
    }
  } else if (d.a === 'smelt') {
    const ang = 0.35 + Math.sin(now / 260) * 0.05;
    const [hx, hy] = H(HN.x, HN.y - 0.5 + Math.sin(now / 520) * 0.5);
    put(ctx, tongsSprite(), hx, hy, f, ang);
    const [ix, iy] = at(hx, hy, f, ang, 6.5, 0);
    const pulse = 0.5 + 0.5 * Math.sin(now / 140);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,40,${0.18 + 0.14 * pulse})`;
    ctx.beginPath(); ctx.arc(ix, iy, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c8401a'; ctx.fillRect(q(ix) - 1, q(iy) - 0.5, 2, 1);
    ctx.fillStyle = pulse > 0.5 ? '#ffd84a' : '#ffaa3a'; ctx.fillRect(q(ix) - 0.5, q(iy) - 0.5, 1.5, 0.5);
    for (let k = 0; k < 3; k++) {
      const u = ((now + k * 433) % 1300) / 1300;
      burst(ctx, ix, iy, f, u, [k % 2 ? '#ffd84a' : '#ff8a3a'], 1, -1.57 + (k - 1) * 0.5, 0.6, 5, -1, k * 13 + Math.floor((now + k * 433) / 1300));
    }
  } else if (d.a === 'fish') {
    const dip = (now % 3200) < 350;
    const ang = 0.6 + Math.sin(now / 420) * 0.04 + (dip ? 0.08 : 0);
    const [hx, hy] = H(HN.x, HN.y - 0.5);
    put(ctx, rodSprite(), hx, hy, f, ang);
    const [tx, ty] = at(hx, hy, f, ang, -0.25, -12.5);
    const cx = cam ? cam.x : 0, cy = cam ? cam.y : 0;
    const wx = d.x * TILE + 8 - cx, wy = d.y * TILE + 9 - cy + Math.sin(now / 300) * 0.5 + (dip ? 1 : 0);
    // ripples spreading from the float
    for (let k = 0; k < 2; k++) {
      const u = ((now + k * 900) % 1800) / 1800;
      ctx.strokeStyle = `rgba(220,240,255,${0.45 * (1 - u)})`; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.ellipse(wx, wy + 0.75, 1 + u * 4, (1 + u * 4) * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(236,236,226,0.75)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + wx) / 2, Math.max(ty, wy) + 3, wx, wy - 1.5); ctx.stroke();
    const fx = q(wx - 0.75), fy = q(wy - 1.5);
    ctx.fillStyle = '#e04a3a'; ctx.fillRect(fx, fy, 1.5, 1);
    ctx.fillStyle = '#ff8a7a'; ctx.fillRect(fx, fy, 0.5, 0.5);
    if (!dip) { ctx.fillStyle = '#f4f0e8'; ctx.fillRect(fx, fy + 1, 1.5, 0.5); }
  } else if (d.a === 'cook') {
    const t = now % 1600;
    const toss = t < 360 ? Math.sin((t / 360) * Math.PI) : 0;
    const ang = -0.05 - toss * 0.22 + Math.sin(now / 180) * 0.02;
    const [hx, hy] = H(HN.x, HN.y - 0.5 - toss * 0.5);
    put(ctx, panSprite(), hx, hy, f, ang);
    const [px, py] = at(hx, hy, f, ang, 6.5, -1 - toss * 3);
    // the food, flipping on the toss
    const flip = toss > 0.3;
    ctx.fillStyle = '#6a3a1a'; ctx.fillRect(q(px) - 1.5, q(py), 3, flip ? 1 : 0.5);
    ctx.fillStyle = flip ? '#c87a3a' : '#a8642a'; ctx.fillRect(q(px) - 1.5, q(py) - 0.5, 3, 0.5);
    ctx.fillStyle = '#e8a050'; ctx.fillRect(q(px) - 1, q(py) - 0.5, 1, 0.5);
    // sizzle and steam
    if (Math.floor(now / 120) % 3 === 0) { ctx.fillStyle = '#ffe8a0'; ctx.fillRect(q(px + f * (hash(Math.floor(now / 120), 3) * 4 - 2)), q(py) - 1, 0.5, 0.5); }
    for (let k = 0; k < 3; k++) {
      const u = ((now + k * 600) % 1800) / 1800;
      const sx = px + f * (k - 1) * 1.5 + Math.sin(u * 6 + k) * 0.8, sy = py - 1.5 - u * 7;
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - u)})`;
      const sz = u < 0.5 ? 0.5 : 1;
      ctx.fillRect(q(sx), q(sy), sz, sz);
    }
  }
}

// ---------- bows ----------
// [limb, limb highlight, grip wrap, half-height in detail px, recurve]
const BOW_DEF = {
  oak_shortbow:   { c1: '#7a5028', c2: '#a46c38', grip: '#4a2e1a', h: 15, rec: 0 },
  willow_recurve: { c1: '#86805a', c2: '#d4cca4', grip: '#3e3a26', h: 16, rec: 1 },
  pine_longbow:   { c1: '#94402a', c2: '#e08a5c', grip: '#3a1a10', h: 20, rec: 0 },
  ashwood_bow:    { c1: '#2a2024', c2: '#ff7a2a', grip: '#140e10', h: 20, rec: 1, glow: '#ff6a1a' },
};
// A bow sprite, upright with the grip at the hand. pull: 0..1 how far the string is drawn. arrow: one is nocked.
function bowSprite(id, pull, arrow) {
  const def = BOW_DEF[id] || BOW_DEF.oak_shortbow;
  const pq = Math.round(pull * 8);
  return memo(`bow|${id}|${pq}|${arrow ? 1 : 0}`, () => {
    const hh = def.h, gx = 16, W = 34, Hh = hh * 2 + 1;
    const bulge = 3 + pq * 0.25;
    const limbX = (t) => {
      let v = -bulge * t * t;
      if (def.rec) v += Math.max(0, Math.abs(t) - 0.72) * 9;   // the tips flick forward again
      return Math.round(v);
    };
    const s = sprite(W, Hh, gx, hh, (P) => {
      const tipX = limbX(1) + gx;
      const nock = tipX - 1 - Math.round(pq * 1.1);   // the string's middle
      // the string: tip to nock point and back, one detail px wide
      for (let j = 0; j < Hh; j++) {
        const t = (j - hh) / hh;
        P(Math.round(lerp(nock, tipX - 1, Math.abs(t))), j, pq ? '#f4ecd4' : '#e8e0c8');
      }
      // the limbs: thick at the grip, tapering, lit on the front
      for (let j = 0; j < Hh; j++) {
        const t = (j - hh) / hh, at_ = Math.abs(t), lx = gx + limbX(t);
        if (at_ < 0.16) { P(lx - 1, j, dk(def.grip, 0.3)); P(lx, j, def.grip); P(lx + 1, j, j % 2 ? lt(def.grip, 0.25) : def.grip); continue; }
        if (at_ < 0.75) { P(lx - 1, j, dk(def.c1, 0.3)); P(lx, j, def.c1); P(lx + 1, j, def.c2); }
        else { P(lx, j, def.c1); P(lx + (at_ > 0.95 ? 0 : 1), j, at_ > 0.95 ? lt(def.c2, 0.3) : def.c2); }
      }
      P(tipX, 0, lt(def.c2, 0.4)); P(tipX, Hh - 1, lt(def.c2, 0.4));
      if (arrow) {
        const y = hh;
        for (let x = nock; x <= gx + 11; x++) P(x, y, x === nock ? '#3a2a1a' : '#c8a070');
        P(gx + 12, y, '#e0e0ea'); P(gx + 13, y, '#ffffff'); P(gx + 11, y - 1, '#a0a0ac'); P(gx + 11, y + 1, '#7a7a88'); P(gx + 12, y - 1, '#c0c0cc'); P(gx + 12, y + 1, '#8a8a96');
        for (let k = 1; k <= 3; k++) { P(nock + k, y - 1, k === 3 ? '#e86a5a' : '#c84a3a'); P(nock + k, y + 1, '#9a2a24'); }
      }
    });
    if (def.glow) s.glow = glowOf(s, [def.c2], def.glow);
    return s;
  });
}
function putBow(ctx, id, pull, arrow, hx, hy, f, ang, now) {
  const s = bowSprite(id, pull, arrow);
  if (s.glow) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; put(ctx, s.glow, hx, hy, f, ang, 0.3 + 0.15 * Math.sin(now / 200)); ctx.restore(); }
  put(ctx, s, hx, hy, f, ang);
}

/** A bow: carried tilted in the front hand, or (drawn) raised at shoulder height, string pulled with an arrow nocked. */
export function drawBow(ctx, p, x, y, drawn, hand) {
  HN = hand || HAND;
  const f = fOf(p, hand), id = p.gear?.weapon;
  x = q(x); y = q(y);
  if (drawn) putBow(ctx, id, 1, true, x + f * 8, y - 19, f, 0, nowMs());
  else putBow(ctx, id, 0, false, x + f * HN.x, y + HN.y - 1, f, 0.35, nowMs());
}

/** An attack over 350 ms from p.swingT: a sword cut through an arc, a bow loosing its arrow, or a punch. */
export function drawSwing(ctx, p, x, y, now, hand) {
  HN = hand || HAND;
  const f = fOf(p, hand);
  const a = clamp01((now - p.swingT) / 350);
  x = q(x); y = q(y);
  const w = p.gear?.weapon;
  if (w && (BOWS[w] || BOW_DEF[w])) {
    // loosed at the start; the string twangs as it settles
    if (a < 0.14) return putBow(ctx, w, 1, true, x + f * 8, y - 19, f, 0, now);
    const twang = Math.abs(Math.cos(a * 45)) * 0.35 * (1 - a);
    return putBow(ctx, w, twang, false, x + f * (8 - a * 1.5), y - 19 + a * 1, f, 0, now);
  }
  if (w) {
    const s = swordOf(p);
    let ang, hand, sm = 0, prev = 0;
    const H0 = [HN.x - 1, HN.y - 1.5], HU = [HN.x - 2.5, HN.y - 6.5], HS = [HN.x + 2.5, HN.y - 1.5], HE = [HN.x + 1.5, HN.y - 0.5];
    if (a < 0.22) { const u = smooth(a / 0.22); ang = lerp(-0.4, -1.25, u); hand = [lerp(H0[0], HU[0], u), lerp(H0[1], HU[1], u)]; }
    else if (a < 0.5) {
      const u = easeOut((a - 0.22) / 0.28);
      ang = lerp(-1.25, 2.2, u); hand = [lerp(HU[0], HS[0], u), lerp(HU[1], HS[1], u)];
      sm = 1; prev = lerp(-1.25, 2.2, Math.max(0, u - 0.6));
    } else {
      const u = smooth((a - 0.5) / 0.5);
      ang = lerp(2.2, 1.5, u); hand = [lerp(HS[0], HE[0], u), lerp(HS[1], HE[1], u)];
      if (a < 0.7) { sm = 1 - (a - 0.5) / 0.2; prev = 0.2; }
    }
    const hx = x + f * hand[0], hy = y + hand[1];
    if (sm > 0) {
      smear(ctx, hx, hy, f, prev, ang, 8, 12.5, s.glowCol || s.trail, 0.16 * sm);
      smear(ctx, hx, hy, f, lerp(prev, ang, 0.5), ang, 11.5, 12.5, '#ffffff', 0.35 * sm);
    }
    return putSword(ctx, s, hx, hy, f, ang, now);
  }
  // a punch: the fist shoots forward and snaps back, with a little impact flash at full reach
  const reach = a < 0.35 ? easeOut(a / 0.35) : 1 - smooth((a - 0.35) / 0.65);
  const hx = x + f * (HN.x + reach * 5), hy = y + HN.y - 1.5 - reach;
  put(ctx, fistSprite(), hx, hy, f, 0);
  if (a > 0.3 && a < 0.55) {
    const u = (a - 0.3) / 0.25;
    ctx.save(); ctx.globalAlpha *= 1 - u; ctx.fillStyle = '#fff6d8';
    const cx = hx + f * (2 + u * 1.5);
    ctx.fillRect(q(cx), q(hy - 2 - u), 0.5, 1); ctx.fillRect(q(cx + f * 1), q(hy - 0.25), 1, 0.5); ctx.fillRect(q(cx), q(hy + 1 + u), 0.5, 1);
    ctx.restore();
  }
}
const fistSprite = () => memo('fist', () => grid([
  '.hhhh.',
  'hsssSk',
  'hsSsSk',
  '.sssSk',
  '..SSS.',
], { h: '#fde0c0', s: '#f6c8a0', S: '#e2a47a', k: '#c07a56' }, 3, 2.5));

/** A worn sword, held point-down at the side. */
export function drawSword(ctx, p, x, y, hand) {
  HN = hand || HAND;
  const f = fOf(p, hand);
  x = q(x); y = q(y);
  putSword(ctx, swordOf(p), x + f * HN.x, y + HN.y, f, Math.PI - 0.32, nowMs());
}
