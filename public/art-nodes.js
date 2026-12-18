// Sprite overhaul: trees, rocks, glowcaps and fishing spots. Anything exported here replaces the old
// maker of the same name in render.js (makeTree, makeStump, makeRock, makeGlowcap), and drawSpot
// (ctx, spot, sx, sy, now) replaces the client's fishing-spot drawing. Set .hd = true on a canvas
// drawn at 2 detail pixels per world pixel.
//
// Everything here is drawn at 2 detail pixels per world pixel into a plain pixel buffer (fast, and no
// smoothing), then turned into an .hd canvas. Anchors (ax, ay) are in world pixels. Shapes are built
// from soft lumps lit from the top left, dithered into small palettes, so they read as pixel art
// without the old blockiness.

// ---------- helpers ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function h2(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Smooth value noise, 0..1
function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j) + (h2(i + 1, j) - h2(i, j)) * sx;
  const b = h2(i, j + 1) + (h2(i + 1, j + 1) - h2(i, j + 1)) * sx;
  return a + (b - a) * sy;
}
function seeded(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RGB = new Map();
function rgb(c) {
  if (typeof c !== 'string') return c;
  let v = RGB.get(c);
  if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; RGB.set(c, v); }
  return v;
}
// A palette colour for lightness l (0 dark .. 1 bright), ordered-dithered so steps blend.
function pick(pal, l, x, y, dith = 0.9) {
  const n = pal.length, v = l * n + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * dith;
  return pal[Math.max(0, Math.min(n - 1, Math.floor(v)))];
}
const LIGHT = (() => { const v = [-0.5, -0.68, 0.54], n = Math.hypot(...v); return v.map((a) => a / n); })();

// A plain RGBA pixel buffer.
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  set(x, y, col, a = 1) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const c = rgb(col), i = (y * this.w + x) * 4, d = this.d;
    if (a >= 1) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
    const ea = d[i + 3] / 255, na = a + ea * (1 - a);
    for (let k = 0; k < 3; k++) d[i + k] = (c[k] * a + d[i + k] * ea * (1 - a)) / na;
    d[i + 3] = na * 255;
  }
  a(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
  // Darken the silhouette's edge: hard on the shadow side (right, bottom), soft on the lit side.
  outline(dark = 0.42, soft = 0.72) {
    const { w, h, d } = this, src = d.slice();
    const empty = (x, y) => x < 0 || y < 0 || x >= w || y >= h || src[(y * w + x) * 4 + 3] < 128;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] < 200) continue;
      const f = empty(x + 1, y) || empty(x, y + 1) ? dark : empty(x - 1, y) || empty(x, y - 1) ? soft : 1;
      if (f < 1) { d[i] = src[i] * f + 6 * (1 - f); d[i + 1] = src[i + 1] * f + 4 * (1 - f); d[i + 2] = src[i + 2] * f; }
    }
    return this;
  }
  over(q) {
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      const i = (y * q.w + x) * 4, a = q.d[i + 3];
      if (a) this.set(x, y, [q.d[i], q.d[i + 1], q.d[i + 2]], a / 255);
    }
    return this;
  }
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    c.hd = true;
    return c;
  }
}

// A soft ground shadow with a dithered rim.
function groundShadow(P, cx, cy, rx, ry, a = 0.3, col = '#0a1208') {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
    if (d > 1) continue;
    if (d > 0.6 && BAYER[(y & 3) * 4 + (x & 3)] / 16 < (d - 0.6) / 0.4) continue;
    P.set(x, y, col, a * (d < 0.35 ? 1.15 : 1));
  }
}

// A round, tapering limb (trunk, bough or root) from (x0, y0) to (x1, y1), shaded as a cylinder lit
// from the top left, with bark grain. ember: charred wood split by glowing seams.
const EMBER = ['#6a1606', '#b8360c', '#ee6a1c', '#ffa844', '#ffe6a6'];
function limb(P, x0, y0, x1, y1, w0, w1, pal, o = {}) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  let nx = -dy, ny = dx;
  if (nx + ny < 0) { nx = -nx; ny = -ny; }   // n points to the shadow side
  const steps = Math.ceil(len * 1.5);
  const grainX = Math.abs(dy) > Math.abs(dx);   // grain runs along the limb
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
    const R = Math.max(0.7, w0 + (w1 - w0) * t);
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const ox = x + 0.5 - cx, oy = y + 0.5 - cy;
      if (ox * ox + oy * oy > R * R) continue;
      const u = (ox * nx + oy * ny) / R;
      const g = grainX ? vn(x * 0.55 + (o.seed || 0), y * 0.09) : vn(x * 0.09, y * 0.55 + (o.seed || 0));
      let l = 0.6 - u * 0.4 + (g - 0.5) * (o.grain ?? 0.55);
      if (u > 0.72) l -= 0.22;
      if (u < -0.6 && R > 2) l += 0.1;
      let col = pick(pal, l, x, y);
      if (o.ember && R >= 2.2) {
        const c = Math.abs(vn(x * 0.21 + 5, y * 0.085) - 0.5);
        if (c < 0.028 && u > -0.85 && u < 0.85) col = EMBER[Math.min(4, 2 + Math.floor((0.028 - c) * 90 + (u < 0 ? 1 : 0)))];
        else if (c < 0.05 && u < 0.6) col = EMBER[0];
      }
      P.set(x, y, col);
    }
  }
}
// A trunk: limb pieces following a gentle bend, flaring into the roots at the base.
function trunk(P, cx, base, top, wB, wT, pal, bend, o = {}) {
  const n = 10, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([cx + bend(t), base - (base - top) * t, wB + (wT - wB) * t + (o.flare ?? 6) * (1 - t) ** 6]);
  }
  for (let i = 0; i < n; i++) limb(P, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i][2], pts[i + 1][2], pal, o);
  return pts[n];
}

// Overlapping soft lumps (leaf clumps, boulders): each lit as a dome, with a noisy edge so outlines are
// leafy or rough instead of round. Later lumps sit in front and cast shade on the ones behind.
function lumps(P, list, pal, o = {}) {
  const amp = o.amp ?? 0.5, sc = o.scale ?? 3.2, seed = o.seed || 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of list) {
    x0 = Math.min(x0, b.x - b.r * 1.5); x1 = Math.max(x1, b.x + b.r * 1.5);
    y0 = Math.min(y0, b.y - b.ry * 1.5); y1 = Math.max(y1, b.y + b.ry * 1.5);
  }
  x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const own = new Int16Array(w * h).fill(-1), lit = new Float32Array(w * h), ny = new Float32Array(w * h);
  list.forEach((b, i) => {
    for (let y = Math.floor(b.y - b.ry * 1.5); y <= b.y + b.ry * 1.5; y++) for (let x = Math.floor(b.x - b.r * 1.5); x <= b.x + b.r * 1.5; x++) {
      const dx = (x + 0.5 - b.x) / b.r, dy = (y + 0.5 - b.y) / b.ry, d = dx * dx + dy * dy;
      const edge = 1 + (vn(x / sc + seed, y / sc) - 0.5) * amp + (vn(x / (sc * 2.7) + seed, y / (sc * 2.7) + 9) - 0.5) * amp * 0.7;
      if (d >= edge) continue;
      const k = (y - y0) * w + (x - x0), s = 1 / Math.sqrt(edge), nz = Math.sqrt(Math.max(0, 1 - d / edge));
      own[k] = i;
      ny[k] = dy * s;
      lit[k] = (dx * s * LIGHT[0] + dy * s * LIGHT[1] + nz * LIGHT[2]) * 0.62 + 0.4 + (b.amb || 0);
    }
  });
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : own[y * w + x]);
  const cast = o.cast ?? 0.3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, i = own[k];
    if (i < 0) continue;
    const X = x + x0, Y = y + y0;
    let l = lit[k];
    l += o.tex ? o.tex(X, Y, ny[k]) : (vn(X / 2.1 + 31, Y / 2.1) - 0.5) * 0.42;
    if (at(x - 3, y - 4) > i || at(x - 1, y - 2) > i) l -= cast;   // in the shade of a lump in front
    if (at(x, y - 1) > i) l -= cast * 0.7;                         // just under a front lump's edge
    P.set(X, Y, pick(pal, l, X, Y));
  }
  return { own, x0, y0, w, h, ny };
}

