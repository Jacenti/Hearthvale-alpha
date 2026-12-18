// Decorations that flesh out each area: bushes, ferns, reeds, barrels, crates, a campfire, braziers,
// a snowman and more (map.js places them as { kind: 'deco', type, v, solid }). Nothing here is clickable.
// Canvases are .hd: 2 detail pixels per world pixel. Small things are flat on the ground and drawn under
// anyone standing on them; solid things stand up and sort with players like trees do.
const TILE = 16;
function rnd(a) { a = Math.sin(a * 12.9898) * 43758.5453; return a - Math.floor(a); }

// A tiny painter in detail pixels on an .hd canvas
function pad(w, h) {
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2; c.hd = true;
  const g = c.getContext('2d');
  const P = {
    c, g,
    r(x, y, w2, h2, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w2), Math.round(h2)); return P; },
    p(x, y, col) { return P.r(x, y, 1, 1, col); },
    e(cx, cy, rx, ry, col) {   // a filled ellipse, pixel by pixel so it stays crisp
      g.fillStyle = col;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) g.fillRect(x, y, 1, 1);
      }
      return P;
    },
    // a lit ball: dark rim, body, light top-left, a glint
    ball(cx, cy, rx, ry, pal) {
      P.e(cx, cy, rx, ry, pal[0]).e(cx, cy - 0.5, rx - 1, ry - 1, pal[1]).e(cx - rx * 0.25, cy - ry * 0.3, rx * 0.55, ry * 0.5, pal[2]);
      if (pal[3]) P.e(cx - rx * 0.4, cy - ry * 0.5, Math.max(1, rx * 0.18), Math.max(1, ry * 0.16), pal[3]);
      return P;
    },
    shadow(cx, cy, rx, ry, a = 0.3) { g.fillStyle = `rgba(10,18,8,${a})`; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); return P; },
    line(x0, y0, x1, y1, col, w = 1) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= n; i++) P.r(x0 + (x1 - x0) * i / n - (w - 1) / 2, y0 + (y1 - y0) * i / n - (w - 1) / 2, w, w, col);
      return P;
    },
  };
  return P;
}

const LEAF = [['#183418', '#2e5a26', '#4a8238', '#7ab454'], ['#1a3020', '#2a4e30', '#3e7044', '#64a060'], ['#2a3414', '#4a5a1e', '#6e8228', '#a0b048']];
const WOODS = ['#2a160a', '#4a2c16', '#6e4626', '#94683c', '#b88a54'];
const STONES = ['#2e2c28', '#4e4a42', '#6e6a5e', '#9a9484', '#c4beac'];
const SNOWS = ['#6a7a94', '#a8b8d0', '#dce6f4', '#ffffff'];
const IRONS = ['#141418', '#2c2c36', '#4a4a58', '#7a7a8c'];

