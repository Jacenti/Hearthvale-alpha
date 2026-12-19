// The places where magic is worked, and the creature that guards its seller:
//   makeAltar    the five runecrafting altars: old standing stones the land has grown back over
//   makeLab      the summoning laboratory: a slab, two lightning coils and a half-finished creature
//   makeWyrmling Magus Corvane's little frost wyrm, sitting in its own cold
// Canvases are .hd (2 detail px per world px), drawn with the hero's painter. Everything that moves
// (glowing runes, motes, sparks, bubbles, the wyrm itself) is drawn over the top each frame by anim().
import { painter, ramp } from '/hero.js';

const TILE = 16, R0 = Math.round;
const rnd = (a) => { a = Math.sin(a * 12.9898) * 43758.5453; return a - Math.floor(a); };

// Puts a painted figure on its canvas, over soft ground shadows [x, y, rx, ry]
function onGround(P, w, h, shadows) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.hd = true;
  const g = c.getContext('2d');
  for (const [x, y, rx, ry] of shadows) for (const k of [1, 0.75]) {
    g.fillStyle = 'rgba(10,18,10,0.2)'; g.beginPath(); g.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2); g.fill();
  }
  g.drawImage(P.canvas(), 0, 0);
  return c;
}
// A soft round glow at a world point; col is 'r,g,b'
function glow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------- runecrafting altars ----------
// stone: the rock; coat: what has grown (or frozen) over its top; glow: the rune's light
const ALTAR = {
  verdant: { stone: ramp('#3a4036', '#697060', '#a0a68e'), coat: ramp('#1e4a1c', '#3e8230', '#86c04c'), glow: ['#5ad040', '#c8ff9a'], rgb: '120,230,90', depth: 5,
    rune: ['...#...', '..###..', '.#.#.#.', '#..#..#', '.#.#.#.', '..###..', '...#...', '...#...', '...#...'] },
  stone: { stone: ramp('#4a3a2a', '#86705a', '#c4ac88'), coat: ramp('#5a5a20', '#8a8a38', '#c0b85a'), glow: ['#e8a848', '#ffe8b0'], rgb: '240,180,90', depth: 2,
    rune: ['...#...', '..#.#..', '..#.#..', '.#...#.', '.#.#.#.', '#.#.#.#', '#.....#', '#######', '.......'] },
  tide: { stone: ramp('#24404a', '#4a7280', '#8ab4b8'), coat: ramp('#0e4a40', '#1e7a60', '#5ab880'), glow: ['#38b8e8', '#c0f4ff'], rgb: '80,200,250', depth: 3,
    rune: ['.......', '.##....', '#..#..#', '....##.', '.......', '.##....', '#..#..#', '....##.', '.......'] },
  frost: { stone: ramp('#3a4c68', '#6c86a8', '#b4cce4'), coat: ramp('#88a8d0', '#d4e6f8', '#ffffff'), glow: ['#6ac0ff', '#f0fbff'], rgb: '150,215,255', depth: 4,
    rune: ['...#...', '#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#', '...#...'] },
  ember: { stone: ramp('#1c1416', '#3c2e30', '#6a5654'), coat: null, glow: ['#ff7a20', '#ffe08a'], rgb: '255,130,40', depth: 0,
    rune: ['...#...', '..##...', '..###..', '.##.##.', '.#...#.', '##.#.##', '#.###.#', '##.#.##', '.#####.'] },
};