// ---------- trees ----------
const BARK = ['#1c1109', '#2c1c0f', '#412a16', '#583b1f', '#714f2a', '#8c6638'];
const PALE_BARK = ['#2a2218', '#40352a', '#5a4c3c', '#776652', '#94826a', '#b09c82'];
const PINE_BARK = ['#1a0f0b', '#2a1911', '#3f2618', '#563622', '#6e482e'];
const ASH_BARK = ['#0b0808', '#151010', '#201816', '#2c221f', '#3a2e29', '#4a3c35'];
const LEAF = ['#122816', '#1b3b1d', '#265225', '#336a2b', '#448334', '#5e9e3e', '#86bd52'];
const LEAF_DARK = ['#0e2217', '#15321e', '#1e4626', '#295b2e', '#387136', '#4c8a40', '#6aa350'];
const OAK = ['#11201a', '#18301d', '#224424', '#2e592a', '#3c7130', '#538b3a', '#74a94c'];
const OAK_GOLD = ['#261f0e', '#3a3014', '#54441a', '#705a22', '#8e742c', '#b0923a', '#d2b252'];
const WILLOW = ['#15260d', '#203813', '#30511b', '#446c24', '#5a882e', '#77a43c', '#9ec45a'];
const PINE = ['#0a1a15', '#0f251b', '#153222', '#1c412a', '#265233', '#33663e', '#467c4c'];
const SNOW = ['#8ea2ba', '#afc2d6', '#d2deec', '#eff5fb'];

// Leafy crown clumps round (cx, cy): a darker back layer, a ring, then the front and top.
function crownClumps(r, cx, cy, RX, RY, flat = 0.86, n = 9) {
  const cl = [];
  const add = (ax, ay, rr, amb) => cl.push({ x: cx + ax * RX, y: cy + ay * RY, r: rr * RX, ry: rr * RX * flat, amb });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + r(); add(Math.cos(a) * 0.48, Math.sin(a) * 0.42 - 0.12, 0.4, -0.24); }
  const ring = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.5; ring.push([Math.cos(a) * 0.64, Math.sin(a) * 0.56, 0.29 + r() * 0.1]); }
  ring.sort((p, q) => p[1] - q[1]);
  for (const [a, b, rr] of ring) add(a, b, rr, -0.05);
  add(-0.05, -0.32, 0.42, 0.07);
  add(-0.34, 0.02, 0.34, 0.05); add(0.3, 0.08, 0.33, 0.0);
  add(-0.16, 0.4, 0.3, -0.02); add(0.24, 0.44, 0.27, -0.05);
  return cl;
}
// Speckles of light (and blossom or fruit) on the lit side of a crown
function speckle(P, r, cx, cy, RX, RY, cols, n) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.95;
    const x = Math.round(cx + Math.cos(a) * d * RX), y = Math.round(cy + Math.sin(a) * d * RY);
    if (P.a(x, y) < 255 || P.a(x - 2, y - 2) < 255 || P.a(x + 1, y + 2) < 255) continue;
    const col = cols[Math.floor(r() * cols.length)];
    P.set(x, y, col); P.set(x + 1, y, col);
  }
}

// ---- broadleaf trees: a real branch skeleton, with leaf clumps at the twig ends ----
// Each species grows a trunk, a few main limbs and twigs out to its leaf clumps, so the gaps between
// clumps show branches over the dark inner foliage, as on a real tree.
const BEECH_BARK = ['#24231f', '#3a3832', '#53504a', '#6e6a62', '#8c877d', '#aaa498'];
const BIRCH_BARK = ['#5a544e', '#958f86', '#bfbab0', '#dcd8ce', '#f2efe8'];
const CHERRY_BARK = ['#1c0d0b', '#311914', '#47241c', '#5e3226', '#764434', '#8f5844'];
const OAK_BARK = ['#15100b', '#231a12', '#33271b', '#463624', '#5a4831', '#70603f'];
const APPLE_BARK = ['#1d1610', '#2f2419', '#433424', '#584631', '#6e5a40', '#867050'];
const BEECH = ['#0f230f', '#173316', '#20461c', '#2c5b23', '#3b742b', '#518e35', '#73ac47'];
const BIRCH_LEAF = ['#1c3010', '#294515', '#3a5e1b', '#507a22', '#6a962c', '#88b23a', '#aed05a'];
const CHERRY = ['#4e2434', '#7c4256', '#a8667a', '#cc8ea0', '#e6b4c2', '#f6d4de', '#fff0f4'];
const APPLE_LEAF = ['#11260f', '#1a3916', '#254f1e', '#326627', '#428030', '#5a9a3a', '#7fb64e'];

// A crooked bough: two limb pieces through a nudged midpoint.
function bough(P, r, x0, y0, x1, y1, w0, w1, pal, kink, o = {}) {
  const mx = (x0 + x1) / 2 + (r() - 0.5) * kink, my = (y0 + y1) / 2 + (r() - 0.5) * kink * 0.5, wm = (w0 + w1) / 2;
  limb(P, x0, y0, mx, my, w0, wm, pal, o);
  limb(P, mx, my, x1, y1, wm, w1, pal, o);
}
// Leaf clump centres filling a crown in jittered rows. shape(t) gives the crown's half width (in RX)
// at height t (-1 top .. 1 bottom, in RY).
const ELLIPSE = (t) => Math.sqrt(Math.max(0, 1 - t * t));
function crownRows(r, cx, cy, RX, RY, rows, cr, flat, shape = ELLIPSE, amb = 0) {
  const out = [];
  for (let k = 0; k < rows; k++) {
    const t = -0.8 + (k / Math.max(1, rows - 1)) * 1.52, half = RX * shape(t);
    const n = Math.max(1, Math.round((half * 2) / (cr * 1.3)));
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? (r() - 0.5) * 0.3 : -1 + (2 * i) / (n - 1);
      const x = cx + u * Math.max(0, half - cr * 0.5) + (r() - 0.5) * cr * 0.5, y = cy + t * RY + (r() - 0.5) * cr * 0.45;
      const rr = cr * (0.8 + r() * 0.4);
      // top left of the crown in the light, bottom right in shade
      out.push({ x, y, r: rr, ry: rr * flat, amb: amb - 0.17 * ((y - cy) / RY) - 0.07 * ((x - cx) / RX) });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}
// Main limbs from the fork out to groups of clumps, then a twig to each clump.
function branchesTo(P, r, fx, fy, targets, o) {
  const key = (t) => Math.atan2(Math.min(t.y - fy, -2), t.x - fx);
  const sorted = [...targets].sort((a, b) => key(a) - key(b)), per = Math.ceil(sorted.length / o.limbs);
  for (let g = 0; g < o.limbs; g++) {
    const grp = sorted.slice(g * per, (g + 1) * per);
    if (!grp.length) continue;
    const mx = grp.reduce((s, t) => s + t.x, 0) / grp.length, my = grp.reduce((s, t) => s + t.y, 0) / grp.length;
    const ex = fx + (mx - fx) * o.reach, ey = fy + (my - fy) * o.reach;
    bough(P, r, fx, fy, ex, ey, o.w, o.w * 0.6, o.pal, o.kink, { seed: g, grain: o.grain });
    for (const t of grp) bough(P, r, ex, ey, t.x + (r() - 0.5) * t.r * 0.5, t.y + t.ry * 0.25, o.w * 0.45, 1.1, o.pal, o.kink * 0.5, { seed: g + 7 });
  }
}
// Spreading roots at the foot of a trunk.
function roots(P, r, cx, base, wB, n, pal, reach = 1, o = {}) {
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    bough(P, r, cx + side * wB * (0.2 + k * 0.25), base - 8 + k * 2, cx + side * (wB + (8 + r() * 10 + k * 6) * reach), base + 1 - k - r() * 2, Math.max(2, wB * 0.4 - k), 1.1, pal, 4, o);
  }
}
// Bright leaf glints on the lit side, and blossom or fruit dots.
function dots(P, r, cx, cy, RX, RY, cols, n, size = 1, lit = true) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.95;
    const x = Math.round(cx + Math.cos(a) * d * RX), y = Math.round(cy + Math.sin(a) * d * RY);
    if (P.a(x, y) < 255 || P.a(x - 2, y - 2) < 255 || P.a(x + 2, y + 2) < 255) continue;
    if (size === 1) { const col = cols[Math.floor(r() * cols.length)]; P.set(x, y, col); P.set(x + 1, y, col); continue; }
    // a round fruit: dark rim, body, a lit spot at the top left
    P.set(x, y, cols[1]); P.set(x + 1, y, cols[1]); P.set(x, y + 1, cols[0]); P.set(x + 1, y + 1, cols[0]);
    P.set(x - 1, y, cols[1]); P.set(x, y - 1, cols[2]); P.set(x + 2, y + 1, cols[0]); P.set(x + 1, y + 2, cols[0]);
    if (lit) P.set(x - 1, y - 1, cols[3] || cols[2]);
  }
}