// Each maker draws into a canvas of w x h world px whose foot sits at (fx, fy) world px.
const MAKERS = {
  // ---- flat things on the ground ----
  tuft(P, v) {   // a clump of long grass
    for (let k = 0; k < 7; k++) {
      const x = 6 + k * 1.6 + (rnd(v + k) - 0.5), h = 4 + rnd(v * 3 + k) * 5;
      P.line(x, 15, x + (k - 3) * 0.6, 15 - h, k % 2 ? '#4a8a34' : '#6aac44');
    }
    P.p(9, 8, '#9ad064');
  },
  fern(P, v) {
    for (const [a, l] of [[-2.4, 8], [-1.9, 10], [-1.2, 11], [-0.6, 9], [-2.9, 6]]) {
      const ang = a + (v % 2) * 0.2, x1 = 10 + Math.cos(ang) * l, y1 = 15 + Math.sin(ang) * l * 0.8;
      P.line(10, 15, x1, y1, '#2e6a2a');
      for (let i = 2; i < l; i += 2) { const x = 10 + Math.cos(ang) * i, y = 15 + Math.sin(ang) * i * 0.8; P.p(x - 1, y, '#4a9a3a').p(x + 1, y - 1, '#5aac44'); }
    }
    for (const [a, l] of [[-0.3, 8], [-3.3, 7]]) P.line(10, 15, 10 + Math.cos(a) * l, 15 + Math.sin(a) * l * 0.6, '#3a7a30');
  },
  mush(P, v) {   // a little ring of toadstools
    const cap = [['#6a1010', '#c02a20', '#ff5a4a'], ['#5a3410', '#a86a2a', '#e0a050'], ['#4a3060', '#8a5ab0', '#c89ae8']][v % 3];
    for (const [x, y, s] of [[5, 14, 1], [10, 12, 1.3], [14, 15, 0.9]]) {
      P.r(x - 0.5, y - 3 * s, 1.5, 3 * s, '#e8dcc0');
      P.e(x + 0.25, y - 3 * s, 2.6 * s, 1.6 * s, cap[0]).e(x, y - 3.4 * s, 2 * s, 1.1 * s, cap[1]).p(x - 1, y - 4 * s, cap[2]);
      if (v % 3 === 0) P.p(x + 1, y - 3.5 * s, '#ffffff');
    }
  },
  glowshroom(P, v) {   // pale blue mushrooms of the Deeps
    for (const [x, y, s] of [[6, 14, 1], [11, 12, 1.4], [14, 15, 0.8]]) {
      P.r(x - 0.5, y - 3 * s, 1.5, 3 * s, '#9ac8c8');
      P.e(x + 0.25, y - 3 * s, 2.6 * s, 1.6 * s, '#1e6a7a').e(x, y - 3.4 * s, 2 * s, 1 * s, '#4ad8e0').p(x - 1, y - 4 * s, '#d0ffff');
    }
  },
  lily(P, v) {   // lily pads on the water, one with a flower
    for (const [x, y, r] of [[6, 12, 3.2], [12, 9, 2.4], [13, 14, 2]]) {
      P.e(x, y, r, r * 0.6, '#1e5a2a').e(x - 0.3, y - 0.3, r - 0.6, r * 0.6 - 0.5, '#3a8a3a');
      P.line(x, y, x + r, y - 0.5, '#1e5a2a');
    }
    if (v % 2 === 0) P.e(6, 11, 1.4, 1, '#ffd0e0').p(6, 10, '#ffffff').p(6, 11, '#ffd84a');
  },
  reeds(P, v) {   // cattails at the water's edge
    for (let k = 0; k < 6; k++) {
      const x = 4 + k * 2.2 + rnd(v + k) * 1.2, h = 9 + rnd(v * 7 + k) * 6;
      P.line(x, 15, x + (k % 2 ? 0.8 : -0.5), 15 - h, k % 2 ? '#5a8a3a' : '#7aa848');
      if (k % 2 === 0) P.r(x - 0.5, 15 - h + 1, 2, 3.5, '#6a3a1a').p(x - 0.5, 15 - h + 1, '#8a5a2a');
    }
  },
  shells(P, v) {
    for (const [x, y, c] of [[5, 12, '#f0d8c8'], [11, 14, '#e8a890'], [14, 10, '#fff0e0']]) {
      P.e(x, y, 1.8, 1.2, c).p(x - 1, y, '#b08878').p(x + 1, y + 0.5, '#b08878');
    }
    if (v % 2) P.e(8, 8, 2.2, 0.9, '#5a4030');   // a strand of kelp
  },
  drift(P, v) {   // a bleached length of driftwood
    P.line(3, 13, 16, 11, '#8a7a68', 3).line(3, 12, 16, 10, '#c8b8a0', 1).line(11, 11, 14, 8, '#a89884', 2);
  },
  pebbles(P, v) {
    for (let k = 0; k < 5; k++) {
      const x = 3 + rnd(v * 5 + k) * 13, y = 8 + rnd(v * 9 + k) * 7, r = 0.9 + rnd(k + v) * 1.2;
      P.e(x, y, r, r * 0.7, STONES[1]).p(x - 0.5, y - 0.5, STONES[3]);
    }
  },
  scorch(P, v) {   // a scorched patch with glowing cracks
    P.e(10, 12, 7, 3.5, 'rgba(20,10,8,0.45)');
    P.line(5, 12, 9, 11, '#ff7a2a').line(9, 11, 12, 13, '#ffb050').line(12, 13, 15, 12, '#ff7a2a');
    if (v % 2) P.line(9, 11, 8, 9, '#c84a1a');
  },
  bones(P, v) {
    P.line(4, 13, 12, 11, '#d8d0b8', 2).e(4, 13, 1.4, 1.4, '#e8e0c8').e(12, 11, 1.4, 1.4, '#e8e0c8');
    P.line(10, 14, 15, 15, '#c8c0a8', 1.5);
    if (v % 2 === 0) { P.e(15, 10, 2.6, 2.2, '#e8e0c8').p(14, 10, '#2a2018').p(16, 10, '#2a2018').r(14, 11.5, 3, 1, '#a89e88'); }   // a skull
  },
  snowdrift(P, v) {
    P.e(10, 13, 8, 3, SNOWS[1]).e(9, 12.5, 7, 2.4, SNOWS[2]).e(7, 12, 3, 1, SNOWS[3]);
    if (v % 2) P.p(13, 11, '#c8e8ff');
  },
  crystal(P, v) {   // small glowing crystals in the floor of the Deeps
    const C = [['#0e4a5a', '#2aa8b8', '#9af0f0'], ['#3a1e6a', '#7a4ac8', '#d0a8ff']][v % 2];
    for (const [x, h, w] of [[7, 7, 2], [10, 10, 2.6], [13, 6, 2]]) {
      P.r(x - w / 2, 15 - h, w, h, C[1]).r(x - w / 2, 15 - h, 1, h, C[2]).p(x - 0.5, 14 - h, C[2]);
      P.r(x + w / 2 - 1, 15 - h + 1, 1, h - 1, C[0]);
    }
  },
  // ---- solid things ----
  bush(P, v) {
    const L = LEAF[v % 3];
    P.shadow(10, 15, 9, 2.6);
    P.ball(10, 10, 9, 6, [L[0], L[1], L[2], L[3]]);
    P.ball(5, 11, 4.5, 4, [L[0], L[1], L[2]]).ball(15, 11, 4.5, 4, [L[0], L[1], L[2]]);
    for (let k = 0; k < 6; k++) P.p(4 + rnd(v * 3 + k) * 12, 6 + rnd(v * 5 + k) * 6, L[3]);
    if (v === 1) for (const [x, y] of [[6, 9], [12, 7], [14, 11], [9, 12]]) P.p(x, y, '#e83a4a');   // berries
    if (v === 2) for (const [x, y] of [[7, 8], [13, 9], [10, 12]]) P.p(x, y, '#fff0a0');   // blossom
  },
  boulder(P, v) {
    P.shadow(10, 15, 9, 2.5);
    P.ball(10, 10, 8, 5.5, STONES);
    P.line(7, 9, 10, 11, STONES[1]).line(10, 11, 12, 10, STONES[1]);
    if (v % 2 === 0) P.e(7, 6.5, 3, 1.2, '#4a7a34').p(6, 6, '#6aa044');   // moss on top
  },
  snowrock(P, v) {
    P.shadow(10, 15, 9, 2.5);
    P.ball(10, 10, 8, 5.5, STONES);
    P.e(9, 6.5, 6, 2.2, SNOWS[1]).e(8.5, 6, 5, 1.6, SNOWS[2]).p(7, 5.5, SNOWS[3]);
  },
  log(P, v) {   // a fallen, mossy log
    P.shadow(10, 15, 10, 2.4);
    P.r(1, 8, 17, 6, WOODS[1]).r(1, 8, 17, 2, WOODS[2]).r(1, 13, 17, 1, WOODS[0]);
    for (let x = 3; x < 17; x += 4) P.r(x, 10, 2, 1, WOODS[0]);
    P.e(18, 11, 2.2, 3, WOODS[3]).e(18, 11, 1.2, 1.8, WOODS[2]).p(18, 11, WOODS[4]);
    P.e(7, 8, 4, 1.2, '#3e7a34').p(5, 7.5, '#6aac44');
    if (v % 2) P.r(11, 6, 1, 2, '#e8dcc0').e(11, 6, 1.6, 1, '#c02a20');   // a toadstool on it
  },
  planter(P, v) {   // a wooden flower box
    P.shadow(10, 15, 9, 2);
    P.r(2, 9, 16, 6, WOODS[2]).r(2, 9, 16, 1.5, WOODS[3]).r(2, 14, 16, 1, WOODS[0]);
    for (let x = 6; x < 18; x += 5) P.r(x, 10.5, 1, 4, WOODS[1]);
    const F = [['#ff5a6a', '#ffd84a'], ['#9a7aff', '#ffffff'], ['#ff8ad0', '#ffd84a']][v % 3];
    for (let k = 0; k < 7; k++) {
      const x = 3.5 + k * 2.1, y = 6 + (k % 2) * 1.5;
      P.line(x, 9, x, y + 1, '#3a7a30').p(x - 1, y + 2, '#4a9a3a');
      P.r(x - 0.5, y - 0.5, 2, 2, F[k % 2]).p(x, y, '#ffffff');
    }
  },
  barrel(P, v) {
    P.shadow(10, 15, 7, 2);
    P.e(10, 14, 6, 1.8, WOODS[1]).r(4, 4, 12, 10, WOODS[2]).r(4, 4, 3, 10, WOODS[3]).r(13, 4, 3, 10, WOODS[1]);
    P.r(5.5, 4, 9, 10, WOODS[2]).r(7, 4, 2, 10, WOODS[3]);
    for (const y of [6, 11]) P.r(4, y, 12, 1.2, IRONS[2]).r(4, y, 4, 1.2, IRONS[3]);
    P.e(10, 4, 6, 1.8, WOODS[3]).e(10, 4, 4.6, 1.1, WOODS[1]);
    if (v % 2) P.e(10, 4, 4.6, 1.1, '#2a4a6a').p(9, 4, '#9ad4ff');   // full of rainwater
  },
  crate(P, v) {
    P.shadow(10, 15, 8, 2);
    P.r(3, 5, 14, 10, WOODS[2]).r(3, 5, 14, 1.5, WOODS[4]).r(3, 5, 1.5, 10, WOODS[3]).r(15.5, 5, 1.5, 10, WOODS[1]).r(3, 13.5, 14, 1.5, WOODS[1]);
    P.line(4.5, 6.5, 15, 13.5, WOODS[1], 1.5).line(4.5, 13.5, 15, 6.5, WOODS[3], 1);
    if (v % 2) { P.r(5, 1, 10, 4, WOODS[2]).r(5, 1, 10, 1, WOODS[4]).r(5, 1, 1, 4, WOODS[3]); }   // a smaller crate on top
  },
  hay(P, v) {
    P.shadow(10, 15, 9, 2.2);
    P.r(2, 6, 16, 9, '#a88a3a').r(2, 6, 16, 2, '#e0c060').r(2, 13, 16, 2, '#7a6024');
    for (let x = 3; x < 18; x += 2) P.line(x, 8, x + 0.5, 12, x % 4 === 1 ? '#c8a848' : '#d8b850');
    for (const x of [6, 14]) P.r(x, 6, 1, 9, '#6a4a20');
    P.p(17, 5, '#e0c060').p(1, 9, '#e0c060');
  },
  woodpile(P, v) {
    P.shadow(10, 15, 9, 2);
    for (const [y, n, o] of [[12, 4, 2], [8.5, 3, 4], [5, 2, 6]]) for (let k = 0; k < n; k++) {
      const x = o + k * 4;
      P.e(x, y, 2, 1.8, WOODS[1]).e(x, y, 1.4, 1.2, '#c8a070').p(x, y, '#8a6438');
    }
  },
  cart(P, v) {   // a hand cart with a couple of sacks
    P.shadow(10, 15, 10, 2);
    P.r(1, 7, 16, 4, WOODS[2]).r(1, 7, 16, 1, WOODS[4]).line(17, 9, 20, 6, WOODS[1], 1.5);
    P.e(5, 12, 3, 3, IRONS[1]).e(5, 12, 2, 2, WOODS[2]).p(5, 12, IRONS[3]).e(13, 12, 3, 3, IRONS[1]).e(13, 12, 2, 2, WOODS[2]).p(13, 12, IRONS[3]);
    P.ball(6, 4.5, 3.5, 3, ['#6a5a3a', '#a89470', '#d0bc94']).ball(11.5, 5, 3, 2.6, ['#6a5a3a', '#a89470', '#d0bc94']);
  },
  nets(P, v) {   // fishing nets drying on a rack
    P.shadow(10, 15, 9, 2);
    for (const x of [2, 17]) P.r(x, 2, 1.5, 13, WOODS[2]).p(x, 2, WOODS[4]);
    P.r(2, 2, 17, 1.5, WOODS[3]);
    for (let y = 4; y < 12; y += 2) P.line(3, y, 17, y + (y % 4 ? 0.5 : 0), 'rgba(200,190,150,0.9)');
    for (let x = 4; x < 17; x += 2) P.line(x, 3.5, x + 0.5, 12, 'rgba(170,160,120,0.9)');
    P.e(7, 12, 1.4, 1.4, '#e8a030').e(13, 11, 1.4, 1.4, '#e8a030');   // floats
  },
  anchor(P, v) {
    P.shadow(10, 15, 8, 2);
    P.r(9, 2, 2.5, 11, IRONS[2]).r(9, 2, 1, 11, IRONS[3]).e(10.2, 2, 2.2, 2, IRONS[1]).e(10.2, 2, 1, 1, '#c8b88a');
    P.r(6, 5, 9, 1.6, IRONS[2]);
    P.line(3, 10, 10, 13.5, IRONS[2], 2.2).line(17, 10, 10.5, 13.5, IRONS[1], 2.2).p(3, 9, IRONS[3]).p(17, 9, IRONS[2]);
    P.e(5, 14, 3, 1, '#5a8a6a');   // weed round its foot
  },
  tent(P, v) {
    const C = [['#5a2414', '#a8442a', '#d87050'], ['#24402a', '#3e6a40', '#6a9a60']][v % 2];
    P.shadow(10, 15, 11, 2.6);
    for (let y = 2; y < 15; y++) {
      const half = (y - 2) * 0.72;
      P.r(10 - half, y, half, 1, C[2]).r(10, y, half, 1, C[1]);
    }
    for (let y = 7; y < 15; y++) { const half = (y - 7) * 0.38; P.r(10 - half, y, half * 2, 1, '#1a0e08'); }   // the open flap
    P.line(10, 1, 10, 3, WOODS[2]).line(1, 15, 3, 14, WOODS[1]).line(19, 15, 17, 14, WOODS[1]);
  },
  campfire(P, v) {
    P.shadow(10, 15, 8, 2.2, 0.35);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; P.ball(10 + Math.cos(a) * 6, 13 + Math.sin(a) * 2.4, 1.8, 1.4, STONES); }
    P.line(5, 13, 15, 11, WOODS[1], 2).line(5, 11, 15, 13, WOODS[2], 2);
    P.e(10, 12.5, 3.5, 1.4, '#3a1408');
  },
  brazier(P, v) {   // an iron fire basket on a stone plinth
    P.shadow(10, 15, 7, 2);
    P.r(5, 11, 10, 4, STONES[2]).r(5, 11, 10, 1, STONES[3]).r(13, 11, 2, 4, STONES[1]);
    P.r(9, 6, 2, 5, IRONS[2]);
    P.e(10, 5, 6, 2.6, IRONS[1]).e(10, 4.4, 5, 1.6, '#3a1408');
    for (let x = 5; x <= 15; x += 2.5) P.r(x, 4, 1, 3, IRONS[2]);
  },
  snowman(P, v) {
    P.shadow(10, 15, 7, 2);
    P.ball(10, 11, 6, 4.5, SNOWS).ball(10, 5, 4, 3.4, SNOWS);
    P.p(8.5, 4, '#1a1a22').p(11, 4, '#1a1a22').r(10, 5, 3, 1, '#ff8a2a');
    P.r(6, 7.5, 8, 1.6, '#c8302a').r(11, 7.5, 1.6, 4, '#a8241e');   // a red scarf
    P.r(7, 0, 6, 2.2, '#1e1e26').r(6, 2, 8, 1, '#2a2a34');   // a battered hat
    P.p(10, 10, '#1a1a22').p(10, 12, '#1a1a22');
    P.line(4, 9, 1, 6, WOODS[1]).line(16, 9, 19, 7, WOODS[1]);
  },
  icespike(P, v) {   // a cluster of ice crystals
    for (const [x, h, w] of [[6, 9, 3], [10, 14, 4], [14, 8, 3]]) {
      P.r(x - w / 2, 15 - h, w, h, '#6ab0e0').r(x - w / 2, 15 - h, 1.2, h, '#d8f4ff').r(x + w / 2 - 1, 16 - h, 1, h - 1, '#3a7ab0');
      P.e(x, 15 - h, w / 2, 1, '#e8fbff');
    }
    P.shadow(10, 15.5, 8, 1.6, 0.2);
  },
  minecart(P, v) {
    P.shadow(10, 15, 10, 2);
    P.r(0, 14, 20, 1, IRONS[1]);   // a stub of track
    P.r(2, 6, 16, 6, '#6a3a1e').r(2, 6, 16, 1.2, '#a8603a').r(2, 6, 1.2, 6, '#8a4a28').r(2, 11, 16, 1, '#3a1e0e');
    for (const x of [2, 9.5, 16.5]) P.r(x, 6, 1.5, 6, IRONS[2]);
    P.e(5.5, 12.5, 2, 2, IRONS[1]).p(5.5, 12.5, IRONS[3]).e(14.5, 12.5, 2, 2, IRONS[1]).p(14.5, 12.5, IRONS[3]);
    for (const [x, c] of [[5, '#c87a3a'], [8, '#8a5030'], [11, '#e0904a'], [14, '#a86030']]) P.e(x, 5.5, 2, 1.6, c);   // copper ore
  },
  stalagmite(P, v) {
    P.shadow(10, 15, 7, 2);
    const S2 = ['#141820', '#262c38', '#3a4252', '#58627a'];
    for (const [x, h, w] of [[8, 14, 6], [13, 8, 4]]) {
      for (let y = 0; y < h; y++) { const ww = w * (y / h) + 0.8; P.r(x - ww / 2, 15 - h + y, ww, 1, S2[1]).r(x - ww / 2, 15 - h + y, Math.max(1, ww * 0.3), 1, S2[3]); }
    }
    if (v % 2) P.p(8, 4, '#4ad8e0');
  },
  cairn(P, v) {   // stacked stones marking the trail
    P.shadow(10, 15, 7, 2);
    P.ball(10, 12.5, 6, 2.6, STONES).ball(10, 8.5, 4.6, 2.2, STONES).ball(10, 5, 3.4, 1.8, STONES).ball(10, 2.2, 2, 1.4, STONES);
    if (v % 2) P.e(9, 7, 3, 0.9, SNOWS[2]);
  },
};
// Size of each canvas (world px) and whether it is drawn flat on the ground
const SIZE = { cart: [21, 16], tent: [21, 16], log: [21, 16] };
const FLAT = new Set(['tuft', 'fern', 'mush', 'glowshroom', 'lily', 'reeds', 'shells', 'drift', 'pebbles', 'scorch', 'bones', 'snowdrift', 'crystal']);
// Things that give off light, and what animates
const LIGHT = { campfire: 30, brazier: 26 };