const altarCache = {};
function paintAltar(type) {
  if (altarCache[type]) return altarCache[type];
  const A = ALTAR[type], S = A.stone;
  const CW = 92, CH = 92, G = 84, cx = 46;
  const P = painter(CW, CH);
  const tall = type === 'ember' ? 45 : 62;   // the Ember altar stands at the top edge of its map
  const salt = type.length * 7 + type.charCodeAt(0);
  // A rough standing stone: wider at the foot, leaning, its sides chipped
  const menhir = (x, base, w, h, lean, seed) => {
    const left = [], right = [], N = 6;
    for (let k = 0; k <= N; k++) {
      const t = k / N, hw = w * (1 - t * 0.32) * (k === N ? 0.62 : 1);
      left.push([x + lean * t - hw + (rnd(seed + k) - 0.5) * 2.4, base - h * t]);
      right.push([x + lean * t + hw + (rnd(seed + k + 40) - 0.5) * 2.4, base - h * t + (k === N ? 3 : 0)]);
    }
    P.poly([...left, ...right.reverse()], S, { dither: 1.3 });
    for (let k = 0; k < h / 4; k++) {   // pits and chips
      const px = R0(x + lean * 0.5 + (rnd(seed + k * 3) - 0.5) * w * 1.5), py = R0(base - rnd(seed + k * 5) * h * 0.9);
      if (S.includes(P.get(px, py))) { P.px(px, py, S[1]); if (S.includes(P.get(px, py + 1))) P.px(px, py + 1, S[4]); }
    }
  };
  // Moss, weed or snow along whatever stone is topmost in each column from yFrom down
  const coat = (x0, x1, yFrom, depth, seed) => {
    if (!A.coat) return;
    for (let x = R0(x0); x <= R0(x1); x++) {
      let y = yFrom;
      while (y < CH && !S.includes(P.get(x, y))) y++;
      if (y >= CH) continue;
      const d = Math.max(1, depth * (0.45 + rnd(seed + (x >> 1)) * 0.9) + (rnd(seed + x * 3) > 0.86 ? depth * 1.3 : 0));
      for (let k = 0; k < d; k++) if (P.get(x, y + k)) P.px(x, y + k, A.coat[k === 0 ? 5 : k < d * 0.35 ? 4 : k < d * 0.75 ? 3 : 2]);
    }
  };
  const line = (pts, c) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [xa, ya] = pts[i], [xb, yb] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya)));
      for (let k = 0; k <= n; k++) { const x = R0(xa + (xb - xa) * k / n), y = R0(ya + (yb - ya) * k / n); if (P.get(x, y)) P.px(x, y, c); }
    }
  };

  // The ring: two leaning stones behind, then the tall rune stone
  menhir(cx - 29, G - 13, 7, 34, -5, salt); coat(cx - 43, cx - 20, 0, A.depth, salt);
  menhir(cx + 29, G - 13, 7.5, 27, 5, salt + 9); coat(cx + 20, cx + 43, 0, A.depth, salt + 2);
  menhir(cx, G - 13, 14, tall, 1, salt + 20); coat(cx - 15, cx + 16, 0, A.depth * 1.3, salt + 4);
  // The rune, worn deep into the face: each mark 2 x 2 with a dark lip
  const marks = [], gx = cx - 7, gy = G - 1 - tall;
  A.rune.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') marks.push([gx + i * 2, gy + j * 2]); }));
  for (const [x, y] of marks) for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) if (P.get(x + i, y + j)) P.px(x + i, y + j, S[0]);
  for (const [x, y] of marks) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.px(x + i, y + j, A.glow[0]);

  // The altar itself: an unworked slab resting on two boulders, hollowed by the ages
  P.ell(cx - 15, G - 6, 8.5, 7, S, { dither: 1.2, bright: -0.08 });
  P.ell(cx + 15, G - 5.5, 9, 7, S, { dither: 1.2, bright: -0.14 });
  P.poly([[cx - 26, G - 18], [cx - 17, G - 22], [cx + 18, G - 22], [cx + 27, G - 17], [cx + 23, G - 10], [cx - 4, G - 8.5], [cx - 24, G - 10.5]], S, { dither: 1.2, bright: 0.06 });
  coat(cx - 25, cx - 11, G - 23, A.depth, salt + 6); coat(cx + 12, cx + 26, G - 23, A.depth, salt + 7);
  for (let y = -3; y <= 3; y++) for (let x = -10; x <= 10; x++) {   // the basin, brim-full of light
    const d = (x / 10) ** 2 + (y / 3) ** 2;
    if (d <= 1) P.px(cx + x, G - 18 + y, d > 0.68 ? S[1] : d > 0.3 ? A.glow[0] : A.glow[1]);
  }
  DRESS[type]({ P, S, A, G, cx, line });
  return (altarCache[type] = { img: onGround(P, CW, CH, [[cx, G - 5, 43, 9]]), marks, A, CW, G, cx, tall });
}