// Plain trees come as four everyday kinds, one per variant: a beech, a birch, an apple tree and a
// cherry in blossom. All give plain logs.
function common(v) {
  const r = seeded(1000 + v * 37);
  const kind = ['beech', 'birch', 'apple', 'cherry'][v];
  const Wc = 240, Hc = 248, cx = Wc / 2, base = Hc - 12;
  const S = new Pix(Wc, Hc), F = new Pix(Wc, Hc);
  if (kind === 'birch') {
    // A slender white trunk with black marks and a dark rough foot; a narrow, airy crown of small
    // yellow-green clumps whose twig ends droop.
    const lean = 5, bend = (t) => Math.sin(t * 2.6) * lean * 0.6 + t * lean, topY = base - 184;
    const cy = base - 152, RX = 46, RY = 72;
    const back = crownRows(r, cx + lean * 0.8, cy, RX * 0.72, RY * 0.8, 5, 17, 0.85, ELLIPSE, -0.32);
    lumps(S, back, BIRCH_LEAF, { seed: 11 });
    const T = new Pix(Wc, Hc);
    roots(T, r, cx, base, 8, 4, BIRCH_BARK, 0.7, { grain: 0.25 });
    trunk(T, cx, base, topY, 7.5, 2.5, BIRCH_BARK, bend, { flare: 4, grain: 0.25 });
    const front = crownRows(r, cx + lean * 0.8, cy, RX, RY, 7, 13, 0.82).filter(() => r() > 0.18);
    for (const t of front) {   // thin twigs from the leader, angled up, out to each clump
      const ty = Math.min(base - 70, t.y + 22), tt = (base - ty) / (base - topY), tx = cx + bend(tt);
      bough(T, r, tx, ty, t.x, t.y + 3, 2.2 - tt, 0.9, BIRCH_BARK, 6, { grain: 0.2 });
    }
    for (let y = base - 6; y > topY + 8; y -= 2 + Math.floor(r() * 5)) {   // black lenticel dashes
      const t = (base - y) / (base - topY), xc = cx + bend(t), w = 7.5 - 5 * t, len = 2 + r() * w;
      const x0 = xc - w + 1 + r() * Math.max(0, 2 * w - len - 2);
      for (let x = Math.floor(x0); x < x0 + len; x++) if (T.a(x, y)) { T.set(x, y, '#2a2422'); if (r() < 0.4) T.set(x, y + 1, '#55504a'); }
    }
    for (let y = base - 22; y <= base + 2; y++) for (let x = cx - 30; x <= cx + 30; x++) {   // rough dark foot
      if (!T.a(x, y) || base - y > 3 + vn(x * 0.3, y * 0.2) * 18) continue;
      T.set(x, y, pick(['#14100e', '#221c19', '#342c27', '#4a403a'], 0.55 - (x - cx) * 0.03 + (vn(x * 0.6, y * 0.2) - 0.5) * 0.6, x, y));
    }
    S.over(T);
    lumps(S, front, BIRCH_LEAF, { seed: 23, cast: 0.24 });
    for (const t of front) if (t.y > cy - RY * 0.1 && r() < 0.7) {   // drooping catkin-like twig ends
      for (let s = 0; s < 3; s++) {
        const x0 = t.x + (r() - 0.5) * t.r * 1.4, y0 = t.y + t.ry * 0.6, len = 6 + r() * 10;
        for (let i = 0; i < len; i++) {
          const x = x0 + Math.sin(i * 0.3) * 0.6, y = y0 + i;
          S.set(x, y, pick(BIRCH_LEAF, 0.55 - i / len * 0.3 - (t.x - cx) / RX * 0.15, Math.round(x), Math.round(y)));
          if (i % 3 === 1) S.set(x + (i % 2 ? 1 : -1), y, pick(BIRCH_LEAF, 0.7 - (t.x - cx) / RX * 0.15, Math.round(x), Math.round(y)));
        }
      }
    }
    dots(S, r, cx - RX * 0.2, cy - RY * 0.2, RX * 0.8, RY * 0.8, ['#d6ec88', '#c2e070'], 70);
    S.outline();
    groundShadow(F, cx + 14, base - 1, 52, 11, 0.28);
    return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
  }
  // beech: tall smooth grey trunk with flared roots, a dense egg-shaped crown of dark green.
  // apple: a short, crooked trunk forking low, a wide round crown hung with red apples.
  // cherry: a dark red-brown trunk banded with pale lenticels, a spreading crown of pink blossom.
  const P = {
    beech: { bark: BEECH_BARK, pal: BEECH, fork: 78, wB: 11, wT: 8, cy: 136, RX: 76, RY: 80, rows: 6, cr: 21, flat: 0.8, limbs: 4, kink: 8, reach: 0.5, grain: 0.3 },
    apple: { bark: APPLE_BARK, pal: APPLE_LEAF, fork: 40, wB: 9, wT: 8, cy: 98, RX: 90, RY: 54, rows: 4, cr: 21, flat: 0.78, limbs: 4, kink: 18, reach: 0.55, grain: 0.7 },
    cherry: { bark: CHERRY_BARK, pal: CHERRY, fork: 56, wB: 10, wT: 7, cy: 118, RX: 92, RY: 58, rows: 4, cr: 19, flat: 0.78, limbs: 5, kink: 12, reach: 0.6, grain: 0.4 },
  }[kind];
  const lean = (v === 2 ? -1 : 1) * 4, bend = (t) => Math.sin(t * 2.4) * lean;
  const cy = base - P.cy, shape = kind === 'beech' ? (t) => Math.sqrt(Math.max(0, 1 - t * t)) * (1 - t * 0.12) : (t) => Math.pow(ELLIPSE(t), 0.7);
  lumps(S, crownRows(r, cx, cy, P.RX * 0.78, P.RY * 0.78, P.rows - 1, P.cr * 1.25, P.flat, shape, -0.34), P.pal, { seed: v * 5, amp: 0.75, scale: 2.6 });
  const T = new Pix(Wc, Hc);
  roots(T, r, cx, base, P.wB, kind === 'beech' ? 6 : 4, P.bark, kind === 'beech' ? 1.1 : 0.8, { grain: P.grain });
  const top = trunk(T, cx, base, base - P.fork, P.wB, P.wT, P.bark, bend, { flare: kind === 'beech' ? 7 : 4, grain: P.grain, seed: v });
  const front = crownRows(r, cx, cy, P.RX, P.RY, P.rows, P.cr, P.flat, shape).filter(() => r() > 0.08);
  branchesTo(T, r, top[0], top[1], front, { limbs: P.limbs, w: P.wT * 0.85, kink: P.kink, reach: P.reach, pal: P.bark, grain: P.grain });
  if (kind === 'cherry') {   // pale horizontal lenticel bands on the trunk
    for (let y = base - 8; y > base - P.fork; y -= 3 + Math.floor(r() * 4)) {
      const len = 3 + r() * 6, x0 = cx + bend((base - y) / P.fork) - P.wB + r() * (P.wB * 2 - len);
      for (let x = Math.floor(x0); x < x0 + len; x++) if (T.a(x, y)) T.set(x, y, x < cx ? '#a87a66' : '#7a5446');
    }
  }
  S.over(T);
  lumps(S, front, P.pal, { seed: v * 5 + 2, amp: 0.75, scale: 2.6 });
  if (kind === 'beech') dots(S, r, cx - P.RX * 0.25, cy - P.RY * 0.25, P.RX * 0.75, P.RY * 0.75, ['#8cc058', '#9ccc62'], 80);
  if (kind === 'apple') {
    dots(S, r, cx - P.RX * 0.25, cy - P.RY * 0.2, P.RX * 0.75, P.RY * 0.75, ['#98c862', '#a6d46c'], 60);
    dots(S, r, cx, cy + P.RY * 0.1, P.RX * 0.95, P.RY * 0.85, ['#6e1410', '#c42a1c', '#e8583a', '#ffb090'], 34, 2);
  }
  if (kind === 'cherry') {
    dots(S, r, cx - P.RX * 0.2, cy - P.RY * 0.2, P.RX * 0.85, P.RY * 0.8, ['#ffffff', '#fff6f8'], 90);
    dots(S, r, cx + P.RX * 0.2, cy + P.RY * 0.3, P.RX * 0.8, P.RY * 0.6, ['#5a7e36', '#6a9040'], 24);   // first leaves
  }
  S.outline();
  groundShadow(F, cx + 16, base - 1, P.RX * 1.0, 13, 0.3);
  if (kind === 'apple') for (let i = 0; i < 4; i++) {   // windfalls in the grass
    const x = cx + (r() - 0.5) * 120, y = base - 3 + r() * 8;
    F.set(x, y, '#c42a1c'); F.set(x + 1, y, '#a8221a'); F.set(x, y - 1, '#e8583a'); F.set(x + 1, y + 1, '#6e1410');
  }
  if (kind === 'cherry') for (let i = 0; i < 40; i++) {   // fallen petals
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    F.set(cx + 10 + Math.cos(a) * d * 90, base - 1 + Math.sin(a) * d * 14, r() < 0.5 ? '#f6d4de' : '#e6b4c2');
  }
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

// Oak: a short, massive trunk with deep furrowed bark, heavy crooked limbs reaching out sideways, and
// a crown far wider than it is tall, in big dark clumps with gaps showing the boughs.
function oak(v) {
  const r = seeded(1500 + v * 37);
  const sc = [1.0, 1.04, 0.98, 0.94][v];
  const Wc = 296, Hc = 236, cx = Wc / 2, base = Hc - 12;
  const S = new Pix(Wc, Hc), T = new Pix(Wc, Hc);
  const RX = 96 * sc, RY = 55 * sc, cy = base - 120 * sc, lean = (v % 2 ? 1 : -1) * 5;
  const shape = (t) => Math.pow(ELLIPSE(t * 0.96), 0.55) * (t > 0.4 ? 1 - (t - 0.4) * 0.35 : 1);
  const pal = v === 2 ? OAK_GOLD : OAK;
  lumps(S, crownRows(r, cx, cy, RX * 0.8, RY * 0.78, 4, 30, 0.72, shape, -0.34), pal, { seed: v * 17 + 3, amp: 0.75, scale: 2.6 });
  roots(T, r, cx, base, 18, 7, OAK_BARK, 1.3, { grain: 0.95 });
  const top = trunk(T, cx, base, base - 52 * sc, 18, 14, OAK_BARK, (t) => Math.sin(t * 2.4) * lean, { flare: 10, grain: 0.95, seed: v });
  const front = crownRows(r, cx, cy, RX, RY, 5, 24, 0.72, shape).filter(() => r() > 0.1);
  branchesTo(T, r, top[0], top[1], front, { limbs: 5, w: 10, kink: 24, reach: 0.62, pal: OAK_BARK, grain: 0.9 });
  for (let i = 0; i < 3; i++) {   // a knot hole and burrs on the trunk
    const x = cx + (r() - 0.5) * 18, y = base - 14 - r() * 30;
    if (i === 0) { for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx * dx) / 5 + (dy * dy) / 10 < 1 && T.a(x + dx, y + dy)) T.set(x + dx, y + dy, Math.abs(dx) + Math.abs(dy) > 3 ? '#5a4831' : '#0e0a07'); }
    else for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy < 5 && T.a(x + dx, y + dy)) T.set(x + dx, y + dy, pick(OAK_BARK, 0.75 - (dx + dy) * 0.12, x + dx, y + dy));
  }
  S.over(T);
  lumps(S, front, pal, { seed: v * 17 + 5, cast: 0.34, amp: 0.75, scale: 2.6 });
  dots(S, r, cx - RX * 0.25, cy - RY * 0.25, RX * 0.8, RY * 0.75, v === 2 ? ['#f0d070', '#e8c060'] : ['#8cbc5a', '#7cae50'], 90);
  dots(S, r, cx, cy + RY * 0.25, RX * 0.9, RY * 0.7, ['#3a2a12', '#6a4a22', '#9a7a3a'], 18, 2);   // acorns
  S.outline();
  const F = new Pix(Wc, Hc);
  groundShadow(F, cx + 18, base - 1, RX * 1.02, 14, 0.32);
  for (let i = 0; i < 8; i++) {   // fallen acorns and leaves
    const x = cx + (r() - 0.5) * 150, y = base - 3 + r() * 9;
    F.set(x, y, v === 2 ? '#b0923a' : '#6a4a22'); F.set(x + 1, y, r() < 0.5 ? '#3a2a12' : '#54441a');
  }
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