const cache = new Map();
export function makeDeco(o) {
  const type = MAKERS[o.type] ? o.type : 'pebbles', v = o.v || 0;
  const key = type + v;
  if (!cache.has(key)) {
    const [w, h] = SIZE[type] || [20, 16];
    const P = pad(w, h);
    P.g.scale(2, 2);   // makers paint in world px; the canvas keeps the extra detail
    MAKERS[type](P, v);
    cache.set(key, P.c);
  }
  const img = cache.get(key), w = img.width / 2;
  const x = o.x * TILE + 8 - w / 2, y = o.y * TILE + 15 - 16;
  const s = { img, x, y, sortY: FLAT.has(type) ? o.y * TILE + 1 : o.y * TILE + 14 };
  if (LIGHT[type]) {
    const fx = o.x * TILE + 8, fy = o.y * TILE + (type === 'campfire' ? 11 : 3);
    s.light = { x: fx, y: fy, r: LIGHT[type] };
    s.chimney = { x: fx, y: fy - 4 };
    // flames: a few tongues that flicker and lean
    s.anim = (g, sx, sy, now) => {
      const cx = sx + w / 2, by = sy + (type === 'campfire' ? 12.5 : 4.2);
      for (let k = 0; k < 4; k++) {
        const f = Math.sin(now / (70 + k * 23) + k * 2 + o.x) * 0.5 + 0.5, h = (type === 'campfire' ? 5 : 3.5) * (0.6 + f * 0.6) * (k === 1 || k === 2 ? 1.2 : 0.7);
        const fx2 = cx - 2.5 + k * 1.7 + Math.sin(now / 160 + k) * 0.4;
        g.fillStyle = '#ff6a1a'; g.fillRect(fx2 - 0.75, by - h, 1.5, h);
        g.fillStyle = '#ffc040'; g.fillRect(fx2 - 0.5, by - h * 0.7, 1, h * 0.7);
        g.fillStyle = '#fff4c0'; g.fillRect(fx2 - 0.25, by - h * 0.35, 0.5, h * 0.35);
      }
    };
  } else if (type === 'crystal' || type === 'glowshroom') {
    s.light = { x: o.x * TILE + 8, y: o.y * TILE + 10, r: 16, col: 'teal' };
  } else if (type === 'reeds' || type === 'tuft' || type === 'fern') {
    s.sway = true;
  }
  return s;
}