// What the land has done with each altar
const DRESS = {
  verdant({ P, A, G, cx }) {
    const BARK = ramp('#2e2012', '#5a4224', '#8e6e40'), V = A.coat;
    // roots climbing over the slab and up the rune stone
    P.cap(cx - 38, G - 2, cx - 24, G - 10, 2.2, 1.8, BARK); P.cap(cx - 24, G - 10, cx - 16, G - 30, 1.8, 1.5, BARK); P.cap(cx - 16, G - 30, cx - 12, G - 52, 1.5, 0.8, BARK);
    P.cap(cx + 38, G - 1, cx + 27, G - 8, 2, 1.6, BARK); P.cap(cx + 27, G - 8, cx + 22, G - 20, 1.6, 0.8, BARK);
    for (const [x, y, l] of [[cx + 11, G - 66, 24], [cx + 14, G - 58, 14], [cx - 33, G - 40, 14], [cx + 32, G - 34, 12]]) for (let k = 0; k < l; k++) {   // hanging vines
      const xx = R0(x + Math.sin(k * 0.5) * 1.3);
      P.px(xx, y + k, V[2]);
      if (k % 4 === 1) { P.px(xx - 1, y + k, V[4]); P.px(xx + 1, y + k + 1, V[3]); }
    }
    for (const [x, y, c] of [[cx - 20, G - 3, '#fff0f8'], [cx + 8, G - 2, '#ffd84a'], [cx + 34, G - 6, '#f0a0e0'], [cx - 34, G - 8, '#ffd84a'], [cx - 8, G - 73, '#fff0f8']]) {
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) P.px(x + i, y + j, c);
      P.px(x, y, '#e89a20');
    }
  },
  stone({ P, S, A, G, cx, line }) {
    for (const [x, y, r] of [[cx - 36, G - 3, 4], [cx + 37, G - 4, 4.6], [cx + 30, G - 1, 2.6], [cx - 28, G, 2.4]]) P.ell(x, y, r, r * 0.75, S, { dither: 1.2 });
    line([[cx + 10, G - 70], [cx + 7, G - 56], [cx + 11, G - 44], [cx + 8, G - 30]], S[0]);   // a split down the face
    line([[cx - 31, G - 44], [cx - 28, G - 32], [cx - 32, G - 22]], S[0]);
    for (const x of [cx - 40, cx + 24, cx + 42]) for (let k = -2; k <= 2; k++) for (let j = 0; j < 6 - Math.abs(k); j++) P.px(R0(x + k * j * 0.35), G - 1 - j, A.coat[j > 3 ? 4 : 3]);   // dry grass
  },
  tide({ P, S, A, G, cx }) {
    const CORAL = ramp('#8a2a3a', '#e06a6a', '#ffb0a0');
    for (const [bx, d] of [[cx - 34, 1], [cx + 36, -1]]) for (const [a, l] of [[-0.5, 13], [0, 16], [0.55, 11]]) {   // branching coral
      const x1 = bx + Math.sin(a) * l, y1 = G - 3 - Math.cos(a) * l;
      P.cap(bx, G - 2, x1, y1, 1.9, 1.2, CORAL);
      P.cap((bx + x1) / 2, (G - 2 + y1) / 2, (bx + x1) / 2 + d * 4, (G - 2 + y1) / 2 - 5, 1.2, 0.9, CORAL);
    }
    for (const [x, y, l] of [[cx - 12, G - 60, 22], [cx + 12, G - 58, 18], [cx - 22, G - 17, 12], [cx + 20, G - 17, 13]]) for (let k = 0; k < l; k++) {   // kelp
      const xx = R0(x + Math.sin(k * 0.6 + x) * 1.6);
      P.px(xx, y + k, A.coat[3]); P.px(xx + 1, y + k, A.coat[2]);
    }
    for (let k = 0; k < 16; k++) {   // barnacles
      const x = R0(cx - 24 + rnd(k + 3) * 48), y = R0(G - 14 - rnd(k + 60) * 24);
      if (S.includes(P.get(x, y))) { P.px(x, y, '#e8dcc8'); P.px(x + 1, y, '#b8a890'); P.px(x, y + 1, '#b8a890'); }
    }
  },
  frost({ P, G, cx, line }) {
    const ICE = ramp('#3a78b8', '#8accf4', '#e8faff');
    for (const [x, h, l, w] of [[cx - 36, 18, -4, 3.2], [cx - 30, 12, 2, 2.4], [cx + 35, 21, 4, 3.4], [cx + 29, 12, -2, 2.4], [cx + 41, 10, 4, 2]]) {   // crystals
      P.poly([[x - w, G - 1], [x - w + l * 0.7, G - h * 0.75], [x + l, G - h], [x + w + l * 0.7, G - h * 0.72], [x + w, G - 1]], ICE, { dither: 0.3 });
      line([[x, G - 2], [x + l * 0.8, G - h + 3]], ICE[5]);
    }
    for (let k = 0; k < 11; k++) {   // icicles under the slab
      const x = R0(cx - 23 + k * 4.6), l = 3 + R0(rnd(k + 8) * 6);
      for (let j = 0; j < l; j++) P.px(x, G - 10 + j, ICE[j < l - 2 ? 4 : 5]);
    }
  },
  ember({ P, S, G, cx, line }) {   // basalt columns shoulder to shoulder, and fire in every crack
    for (const [x, h] of [[cx - 41, 14], [cx - 35, 22], [cx + 36, 24], [cx + 42, 13]]) {
      P.poly([[x - 3.4, G], [x - 3.4, G - h], [x, G - h - 2], [x + 3.4, G - h], [x + 3.4, G]], S, { dither: 0.8 });
      for (let i = -2; i <= 2; i++) P.px(x + i, G - h, S[4]);
    }
    for (const c of [
      [[cx - 10, G - 74], [cx - 8, G - 62], [cx - 11, G - 50], [cx - 9, G - 38], [cx - 12, G - 26]], [[cx + 12, G - 64], [cx + 10, G - 50], [cx + 13, G - 36]],
      [[cx - 24, G - 15], [cx - 14, G - 12], [cx - 8, G - 13]], [[cx + 12, G - 12], [cx + 18, G - 15], [cx + 24, G - 13]],
      [[cx - 31, G - 42], [cx - 29, G - 30], [cx - 31, G - 18]], [[cx + 31, G - 36], [cx + 29, G - 22]],
      [[cx - 18, G - 8], [cx - 13, G - 3]], [[cx + 16, G - 9], [cx + 19, G - 2]],
    ]) { line(c.map(([x, y]) => [x + 1, y]), '#a83008'); line(c, '#ffa030'); }
  },
};