// Weeping willow: a short, leaning, pale trunk forks into limbs that arch up and over; from the
// rounded cap hang long curtains of thin leafy strands that fall almost to the ground, like a fountain.
function willow(v) {
  const r = seeded(2000 + v * 41);
  const sc = [0.96, 1.0, 1.04, 0.98][v];
  const Wc = 280, Hc = 240, cx = Wc / 2, base = Hc - 12;
  const S = new Pix(Wc, Hc);
  const lean = (v % 2 ? 1 : -1) * 7;
  const dRX = 62 * sc, dRY = 30 * sc, dcy = base - 142 * sc, dcx = cx + lean;
  // One strand: leaves its start heading out (and up), arcs over and drops, swaying a little.
  const strand = (x, y, dx, dy, endY, lit, dark) => {
    let n = Math.hypot(dx, dy); dx /= n; dy /= n;
    const ph = r() * 6, y0 = y;
    for (let i = 0; i < 320 && y < endY; i++) {
      dy += 0.075; n = Math.hypot(dx, dy); dx /= n; dy /= n;
      x += dx; y += dy;
      const fall = Math.max(0, Math.min(1, (y - y0) / (endY - y0)));
      const sx = x + Math.sin(y * 0.08 + ph) * 1.5 * fall, X = Math.round(sx), Y = Math.round(y);
      const l = lit - ((sx - cx) / (dRX * 1.5)) * 0.25 - fall * 0.28 + (vn(sx * 0.5, y * 0.35) - 0.5) * 0.32;
      S.set(sx, y, pick(WILLOW, l, X, Y));
      S.set(sx + 1, y, pick(WILLOW, l - dark, X + 1, Y));
      if (i % 4 === 2 && fall > 0.05) S.set(sx + ((i >> 2) % 2 ? 2 : -1), y, pick(WILLOW, l + 0.08, X, Y));   // little leaves
      if (y >= endY - 1) S.set(sx, y + 1, pick(WILLOW, l - 0.25, X, Y + 1));
    }
  };
  // where: 'back' hangs across the whole cap behind the trunk, 'top' spills from the crown over its
  // face, 'front' falls from the cap's lower edge (short in the middle, so the trunk shows).
  const fromCap = (k, n, lit, dark, where) => {
    const u = -1 + ((k + 0.5) / n) * 2 + (r() - 0.5) * 0.04, side = u < 0 ? -1 : 1, e = Math.sqrt(Math.max(0, 1 - u * u));
    let ox, oy, dx, dy, endY;
    if (where === 'back') {
      ox = dcx + u * dRX; oy = dcy + dRY * 0.2 - e * dRY * 0.6; dx = u; dy = -0.3 + (1 - Math.abs(u)) * 1.1;
      endY = base - 4 - r() * 24 - e * 8;
    } else if (where === 'top') {
      ox = dcx + u * dRX * 0.9; oy = dcy - e * dRY * 0.95 + 2; dx = u * 0.7 + side * 0.45; dy = -0.3;
      endY = Math.abs(u) < 0.45 ? dcy + dRY * (0.6 + r() * 0.8) : base - 8 - r() * 26;
    } else {
      ox = dcx + u * dRX * 0.96; oy = dcy + e * dRY * 0.45; dx = u * 0.9; dy = 0.1;
      endY = Math.abs(u) < 0.42 ? oy + 18 + r() * 24 : base - 6 - r() * 24;
    }
    strand(ox, oy, dx, dy, endY, lit, dark);
  };
  for (let k = 0; k < 60; k++) fromCap(k, 60, 0.42, 0.12, 'back');   // the back curtain
  const T = new Pix(Wc, Hc);
  roots(T, r, cx, base, 12, 5, PALE_BARK, 1, { grain: 0.8 });
  const top = trunk(T, cx, base, base - 74 * sc, 13, 9, PALE_BARK, (t) => Math.sin(t * 2) * lean * 0.9 + t * 2, { flare: 6, seed: v, grain: 0.8 });
  for (let i = 0; i < 4; i++) {   // limbs arching up into the cap
    const a = -Math.PI * 0.85 + (i / 3) * Math.PI * 0.7;
    bough(T, r, top[0], top[1], dcx + Math.cos(a) * dRX * 0.78, dcy + Math.sin(a) * dRY * 0.5, 6, 2, PALE_BARK, 10, { seed: i, grain: 0.7 });
  }
  S.over(T);
  lumps(S, crownClumps(r, dcx, dcy, dRX * 0.92, dRY * 0.9, 0.55, 10), WILLOW, { seed: 40 + v, cast: 0.22, amp: 0.8, scale: 2.4 });
  dots(S, r, dcx - dRX * 0.2, dcy - dRY * 0.3, dRX * 0.8, dRY * 0.7, ['#c4e07c', '#b0d468'], 50);
  S.outline();
  for (let k = 0; k < 26; k++) fromCap(k, 26, 0.86, 0.22, 'front');   // the front curtain, lit
  for (let k = 0; k < 30; k++) fromCap(k, 30, 0.95, 0.22, 'top');
  const F = new Pix(Wc, Hc);
  groundShadow(F, cx + 14, base - 1, dRX * 1.45, 13, 0.3);
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

// A snowy pine: drooping tiers of dark needles, snow lying on every shoulder.
function pine(v) {
  const r = seeded(3000 + v * 29);
  const sc = [0.95, 1.02, 0.98, 1.05][v & 3];
  const Wc = 176, Hc = 248, cx = Wc / 2, base = Hc - 12;
  const S = new Pix(Wc, Hc);
  limb(S, cx - 6, base - 5, cx - 16, base + 1, 4, 1, PINE_BARK);
  limb(S, cx + 6, base - 5, cx + 15, base, 3.5, 1, PINE_BARK);
  trunk(S, cx, base, base - 70, 8, 5, PINE_BARK, () => 0, { flare: 4, seed: v });
  const n = 5 + (v & 1), hw0 = 70 * sc, tipY = base - 226 * sc, yb0 = base - 22;
  const step = (yb0 - tipY) / (n + 0.25);
  const owner = new Int8Array(Wc * Hc).fill(-1);
  for (let k = 0; k < n; k++) {
    const yb = yb0 - k * step, tierTop = k === n - 1 ? tipY : yb - step * 1.85;
    const hw = (hw0 * Math.pow(1 - k / (n + 0.35), 0.9) + 4) * (k === n - 1 ? 1 : 0.9 + r() * 0.18), tx = cx + (k === n - 1 ? 0 : (r() - 0.5) * 6);   // ragged, not a perfect cone
    const wAt = (y) => { const t = (y - tierTop) / (yb - tierTop); return t < 0 ? -1 : 0.06 + 0.94 * Math.pow(Math.min(1, t), 0.85); };
    for (let y = Math.floor(tierTop); y <= yb + 14; y++) for (let x = Math.floor(tx - hw - 6); x <= tx + hw + 6; x++) {
      const u = (x + 0.5 - tx) / hw, a = wAt(y);
      if (a < 0) continue;
      const fringe = (vn(x / 2.5, y / 2.5 + k * 7) - 0.5) * 0.12;
      if (Math.abs(u) > a + fringe) continue;
      const jag = ((Math.floor((x + k * 3) / 4)) % 2) * 3 + vn(x / 3, k * 5) * 4;
      const edge = yb - 7 * (1 - u * u) + 6 * u * u + jag;
      if (y > edge) continue;
      const near = edge - y;
      let l = 0.62 - u * 0.36 + (vn(x * 0.45 + y * 0.3, y * 0.55) - 0.5) * 0.5;
      if (near < 5) l -= 0.3;
      // snow: on the upper face of the tier, thickest on the lit left shoulder
      const fromTop = (() => { for (let d = 1; d <= 6; d++) if (Math.abs(u) > wAt(y - d) + fringe) return d; return 9; })();
      const snowy = fromTop <= 4 - Math.max(0, u) * 3 && vn(x / 4 + k, y / 3) > 0.28 && u < 0.75;
      S.set(x, y, snowy ? pick(SNOW, 0.85 - u * 0.5 - (fromTop > 2 ? 0.25 : 0), x, y) : pick(PINE, l, x, y));
      if (x >= 0 && y >= 0 && x < Wc && y < Hc) owner[y * Wc + x] = k;
    }
  }
  // snow lying along each tier just under the skirt of the tier above, thickest on the lit left
  for (let y = 3; y < Hc; y++) for (let x = 0; x < Wc; x++) {
    const k = owner[y * Wc + x];
    if (k < 0) continue;
    const u = (x + 0.5 - cx) / hw0;
    let d = 0;
    for (let e = 1; e <= 4; e++) if (owner[(y - e) * Wc + x] > k) { d = e; break; }
    if (!d || d > 3.5 - Math.max(0, u) * 4 || vn(x / 3.5 + k * 3, y / 2) < 0.3) continue;
    S.set(x, y, pick(SNOW, 0.95 - u * 0.6 - d * 0.12, x, y));
  }
  S.set(cx, tipY - 1, SNOW[3]); S.set(cx - 1, tipY, SNOW[2]);
  S.outline();
  const F = new Pix(Wc, Hc);
  groundShadow(F, cx + 14, base - 1, hw0 * 0.95, 11, 0.28, '#1a2838');
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

// Ashwood: a big dead tree of the Ashen Reach, charred black, its bark split by glowing seams.
function ashwood(v) {
  const r = seeded(4000 + v * 53);
  const Wc = 220, Hc = 212, cx = Wc / 2, base = Hc - 12;
  const S = new Pix(Wc, Hc);
  const tips = [];
  const branch = (x, y, ang, len, w, depth) => {
    const bendA = ang + (r() - 0.5) * 0.5;
    const mx = x + Math.cos(bendA) * len * 0.5, my = y + Math.sin(bendA) * len * 0.5;
    const ex = mx + Math.cos(ang) * len * 0.5, ey = my + Math.sin(ang) * len * 0.5;
    limb(S, x, y, mx, my, w, w * 0.84, ASH_BARK, { ember: true, seed: depth });
    limb(S, mx, my, ex, ey, w * 0.84, w * 0.68, ASH_BARK, { ember: true, seed: depth });
    if (depth <= 0 || w < 1.2) { tips.push([ex, ey]); return; }
    const kids = depth >= 3 && r() < 0.6 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const spread = (i - (kids - 1) / 2) * (0.6 + r() * 0.3);
      branch(ex, ey, ang + spread + (r() - 0.5) * 0.2, len * (0.64 + r() * 0.12), w * 0.64, depth - 1);
    }
  };
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    limb(S, cx + side * 4, base - 8, cx + side * (16 + r() * 14 + i * 3), base + 1 - r() * 3, 5 - i * 0.6, 1, ASH_BARK, { ember: true });
  }
  branch(cx, base, -Math.PI / 2 + (v % 2 ? 0.08 : -0.08), 66, 12, 4);
  for (const [x, y] of tips) {   // smouldering twig ends
    S.set(x, y, EMBER[3]); S.set(x, y - 1, EMBER[2]);
    if (r() < 0.5) S.set(x + 1, y - 3, EMBER[1]);
  }
  S.outline(0.55, 0.8);
  const F = new Pix(Wc, Hc);
  groundShadow(F, cx + 12, base - 1, 52, 11, 0.35, '#060404');
  for (let i = 0; i < 60; i++) {   // a drift of pale ash and a few live coals round the roots
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = cx + Math.cos(a) * d * 34, y = base - 1 + Math.sin(a) * d * 6;
    F.set(x, y, r() < 0.12 ? EMBER[2] : r() < 0.5 ? '#6a5e58' : '#4a403c');
  }
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

export function makeTree(v, type = 'tree') {
  v = (v | 0) & 3;
  if (type === 'pine') return pine(v);
  if (type === 'ashwood') return ashwood(v);
  if (type === 'willow') return willow(v);
  if (type === 'oak') return oak(v);
  return common(v);
}

// What is left after a tree is felled: a wide stump with its roots, rings showing on the cut.
const WOOD = ['#7a5432', '#9c7246', '#bc905c', '#d6ae78', '#ecca96'];
const CHAR = ['#1a1210', '#2a1e1a', '#3a2c26', '#4c3a30'];
// Each matches its tree: a wide furrowed oak stump, a white birch one, a willow already sending up
// new shoots, a pine with beads of resin and snow, and so on. v picks the plain tree's kind.
const PALE_WOOD = ['#8a7a5c', '#aa9a78', '#c8b896', '#e0d4b4', '#f2ead4'];
const CHERRY_WOOD = ['#6a2e22', '#8c4430', '#ac5e42', '#c87a58', '#e0a07a'];
export function makeStump(type, v = 0) {
  const kind = type === 'tree' ? ['beech', 'birch', 'apple', 'cherry'][(v | 0) & 3] : type;
  const wB = { oak: 18, willow: 13, pine: 9, ashwood: 12, beech: 11, birch: 8, apple: 9, cherry: 10 }[kind] || 11;
  const bark = { oak: OAK_BARK, willow: PALE_BARK, pine: PINE_BARK, ashwood: ASH_BARK, beech: BEECH_BARK, birch: BIRCH_BARK, apple: APPLE_BARK, cherry: CHERRY_BARK }[kind] || BARK;
  const grain = { oak: 0.95, willow: 0.8, beech: 0.3, birch: 0.25, cherry: 0.4 }[kind] ?? 0.55;
  const Wc = 104, Hc = 72, cx = Wc / 2, base = Hc - 12, hgt = kind === 'pine' ? 12 : kind === 'birch' ? 18 : 14;
  const r = seeded(5000 + wB);
  const S = new Pix(Wc, Hc);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    limb(S, cx + side * wB * 0.5, base - 6 + i, cx + side * (wB + 8 + i * 4) * (kind === 'oak' ? 1.2 : 1), base + 1, (kind === 'oak' ? 7 : 5) - i, 1.2, bark, { ember: type === 'ashwood', grain });
  }
  for (let y = base - hgt; y <= base; y++) {
    const t = (base - y) / hgt, w = wB + 4 * (1 - t) ** 4;
    for (let x = Math.floor(cx - w); x <= cx + w; x++) {
      const u = (x + 0.5 - cx) / w;
      let l = 0.6 - u * 0.42 + (vn(x * 0.55, y * 0.1) - 0.5) * grain;
      if (u > 0.72) l -= 0.22;
      S.set(x, y, pick(bark, l, x, y));
    }
  }
  if (kind === 'birch' || kind === 'cherry') {   // birch's black dashes, cherry's pale bands
    for (let y = base - 3; y > base - hgt; y -= 3 + Math.floor(r() * 3)) {
      const len = 3 + r() * 6, x0 = cx - wB + 1 + r() * (wB * 2 - len - 2);
      for (let x = Math.floor(x0); x < x0 + len; x++) if (S.a(x, y)) S.set(x, y, kind === 'birch' ? '#2a2422' : x < cx ? '#a87a66' : '#7a5446');
    }
  }
  if (kind === 'birch') for (let y = base - 10; y <= base + 2; y++) for (let x = cx - 30; x <= cx + 30; x++) {
    if (S.a(x, y) && base - y < 2 + vn(x * 0.3, y * 0.2) * 9) S.set(x, y, pick(['#14100e', '#221c19', '#342c27', '#4a403a'], 0.55 - (x - cx) * 0.03, x, y));
  }
  // the cut face, with growth rings and a split
  const ty = base - hgt, rx = wB + 0.5, ry = wB * 0.42;
  const ring = type === 'ashwood' ? CHAR : kind === 'cherry' ? CHERRY_WOOD : kind === 'birch' || kind === 'willow' || kind === 'beech' ? PALE_WOOD : WOOD;
  for (let y = Math.floor(ty - ry); y <= ty + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - ty) / ry, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1) continue;
    if (d > 0.86) { S.set(x, y, pick(bark, 0.75 - dx * 0.3, x, y)); continue; }
    const rings = Math.floor(d * wB * 0.42 + vn(x * 0.3, y * 0.3) * 0.9) % 2;
    let l = 0.7 - dx * 0.2 - dy * 0.15 - rings * 0.22 - (d < 0.15 ? 0.25 : 0);
    if (Math.abs(dy * 0.4 - dx * 0.9) < 0.07 && dx > 0.05) l -= 0.4;   // a split from the heart
    S.set(x, y, pick(ring, l, x, y));
    if (type === 'ashwood' && Math.abs(d - 0.62) < 0.05) S.set(x, y, EMBER[2]);
  }
  if (kind === 'pine') for (let i = 0; i < 4; i++) {   // beads of amber resin weeping from the cut
    const x = cx - rx * 0.7 + r() * rx * 1.4, y = ty + ry * 0.6 + r() * 3;
    S.set(x, y, '#c87a18'); S.set(x, y + 1, '#e8a030'); if (r() < 0.6) S.set(x, y + 2, '#f6cc6a');
  }
  if (kind === 'pine') {   // snow on the cut and the roots
    for (let y = Math.floor(ty - ry); y <= ty + 1; y++) for (let x = Math.floor(cx - rx); x <= cx + rx * 0.3; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - ty) / ry;
      if (dx * dx + dy * dy < 0.8 && vn(x / 3, y / 2) > 0.42) S.set(x, y, pick(SNOW, 0.8 - dx * 0.3, x, y));
    }
  }
  S.outline();
  if (kind === 'willow') for (let i = 0; i < 7; i++) {   // willows sprout again from the stump
    const a = (i / 6 - 0.5) * 1.6 + (r() - 0.5) * 0.2, len = 8 + r() * 10;
    let x = cx + Math.sin(a) * rx * 0.85, y = ty - Math.cos(a) * ry * 0.3;
    for (let k = 0; k < len; k++) {
      x += Math.sin(a) * 0.6 + (k > len * 0.6 ? Math.sin(a) * 0.4 : 0); y -= k > len * 0.7 ? 0.3 : 1;
      S.set(x, y, pick(WILLOW, 0.75 - (x - cx) / 40 - k / len * 0.2, Math.round(x), Math.round(y)));
      if (k > 3 && k % 2) S.set(x + (k % 4 === 1 ? 1 : -1), y, pick(WILLOW, 0.9 - (x - cx) / 40, Math.round(x), Math.round(y)));
    }
  }
  const F = new Pix(Wc, Hc);
  groundShadow(F, cx + 6, base, wB + 14, 5.5, 0.3);
  for (let i = 0; i < 7; i++) {   // wood chips in the grass
    const x = cx + (r() - 0.5) * 70, y = base - 2 + r() * 8;
    const col = type === 'ashwood' ? '#4a3c35' : kind === 'birch' ? (r() < 0.5 ? '#f2efe8' : '#e0d4b4') : r() < 0.5 ? '#e0bc88' : '#c49a64';
    F.set(x, y, col); F.set(x + 1, y, col); F.set(x + 1, y + 1, '#7a5432');
  }
  return { img: F.over(S).canvas(), ax: cx / 2, ay: base / 2 };
}

// ---------- ore rocks ----------
const STONE = ['#1a1614', '#2c2522', '#423833', '#5a4e46', '#74665c', '#918274', '#b2a292'];
const FROST_STONE = ['#181c26', '#2a313e', '#424c5a', '#5e6a7a', '#808c9c', '#a8b4c2', '#d2dce6'];
const BASALT = ['#0c0909', '#171211', '#231b19', '#312624', '#40332f', '#52433c', '#665448'];
const DEEP_STONE = ['#0b0d15', '#141824', '#1f2535', '#2c3448', '#3c4660', '#50607c', '#6a7c98'];
const COPPER = ['#4a1e0c', '#7a3a16', '#a85a24', '#d27c34', '#f2a456', '#ffd6a0'];
const ESSENCE = ['#2c2c5a', '#4a4a8a', '#7a80c4', '#aab4ec', '#dfe6ff'];
const ICE = ['#173352', '#2e6090', '#5c98cc', '#9ad0f4', '#e6f8ff'];
const VIOLET = ['#241240', '#432672', '#7248b2', '#a886e6', '#efe0ff'];
const CYAN = ['#0c3444', '#18637a', '#28a2bc', '#76e0f2', '#e4ffff'];

const ROCK_SHAPES = [
  [[16, 54, 12, 9], [36, 44, 25, 19], [55, 56, 12, 8]],
  [[18, 57, 11, 7], [34, 42, 22, 20], [53, 51, 14, 12]],
  [[50, 58, 10, 6], [38, 46, 27, 17], [19, 51, 13, 11]],
];
// A crystal prism standing up from (x, yb): a lit left face, a dark right face and a bright tip.
function crystal(P, x, yb, h, w, lean, pal, broken = false) {
  for (let k = 0; k <= h; k++) {
    const y = yb - k, cx = x + lean * k;
    const hw = broken ? w : w * Math.min(1, (h - k) / (h * 0.38) + 0.08);
    for (let i = Math.floor(-hw); i <= hw; i++) {
      const f = i / Math.max(1, hw);
      let c = f < -0.25 ? 3 : f > 0.3 ? 1 : 2;
      if (Math.abs(i) >= Math.floor(hw)) c = f < 0 ? 2 : 0;
      if (broken && k === h) c = 4;
      P.set(cx + i, y, pal[c]);
    }
    if (!broken && k > 2 && k < h * 0.7 && k % 4 === 1) P.set(cx - Math.floor(hw * 0.5), y, pal[4]);   // glint
  }
  if (!broken) P.set(x + lean * (h + 1), yb - h - 1, pal[4]);
}
function nugget(P, x, y, rad, pal) {
  for (let j = -rad; j <= rad; j++) for (let i = -rad - 1; i <= rad + 1; i++) {
    const d = (i / (rad + 1)) ** 2 + (j / rad) ** 2;
    if (d > 1) continue;
    const l = 0.55 - i / (rad * 3) - j / (rad * 2.2) + (1 - d) * 0.25;
    P.set(x + i, y + j, pick(pal, l, x + i, y + j));
  }
  P.set(x - Math.ceil(rad / 2), y - Math.ceil(rad / 2), pal[pal.length - 1]);
}