export function makeAltar(o) {
  const { img, marks, A, CW, G, cx, tall } = paintAltar(ALTAR[o.type] ? o.type : 'stone');
  const seed = o.x * 3.7 + o.y;
  return {
    img, x: o.x * TILE + 8 - CW / 4, y: o.y * TILE + 14 - G / 2, sortY: o.y * TILE + 14,
    anim(ctx, sx, sy, now) {
      const t = now / 1000 + seed, beat = (Math.sin(t * 1.6) + 1) / 2, mx = sx + cx / 2, bowl = sy + (G - 18) / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, mx, sy + (G + 8 - tall) / 2, 17, A.rgb, 0.16 + beat * 0.16);
      glow(ctx, mx, bowl, 14, A.rgb, 0.22 + beat * 0.12);
      ctx.restore();
      for (const [x, y] of marks) {   // light runs down through the rune
        ctx.globalAlpha = 0.425 * (Math.sin(t * 2.2 - (y - marks[0][1]) * 0.22) + 1);
        ctx.fillStyle = A.glow[1]; ctx.fillRect(sx + x / 2, sy + y / 2, 1, 1);
      }
      for (let k = 0; k < 9; k++) {   // motes lifting out of the basin (at the Frost altar, snow falls into it)
        const a = (t * (0.16 + rnd(k) * 0.12) + rnd(k + 9)) % 1, up = o.type === 'frost' ? 1 - a : a, s = k % 3 ? 0.5 : 1;
        const x = mx + (rnd(k + 20) - 0.5) * (14 + up * 14) + Math.sin(t * 1.3 + k * 2) * 1.6, y = bowl - up * 30;
        ctx.globalAlpha = Math.sin(a * Math.PI);
        ctx.fillStyle = A.glow[k % 3 ? 0 : 1];
        ctx.fillRect(R0(x * 2) / 2, R0(y * 2) / 2, s, s);
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ---------- the summoning laboratory ----------
const IRON = ramp('#22242c', '#4e545e', '#969eaa'), BRASS = ramp('#5a3a10', '#b08028', '#f4d478'), COPPER = ramp('#5a220e', '#b05a2a', '#f4a868');
const WOOD = ramp('#2a1a0e', '#573822', '#8a6240');
const FUR = ramp('#3a3c46', '#6e727e', '#a8acb6'), HIDE = ramp('#4a3020', '#8a6040', '#bc9468'), GREEN = ramp('#24502e', '#4e9050', '#94cc7c'), PALE = ramp('#7a6a70', '#b8a6a6', '#e6d8d2');
const INK = '#1a1014';
let labArt = null;
function paintLab() {
  if (labArt) return labArt;
  const CW = 136, CH = 112, G = 104, cx = 68;
  const P = painter(CW, CH);
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P.px(x + i, y + j, c); };
  // The gantry over the slab, with the electrode hanging from it
  for (const x of [cx - 33, cx + 33]) P.cap(x, G - 8, x, 25, 1.8, 1.6, IRON, { metal: true });
  P.cap(cx - 35, 25, cx + 35, 25, 2.2, 2.2, IRON, { metal: true });
  for (let x = cx - 30; x <= cx + 30; x += 10) { P.px(x, 24, IRON[5]); P.px(x, 26, IRON[1]); }   // rivets
  P.cap(cx, 26, cx, 37, 1.2, 1.2, IRON); P.ell(cx, 38, 5, 2.4, BRASS, { metal: true }); P.ell(cx, 42, 2.4, 2.8, COPPER, { metal: true });
  // Two coils: an iron drum, a tall copper winding, a brass crown
  const coils = [];
  for (const x of [cx - 52, cx + 52]) {
    P.poly([[x - 11, G - 1], [x - 10, G - 15], [x + 10, G - 15], [x + 11, G - 1]], IRON, { metal: true });
    for (const k of [-7, 0, 7]) P.px(x + k, G - 12, BRASS[5]);
    P.ell(x, G - 15, 10, 2.6, IRON, { bright: 0.15 });
    P.poly([[x - 5, G - 16], [x - 4, 34], [x + 4, 34], [x + 5, G - 16]], COPPER, { dither: 0.3 });
    for (let y = 35; y < G - 17; y += 3) for (let i = -6; i <= 5; i++) if (P.get(x + i, y)) P.px(x + i, y, COPPER[0]);   // turns of wire
    P.ell(x, 33, 8, 2.6, BRASS, { metal: true }); P.ell(x, 25, 7, 6.5, BRASS, { metal: true });
    P.px(x - 3, 22, '#ffffff'); P.px(x - 2, 22, '#ffffff'); P.px(x - 3, 23, '#ffffff');
    coils.push([x, 25]);
  }
  // The slab: oak and iron, on braced legs
  for (const s of [-1, 1]) { P.cap(cx + s * 28, G - 34, cx + s * 30, G - 2, 2.6, 2.4, WOOD); P.cap(cx + s * 27, G - 12, cx + s * 4, G - 30, 1.2, 1.2, WOOD, { bright: -0.15 }); }
  P.poly([[cx - 35, G - 41], [cx + 35, G - 41], [cx + 38, G - 34], [cx - 38, G - 34]], PALE, { flat: true });
  rect(cx - 38, G - 34, 76, 1, IRON[4]); rect(cx - 38, G - 33, 76, 4, IRON[2]); rect(cx - 38, G - 29, 76, 1, IRON[0]);
  for (let x = cx - 34; x <= cx + 34; x += 8) P.px(x, G - 31, BRASS[4]);
  // The creature: a beast put together out of several others, on its back with its paws in the air
  const by = G - 46;
  P.cap(cx - 24, by + 3, cx - 35, by + 1, 2.2, 0.9, FUR);   // tail
  for (const [x, dx, R] of [[cx - 17, -3, GREEN], [cx - 9, 1, FUR], [cx + 9, -1, HIDE], [cx + 15, 3, FUR]]) { P.cap(x, by - 2, x + dx, by - 13, 2.6, 2, R); P.ell(x + dx, by - 14, 2.8, 2.2, R, { bright: 0.1 }); }
  P.ell(cx - 14, by + 1, 12, 8, FUR); P.ell(cx + 8, by + 1, 14, 8.4, HIDE); P.ell(cx - 2, by + 1.5, 8, 7.6, GREEN);
  P.ell(cx + 26, by, 8, 7, FUR); P.cap(cx + 28, by + 1, cx + 36, by + 3, 4.4, 2.8, PALE);   // head and muzzle
  P.poly([[cx + 20, by - 5], [cx + 21, by - 13], [cx + 26, by - 6]], FUR); P.poly([[cx + 27, by - 6], [cx + 31, by - 13], [cx + 32, by - 4]], GREEN);
  P.ell(cx + 38, by + 1.5, 1.6, 1.4, ramp('#0c0a0e', '#1c1820', '#4a4450'));
  const eye = [cx + 29, by - 2];
  rect(eye[0] - 1, eye[1], 3, 1, INK);   // shut, for now
  const stitch = (x, y0, y1) => { for (let y = y0; y <= y1; y++) if (P.get(x, y)) rect((y - y0) % 3 === 1 ? x - 2 : x, y, (y - y0) % 3 === 1 ? 5 : 1, 1, INK); };
  stitch(cx - 9, by - 5, by + 7); stitch(cx + 5, by - 6, by + 8); stitch(cx + 20, by - 4, by + 5);
  P.cap(cx + 20, by - 8, cx + 20, by - 5, 1.5, 1.2, IRON, { metal: true });   // the bolt in its neck
  for (const x of [cx - 20, cx + 12]) { rect(x, by - 7, 3, 17, '#4a2a16'); rect(x, by - 7, 1, 17, '#7a4a2a'); rect(x, by + 1, 3, 3, BRASS[4]); }   // straps
  // Glassware on a crate and under the slab
  P.poly([[cx - 31, G], [cx - 31, G - 9], [cx - 11, G - 9], [cx - 11, G]], WOOD, { flat: true });
  rect(cx - 31, G - 5, 20, 1, WOOD[1]);
  const jars = [];
  const flask = (x, base, r, lo, hi) => {
    for (let y = -r; y <= r; y++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, y);
      if (d <= r + 0.2) P.px(x + i, base - r + y, d > r - 0.9 ? '#9cc4cc' : y < -r * 0.2 ? '#41606a' : i < -r * 0.2 ? hi : lo);
    }
    rect(x - 1, base - r * 2 - 4, 3, 4, '#9cc4cc'); P.px(x, base - r * 2 - 3, '#dcf4f8'); rect(x - 1, base - r * 2 - 5, 3, 1, '#8a5c34'); P.px(x - 2, base - r - 2, '#ffffff');
    jars.push([x, base - r, r, hi]);
  };
  flask(cx - 26, G - 9, 4, '#1a8a7a', '#5af0d0'); flask(cx - 16, G - 9, 3, '#6a2a9a', '#c88aff'); flask(cx + 13, G - 1, 5, '#4a9a1a', '#b8f060');
  // The big switch
  P.poly([[cx + 22, G - 1], [cx + 22, G - 17], [cx + 34, G - 17], [cx + 34, G - 1]], IRON, { flat: true });
  rect(cx + 25, G - 14, 6, 1, BRASS[4]); rect(cx + 25, G - 8, 6, 1, BRASS[4]);
  P.cap(cx + 28, G - 8, cx + 31, G - 19, 1, 0.9, BRASS); P.ell(cx + 31, G - 20, 1.9, 1.9, ramp('#5a0e0e', '#b8281e', '#ff7a5a'));
  // Cables from the drums to the slab
  for (const s of [-1, 1]) for (let k = 0; k <= 16; k++) { const a = k / 16; P.px(R0(cx + s * (43 - a * 8)), R0(G - 10 - a * 18 + Math.sin(a * Math.PI) * 7), '#141016'); }
  return (labArt = { img: onGround(P, CW, CH, [[cx, G - 3, 64, 7]]), CW, G, coils, jars, eye, tip: [cx, 45], body: [cx + 2, by - 6] });
}
// A jagged bolt between two world points, new every few frames
function bolt(ctx, [x0, y0], [x1, y1], seed, w) {
  const N = 7, pts = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N, j = k && k < N ? 1 : 0;
    pts.push([x0 + (x1 - x0) * t + j * (rnd(seed + k) - 0.5) * 5, y0 + (y1 - y0) * t + j * (rnd(seed + k + 50) - 0.5) * 6]);
  }
  for (const [lw, c] of [[w * 3, 'rgba(90,190,255,0.35)'], [w, '#e8fbff']]) {
    ctx.lineWidth = lw; ctx.strokeStyle = c;
    ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  }
}
export function makeLab(o) {
  const { img, CW, G, coils, jars, eye, tip, body } = paintLab();
  return {
    img, x: (o.x + (o.w || 1) / 2) * TILE - CW / 4, y: o.y * TILE + 14 - G / 2, sortY: o.y * TILE + 14,
    lab: { x: o.x, y: o.y }, busy: false,   // busy: someone is at work here (set by the client each frame)
    anim(ctx, sx, sy, now) {
      const at = ([x, y]) => [sx + x / 2, sy + y / 2], step = Math.floor(now / 70) % 10000, busy = this.busy;
      ctx.save();
      for (const [x, y, r, c] of jars) for (let k = 0; k < 3; k++) {   // bubbles
        const a = (now / (busy ? 500 : 1100) + k / 3 + x) % 1;
        ctx.globalAlpha = 1 - a * 0.6; ctx.fillStyle = k ? c : '#ffffff';
        ctx.fillRect(sx + (x + (rnd(k + x) - 0.5) * r) / 2, sy + (y + r * 0.7 - a * r * 1.2) / 2, 0.5, 0.5);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      coils.forEach((c, i) => {
        const [x, y] = at(c);
        glow(ctx, x, y, 13, '110,200,255', (busy ? 0.4 : 0.2) + Math.sin(now / 130 + i) * 0.05);
        // Idle: a lazy arc now and then from one coil or the other. At work: both, all the time.
        if (busy || rnd((Math.floor(now / 420) % 10000) * 3 + i) > 0.72) bolt(ctx, at(c), at(tip), step + i * 13, 0.6);
        else if (rnd(step + i * 5) > 0.6) bolt(ctx, at(c), [x + (rnd(step + i) - 0.5) * 16, y - 3 - rnd(step + 7 + i) * 6], step + i, 0.35);
      });
      const [ex, ey] = at(eye);
      if (busy) {
        bolt(ctx, at(tip), at(body), step + 31, 0.9);
        glow(ctx, ...at(body), 24, '130,220,255', 0.3 + rnd(step) * 0.35);
        glow(ctx, ex, ey, 4, '255,240,120', 0.9);   // it opens its eye
      }
      ctx.restore();
      if (busy) { ctx.fillStyle = '#fff6a0'; ctx.fillRect(ex - 0.5, ey, 1.5, 0.5); }
    },
  };
}

// ---------- the frost wyrmling ----------
const SCALE = ramp('#24508a', '#62a8dc', '#c4ecff'), BELLY = ramp('#8ab8d8', '#d4ecf8', '#ffffff'), HORN = ramp('#5a7aa0', '#c0dcf0', '#ffffff'), WING = ramp('#2c5c9c', '#7cc0ec', '#d8f4ff');
const WW = 56, WH = 52;
const wyrmArt = [];
function paintWyrm(f) {   // facing left; f: 0 wings up, 1 wings down
  if (wyrmArt[f]) return wyrmArt[f];
  const P = painter(WW, WH, { cel: true });
  const wing = (x, y, d, o) => {   // a membrane on two fingers
    const up = f ? 5 : -9;
    P.poly([[x, y], [x + d * 8, y - 6 + up * 0.6], [x + d * 17, y - 3 + up], [x + d * 14, y + 3 + up * 0.5], [x + d * 10, y + 3 + up * 0.3], [x + d * 5, y + 6]], WING, o);
    P.cap(x, y, x + d * 8, y - 6 + up * 0.6, 1.2, 0.9, SCALE); P.cap(x + d * 8, y - 6 + up * 0.6, x + d * 17, y - 3 + up, 0.9, 0.5, SCALE);
  };
  // the coil it sits on, and the tail curling round to an ice spike
  P.cap(40, 43, 49, 39, 2.8, 1.8, SCALE); P.cap(49, 39, 50, 33, 1.8, 1, SCALE);
  P.poly([[47, 34], [50, 26], [53, 34], [50, 36]], HORN);
  P.ell(31, 42, 14, 6, SCALE); P.ell(28, 37, 10, 5.4, SCALE, { bright: 0.05 });
  P.cap(27, 36, 22, 24, 5.6, 4, SCALE); P.cap(22, 35, 18.5, 26, 2.8, 2.2, BELLY, { noRim: true });   // chest and neck
  for (let y = 27; y < 36; y += 3) for (let x = 16; x < 24; x++) if (BELLY.includes(P.get(x, y))) P.px(x, y, BELLY[1]);
  for (const [x, y] of [[28, 24], [31, 30], [37, 34], [43, 37]]) P.poly([[x - 2, y + 3], [x + 2, y - 3], [x + 3, y + 4]], HORN);   // ice along the spine
  wing(26, 27, 1, { bright: 0.05 });
  // head: horns, muzzle, a bright eye
  P.cap(23, 15, 31, 9, 1.8, 0.6, HORN); P.cap(21, 13, 27, 5, 1.6, 0.5, HORN);
  P.ell(19, 18, 7.2, 6.4, SCALE); P.cap(16, 20, 9, 21, 4, 2.8, SCALE); P.cap(15, 23, 9.5, 23.4, 2, 1.5, BELLY, { noRim: true });
  P.px(8, 19, '#16305a');
  for (let y = 15; y <= 17; y++) for (let x = 15; x <= 17; x++) P.px(x, y, x === 17 && y > 15 ? '#30e0ff' : '#0c1c3a');
  P.px(15, 15, '#ffffff');
  P.cap(20, 41, 15, 45, 2.4, 2, SCALE); P.px(13, 46, '#ffffff'); P.px(15, 47, '#ffffff');   // a forepaw
  return (wyrmArt[f] = P.canvas());
}
export function makeWyrmling(o) {
  const gx = 14, gy = 23.5;   // its feet, in world px from the corner
  const img = document.createElement('canvas'); img.width = WW; img.height = WH; img.hd = true;   // blank: it is drawn inside its aura, by anim
  return {
    img, x: o.x * TILE + 8 - gx, y: o.y * TILE + 14 - gy, sortY: o.y * TILE + 14,
    anim(ctx, sx, sy, now) {
      const t = now / 1000, cx = sx + gx, cy = sy + gy, beat = (Math.sin(t * 1.8) + 1) / 2;
      const disc = (rx, ry, col, x = cx, y = cy - 1) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
      // Frost spreading over the ground, and rings of cold breathing out
      disc(16, 6.5, 'rgba(210,240,255,0.28)'); disc(11, 4.4, 'rgba(235,250,255,0.35)');
      ctx.lineWidth = 0.5;
      for (let k = 0; k < 2; k++) {
        const a = (t * 0.45 + k / 2) % 1;
        ctx.strokeStyle = `rgba(190,235,255,${0.85 * (1 - a)})`; ctx.beginPath(); ctx.ellipse(cx, cy - 1, 7 + a * 13, 3 + a * 5.4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy - 11, 21, '110,190,255', 0.26 + beat * 0.16); ctx.restore();
      const snow = (front) => {   // flakes circling it: the far half behind, the near half in front
        for (let k = 0; k < 10; k++) {
          const a = t * (0.7 + (k % 3) * 0.12) + (k / 10) * Math.PI * 2;
          if ((Math.sin(a) > 0) !== front) continue;
          const x = R0((cx + Math.cos(a) * (13 + (k % 3) * 2.4)) * 2) / 2, y = R0((cy - 4 - ((k * 7) % 18) + Math.sin(a) * 4) * 2) / 2;
          ctx.fillStyle = front ? '#ffffff' : 'rgba(200,232,255,0.8)'; ctx.fillRect(x, y, 0.5, 0.5);
          if (k % 3 === 0) { ctx.fillRect(x - 0.5, y, 1.5, 0.5); ctx.fillRect(x, y - 0.5, 0.5, 1.5); }
        }
      };
      snow(false);
      disc(8.5, 2.4, 'rgba(20,50,90,0.3)', cx + 1, cy - 0.5);
      ctx.drawImage(paintWyrm(Math.floor(now / 420) % 2), sx, sy + R0(Math.sin(t * 2.4)) / 2, WW / 2, WH / 2);
      const puff = (t * 0.5) % 1;   // a breath of cold air now and then
      if (puff < 0.45) for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(230,248,255,${0.8 * (1 - puff / 0.45)})`; ctx.fillRect(sx + 3.5 - puff * 14 - k, sy + 10.5 + Math.sin(k * 2 + t * 5) * (0.5 + puff * 3), 1, 0.5); }
      snow(true);
    },
  };
}