export function makeRock(type, v, empty) {
  v = Math.abs(v | 0) % 3;
  const r = seeded(6000 + v * 71 + type.length * 7);
  const pal = type === 'frost' ? FROST_STONE : type === 'ember' ? BASALT : type === 'deepcrystal' ? DEEP_STONE : STONE;
  const Wc = 72, Hc = 76, base = 66;
  const S = new Pix(Wc, Hc);
  const lst = ROCK_SHAPES[v].map(([x, y, rx, ry]) => ({ x, y: y + 2, r: rx, ry, amb: rx > 20 ? 0.04 : -0.02 })).sort((a, b) => b.r - a.r);
  const facet = (x, y) => (Math.round(vn(x / 7 + v * 5, y / 6) * 5) / 5 - 0.5) * 0.4 + (vn(x / 1.8, y / 1.8) - 0.5) * 0.12;
  lumps(S, lst, pal, { amp: 0.16, scale: 5, tex: facet, cast: 0.2, seed: v * 3 + 1 });
  const inRock = (x, y) => S.a(x, y) === 255;
  // cracks, with a lit lip under each, and bright rims on the lit edges
  for (let y = 0; y < Hc; y++) for (let x = 0; x < Wc; x++) {
    if (!inRock(x, y)) continue;
    const c = Math.abs(vn(x / 8 + 3 + v, y / 8) - 0.5);
    if (c < 0.02 && inRock(x, y + 3) && inRock(x + 2, y)) { S.set(x, y, pal[0]); if (inRock(x, y + 1)) S.set(x, y + 1, pal[4]); }
    else if (!inRock(x - 1, y - 1) && !inRock(x, y - 2)) S.set(x, y, pal[5]);
  }
  // pebbles at the foot
  for (const [x, y, s] of [[8, base - 1, 2], [62, base - 2, 2], [27, base + 1, 1.5]]) nugget(S, x, y, s, pal.slice(1, 6));
  // spots on the rock's face where ore can sit: inside, not on the very edge
  const faces = [];
  for (let k = 0; k < 400 && faces.length < 9; k++) {
    const x = 14 + Math.floor(r() * 44), y = 24 + Math.floor(r() * 34);
    if (inRock(x, y) && inRock(x - 4, y - 4) && inRock(x + 4, y + 4) && inRock(x, y - 5) && !faces.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 9)) faces.push([x, y]);
  }
  const top = (x) => { for (let y = 0; y < Hc; y++) if (inRock(x, y)) return y; return Hc; };
  if (type === 'copper') {
    for (const [x, y] of faces.slice(0, 7)) {
      if (empty) { nugget(S, x, y, 2, pal.slice(0, 3)); continue; }   // the pits the ore came out of
      nugget(S, x, y, 2 + Math.floor(r() * 2), COPPER);
      if (r() < 0.6) S.set(x + 4, y + 2, '#3fa58a');   // a speck of green
    }
  } else if (type === 'essence') {
    const xs = [22, 31, 41, 49].map((x) => x + v * 2 - 2);
    xs.forEach((x, i) => {
      const yb = top(x) + 8, h = [13, 20, 15, 9][(i + v) % 4];
      crystal(S, x, yb, empty ? 3 : h, i === 1 ? 4 : 3, (i - 1.5) * 0.12, ESSENCE, empty);
    });
  } else if (type === 'frost') {
    for (let x = 0; x < Wc; x++) {   // a snow cap
      const t = top(x);
      for (let y = t; y < t + 5 + vn(x / 4, v) * 5; y++) if (inRock(x, y)) S.set(x, y, pick(SNOW, 0.95 - (y - t) * 0.07 - (x - 36) / 90, x, y));
    }
    [[24, 16, 3, -0.2], [34, 22, 4, 0], [45, 14, 3, 0.25], [29, 9, 2, -0.3]].forEach(([x, h, w, lean]) => {
      crystal(S, x + v, top(x + v) + 12, empty ? 2 : h, w, lean, ICE, empty);
    });
  } else if (type === 'ember') {
    for (let y = 0; y < Hc; y++) for (let x = 0; x < Wc; x++) {   // seams in the basalt, glowing or cooled
      if (!inRock(x, y) || !inRock(x, y + 3)) continue;
      const c = Math.abs(vn(x / 6 + 11, y / 5 + v) - 0.5);
      if (c < 0.035) S.set(x, y, empty ? '#3a1c16' : EMBER[c < 0.015 ? 3 : 2]);
    }
    if (!empty) for (const [x, y] of faces.slice(0, 5)) nugget(S, x, y, 2 + Math.floor(r() * 2), EMBER);
  } else if (type === 'deepcrystal') {
    [[20, 16, 3, -0.22, VIOLET], [29, 26, 4, -0.06, CYAN], [38, 21, 4, 0.1, VIOLET], [48, 14, 3, 0.25, CYAN], [26, 9, 2, -0.3, CYAN]].forEach(([x, h, w, lean, P2]) => {
      crystal(S, x + v * 2, top(x + v * 2) + 12, empty ? 3 : h, w, lean, P2, empty);
    });
  }
  S.outline();
  const F = new Pix(Wc, Hc);
  groundShadow(F, 38, base - 1, 32, 7, type === 'deepcrystal' ? 0.45 : 0.38);
  if (!empty && (type === 'ember' || type === 'deepcrystal')) {   // a faint glow on the ground round the ore
    const col = type === 'ember' ? '#ff7a2a' : '#7ac8ff';
    for (let y = 10; y < Hc; y++) for (let x = 0; x < Wc; x++) {
      const d = ((x - 36) / 36) ** 2 + ((y - 44) / 28) ** 2;
      if (d < 1 && BAYER[(y & 3) * 4 + (x & 3)] / 16 > d) F.set(x, y, col, 0.12);
    }
  }
  return { img: F.over(S).canvas(), ax: 18, ay: base / 2 };
}

// ---------- glowcaps (the Deeps) ----------
const GLOW = ['#0e3432', '#155452', '#1f7a72', '#36a698', '#6ed6c2', '#c4fdee'];
const STALK = ['#56523f', '#7e7a64', '#a8a48a', '#cecab0', '#ecead6'];
const MOSS = ['#0c1a18', '#132824', '#1c3a32', '#285044'];
const CAPS = [
  [[20, 22, 10, -0.08], [39, 30, 7.5, 0.1], [29, 38, 5, 0]],
  [[29, 18, 11, 0.04], [45, 32, 6, 0.14], [13, 32, 6.5, -0.12], [35, 40, 4, 0]],
  [[22, 28, 8.5, -0.1], [39, 22, 9.5, 0.08], [31, 41, 3.5, 0], [12, 40, 3, -0.1]],
];
export function makeGlowcap(v, picked) {
  v = Math.abs(v | 0) % 3;
  const r = seeded(7000 + v * 13 + (picked ? 1 : 0));
  const Wc = 60, Hc = 56, base = 46;
  const S = new Pix(Wc, Hc), F = new Pix(Wc, Hc);
  groundShadow(F, 32, base + 1, 25, 5, 0.4, '#020406');
  for (let y = base - 5; y <= base + 5; y++) for (let x = 6; x < 56; x++) {   // a mossy patch
    const d = ((x - 31) / 25) ** 2 + ((y - base) / 5) ** 2;
    if (d < 1 && vn(x / 3, y / 2) > 0.3 + d * 0.3) F.set(x, y, pick(MOSS, 0.7 - d * 0.6 + (vn(x, y) - 0.5) * 0.4, x, y));
  }
  const caps = [...CAPS[v]].sort((a, b) => b[2] - a[2]);
  if (!picked) {
    for (const [x, y, rad] of caps) {   // the glow round each cap
      const R = rad * 2.3;
      for (let yy = Math.floor(y - R); yy <= y + R; yy++) for (let xx = Math.floor(x - R); xx <= x + R; xx++) {
        const d = Math.hypot(xx - x, (yy - y) * 1.2) / R;
        if (d < 1 && BAYER[(yy & 3) * 4 + (xx & 3)] / 16 > d * d) F.set(xx, yy, '#5ae0c8', 0.16 * (1 - d) + 0.04);
      }
    }
  }
  for (const [x, y, rad, lean] of caps) {
    if (picked) {   // a cut stalk, and a tiny new button pushing up beside it
      const sw = Math.max(1.5, rad * 0.28), sh = 3 + rad * 0.3;
      limb(S, x, base, x, base - sh, sw + 0.5, sw, STALK);
      for (let i = -Math.floor(sw); i <= sw; i++) S.set(x + i, base - sh - 1, i < 0 ? STALK[4] : STALK[3]);
      const bx = x + (rad > 6 ? 5 : -4), by = base - 2;
      limb(S, bx, base, bx, by, 1, 1, STALK);
      for (let j = -2; j <= 0; j++) for (let i = -2; i <= 2; i++) if (i * i / 6 + j * j / 3 <= 1) S.set(bx + i, by + j, pick(GLOW, 0.6 - i * 0.1 - j * 0.1, bx + i, by + j));
      continue;
    }
    const sw = Math.max(1.5, rad * 0.3), topX = x + lean * (base - y);
    limb(S, x, base, topX, y + 2, sw + 0.8, sw, STALK);
    const ry = rad * 0.66;
    for (let j = Math.floor(-ry); j <= Math.ceil(rad * 0.26); j++) for (let i = Math.floor(-rad - 1); i <= rad + 1; i++) {
      const X = Math.round(topX) + i, Y = Math.round(y) + j;
      if (j <= 0) {   // the dome
        const d = (i / rad) ** 2 + (j / ry) ** 2 + (vn(X / 2, Y / 2) - 0.5) * 0.12;
        if (d > 1) continue;
        let l = 0.58 - (i / rad) * 0.3 - (j / ry) * 0.3 + (1 - d) * 0.15;
        if (j >= -1) l -= 0.25;   // the rim turns under
        S.set(X, Y, pick(GLOW, l, X, Y));
      } else {        // gills under the brim
        const w = rad * (1 - j / (rad * 0.3));
        if (Math.abs(i) > w) continue;
        S.set(X, Y, (i + 40) % 2 ? '#0c2c2a' : '#18504a');
      }
    }
    for (let k = 0; k < Math.round(rad / 2) + 1; k++) {   // glowing spots
      const a = -Math.PI * (0.15 + r() * 0.7), d = 0.25 + r() * 0.55;
      const X = Math.round(topX + Math.cos(a) * rad * d), Y = Math.round(y + Math.sin(a) * ry * d);
      S.set(X, Y, '#f0fffa'); S.set(X + 1, Y, '#a8f4e2');
    }
  }
  for (const [x, y] of [[8, base - 2], [52, base - 1], [26, base + 1]]) {   // little sprouts
    S.set(x, y, STALK[3]); S.set(x, y - 1, STALK[3]); S.set(x, y - 2, picked ? GLOW[2] : GLOW[4]);
  }
  S.outline(0.5, 0.8);
  if (!picked) for (let i = 0; i < 6; i++) F.set(6 + r() * 48, 4 + r() * 26, '#b4fff0', 0.75);   // drifting spores
  return { img: F.over(S).canvas(), ax: 15, ay: base / 2 };
}

// ---------- fishing spots ----------
// Drawn live on the world canvas (scaled to 2 detail pixels per world pixel), so half-pixel steps
// give the fine detail: a dark shoal, fish circling under it, rings spreading, glints, and now and
// then a fish leaping out with a splash.
export function drawSpot(ctx, s, sx, sy, now) {
  const q = (v) => Math.round(v * 2) / 2;
  const dot = (x, y, w = 0.5, h = 0.5) => ctx.fillRect(q(x), q(y), w, h);
  const t = now / 1000 + s.ph;
  // the shoal: water darkened where the fish gather
  ctx.fillStyle = 'rgba(6,26,52,0.3)';
  for (let j = -2.5; j <= 2.5; j += 0.5) {
    const w = Math.sqrt(Math.max(0, 1 - (j / 3) ** 2)) * (7 + Math.sin(t * 0.7 + j) * 0.5);
    ctx.fillRect(q(sx - w), q(sy + j), q(w * 2), 0.5);
  }
  // fish circling just under the surface
  for (let k = 0; k < 3; k++) {
    const sp = (0.8 + k * 0.22) * (k % 2 ? -1 : 1), a = t * sp + k * 2.1;
    const fx = sx + Math.cos(a) * (2.5 + k * 1.3), fy = sy + Math.sin(a) * (1 + k * 0.35);
    const dir = -Math.sin(a) * sp > 0 ? 1 : -1;
    ctx.fillStyle = 'rgba(8,28,54,0.65)';
    ctx.fillRect(q(fx - 1.5), q(fy), 3, 0.5);
    ctx.fillRect(q(fx - 1), q(fy - 0.5), 2, 0.5);
    ctx.fillRect(q(fx - dir * 2), q(fy - 0.5), 0.5, 1.5);
  }
  // rings spreading out, broken here and there
  for (let k = 0; k < 3; k++) {
    const a = (t / 1.7 + k / 3) % 1, r = 1.5 + a * 8, n = Math.round(16 + r * 5);
    ctx.fillStyle = `rgba(232,246,255,${(0.95 * (1 - a * a)).toFixed(3)})`;
    for (let i = 0; i < n; i++) {
      const g = (i / n) * Math.PI * 2;
      if (Math.sin(g * 3 + k * 2 + s.ph) > 0.55) continue;
      dot(sx + Math.cos(g) * r - 0.25, sy + Math.sin(g) * r * 0.42, 1, 0.5);
    }
  }
  // sparkles and a bubble or two
  for (let i = 0; i < 3; i++) {
    const p = (t * 1.1 + i * 0.37) % 1, cyc = Math.floor(t * 1.1 + i * 0.37);
    if (p > 0.3) continue;
    ctx.fillStyle = p < 0.15 ? '#ffffff' : '#bfe2fa';
    const x = sx + Math.sin(cyc * 7.1 + i * 3) * 5, y = sy + Math.cos(cyc * 4.3 + i) * 1.8;
    dot(x, y); if (p < 0.12) { dot(x - 0.5, y); dot(x + 0.5, y); dot(x, y - 0.5); dot(x, y + 0.5); }
  }
  // a fish leaps now and then
  const period = 4.6, j = (t * 0.85 + s.ph * 0.37) % period;
  const leap = Math.floor((t * 0.85 + s.ph * 0.37) / period), dir = leap % 2 ? 1 : -1;
  if (j < 0.7) {
    const k = j / 0.7, fx = sx - dir * 4.5 + dir * k * 9, fy = sy - 0.5 - Math.sin(k * Math.PI) * 8;
    const up = k < 0.5 ? -0.5 : 0.5;
    ctx.fillStyle = '#9aaab8'; ctx.fillRect(q(fx - 1.5), q(fy), 3, 0.5); ctx.fillRect(q(fx - dir * 2), q(fy - up), 0.5, 1);
    ctx.fillStyle = '#e8f2fa'; ctx.fillRect(q(fx - 1 + (dir > 0 ? 0.5 : 0)), q(fy - 0.5), 2, 0.5);
    ctx.fillStyle = '#3a4a5a'; dot(fx + dir * 1, fy);
  }
  if (j < 0.25 || (j > 0.62 && j < 0.95)) {   // splashes where it left and where it lands
    const at = j < 0.25 ? sx - dir * 4.5 : sx + dir * 4.5, k = j < 0.25 ? j / 0.25 : (j - 0.62) / 0.33;
    ctx.fillStyle = `rgba(240,250,255,${(0.95 * (1 - k)).toFixed(3)})`;
    for (let d = -2; d <= 2; d++) dot(at + d * (0.8 + k * 1.2), sy - Math.sin(k * Math.PI) * (2 - Math.abs(d) * 0.6) - 0.5);
    for (let g = 0; g < 10; g++) dot(at + Math.cos(g * 0.63) * (1 + k * 3), sy + Math.sin(g * 0.63) * (0.5 + k * 1.2));
  }
}
