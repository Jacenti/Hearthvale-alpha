// Sprite overhaul: buildings and town furniture. Anything exported here replaces the old maker of
// the same name in render.js (makeBuilding, makeWell, makeSign, makeBench, makeStall, makeDoor, makeLantern).
// Every canvas here is .hd: drawn at 2 detail pixels per world pixel. All coordinates inside the
// painters below are detail pixels; x, y, ax, ay and lights in the returned objects are world pixels.
import { TILE } from '/shared/map.js';

const S = 2;   // detail pixels per world pixel

// ---------- helpers ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function rnd(a) { a = Math.sin(a * 12.9898) * 43758.5453; return a - Math.floor(a); }
function h2(i, j) { return rnd(i * 127.1 + j * 311.7); }
function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j) + (h2(i + 1, j) - h2(i, j)) * sx;
  const b = h2(i, j + 1) + (h2(i + 1, j + 1) - h2(i, j + 1)) * sx;
  return a + (b - a) * sy;
}
function pickI(n, v, x, y) {
  v = v * n + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5);
  return Math.max(0, Math.min(n - 1, Math.floor(v)));
}
const ramp = (pal, v, x, y) => pal[pickI(pal.length, v, x, y)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const RGB = new Map();
function rgb(c) {
  let v = RGB.get(c);
  if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; RGB.set(c, v); }
  return v;
}

// A small pixel buffer: fast to paint per pixel, with alpha blending, turned into an .hd canvas at the end.
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  a(x, y) { x = Math.floor(x); y = Math.floor(y); return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  set(x, y, col, a = 1) {
    x = Math.floor(x); y = Math.floor(y);
    if (!col || !this.in(x, y) || a <= 0) return;
    const [r, g, b] = rgb(col), d = this.d, k = (y * this.w + x) * 4;
    if (a >= 1) { d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255; return; }
    const da = d[k + 3] / 255, oa = a + da * (1 - a);
    d[k] = (r * a + d[k] * da * (1 - a)) / oa;
    d[k + 1] = (g * a + d[k + 1] * da * (1 - a)) / oa;
    d[k + 2] = (b * a + d[k + 2] * da * (1 - a)) / oa;
    d[k + 3] = oa * 255;
  }
  // Tint only what is already painted (for shading a wall without spilling onto the ground)
  tint(x, y, col, a) { if (this.a(x, y) > 0) this.set(x, y, col, a); }
  rect(x, y, w, h, col, a = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col, a); }
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h; c.hd = true;
    c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return c;
  }
}

// A soft, dithered shadow on the ground
function shadow(P, cx, cy, rx, ry, a = 0.32) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
    if (d > 1) continue;
    P.set(x, y, '#0e140a', a * (d < 0.4 ? 1 : d < 0.75 ? 0.72 : 0.42));
  }
}
// A shaded ball lit from the top left
function ball(P, cx, cy, rx, ry, pal, amb = 0) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
    if (d > 1) continue;
    const nz = Math.sqrt(1 - d);
    P.set(x, y, ramp(pal, (nx * -0.55 + ny * -0.65 + nz * 0.55 + 0.35 + amb) / 1.45, x, y));
  }
}
// A thick line, shaded across its width (light on the first edge)
function stick(P, x0, y0, x1, y1, w, pal, v0 = 0.5) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    for (let k = 0; k < w; k++) {
      const o = k - (w - 1) / 2, f = w > 1 ? k / (w - 1) : 0.5;
      P.set(Math.round(x + nx / l * o), Math.round(y + ny / l * o), ramp(pal, v0 + 0.3 - f * 0.6, Math.round(x), Math.round(y)));
    }
  }
}

// ---------- palettes ----------
const ROOF = {
  clay: ['#2e0e0c', '#4a1712', '#68221a', '#862f20', '#a3402a', '#bf5636', '#d87248', '#ec9460'],
  slate: ['#10141f', '#182033', '#223049', '#2e4060', '#3c5378', '#4f6a92', '#6886ac', '#8aa4c4'],
  moss: ['#101c10', '#182a17', '#22391f', '#2e4a28', '#3c5e32', '#4e743e', '#668c4e', '#86a866'],
  thatch: ['#3a2810', '#523a16', '#6c4e1e', '#886428', '#a47c34', '#be9644', '#d6b05a', '#e8c978'],
  gold: ['#3e2806', '#5a3c0a', '#7a5410', '#9c6e18', '#bc8a24', '#d8a836', '#eec65a', '#fde494'],
  smithy: ['#121216', '#1a1a22', '#24242e', '#30303c', '#3e3e4c', '#50505f', '#666676', '#82828f'],
};
const PLASTER = ['#8a7c64', '#a09276', '#b6a888', '#c8bc9c', '#d8ceb0', '#e6dec4'];
const WOOD = ['#22140a', '#341f10', '#4a2e18', '#603e22', '#7a522e', '#94683c', '#b0844e'];
const STONE = ['#33302b', '#46423b', '#5a554c', '#6e685d', '#837c6f', '#999183', '#b2aa9a'];
const BRICK = ['#3a1810', '#552418', '#6e3020', '#863c28', '#9c4c32', '#b46444'];
const ASHLAR = ['#6a6252', '#847c6a', '#a09884', '#b8b09c', '#ccc5b2', '#dedac9', '#eeeadd'];
const MARBLE = ['#6e6a5e', '#8a8678', '#a8a496', '#c4c0b2', '#dcd8cc', '#eeeade', '#fbf9f2'];
const IRON = ['#0e0e12', '#1c1c24', '#2c2c38', '#424252', '#5e5e72', '#86869c', '#b8b8ca'];
const GOLD = ['#4a3008', '#6e4c0e', '#946a16', '#b88a22', '#d8aa34', '#f0c852', '#fff0a8'];
const GLASS = ['#6a3414', '#a45a24', '#d48a38', '#f0b058', '#ffd482', '#fff0bc'];
const LEAVES = ['#1e3a18', '#2e5424', '#447030', '#5e8c3e'];
const SHUTTERS = [
  ['#16301e', '#24482c', '#33603a', '#46784a', '#5e9460'],
  ['#162238', '#20365a', '#2c4a78', '#3e6296', '#567eb2'],
  ['#2e100c', '#4a1c14', '#682a1e', '#86402c', '#a45a40'],
  ['#3a3416', '#58501e', '#766c2a', '#948a3a', '#b2a650'],
];
const SKIN = [['#7a4630', '#a86a4a', '#d0946c', '#ecbc92', '#fcd8b4'], ['#4a2a1a', '#6a3e26', '#8c5634', '#aa7048', '#c48c60'], ['#86523a', '#b27a58', '#d8a47e', '#f2c8a2', '#ffe2c6']];

// ---------- building parts ----------
// Wall fillers: each paints the rectangle [x0, x1) x [y0, y1).
function wallPlaster(P, x0, x1, y0, y1, seed) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let v = 0.62 + (vn(x / 5 + seed, y / 5) - 0.5) * 0.28 + (rnd(x * 3.1 + y * 7.7) - 0.5) * 0.12;
    P.set(x, y, ramp(PLASTER, v, x, y));
  }
  // a patch where the plaster has fallen away and the bricks show
  const bx = x0 + 8 + Math.floor(rnd(seed * 3.3) * Math.max(1, x1 - x0 - 30)), by = y0 + 14 + Math.floor(rnd(seed * 5.1) * Math.max(1, y1 - y0 - 30));
  for (let y = by; y < by + 9; y++) for (let x = bx; x < bx + 12; x++) {
    const nx = (x - bx - 6) / 6, ny = (y - by - 4.5) / 4.5;
    if (nx * nx + ny * ny > 1 - rnd(x * 1.3 + y) * 0.35) continue;
    const row = Math.floor((y - by) / 3), mort = (y - by) % 3 === 2 || (x + (row % 2) * 3) % 6 === 5;
    P.set(x, y, mort ? PLASTER[1] : BRICK[3 + (rnd(x + row) > 0.5 ? 1 : 0)]);
  }
}
function wallStone(P, x0, x1, y0, y1, seed, pal = STONE) {
  let yy = y1, row = 0;
  while (yy > y0) {
    const h = 7 + Math.floor(rnd(seed + row * 3.7) * 4), cy0 = Math.max(y0, yy - h), cy1 = yy;
    let x = x0 - Math.floor(rnd(seed + row * 9.1) * 12), k = 0;
    while (x < x1) {
      const sw = 10 + Math.floor(rnd(seed + row * 31 + k * 7.3) * 12), sx0 = x, sx1 = x + sw;
      const tone = rnd(seed * 1.7 + row * 17 + k * 5.1);
      for (let y = cy0; y < cy1; y++) for (let xx = Math.max(x0, sx0); xx < Math.min(x1, sx1); xx++) {
        const ex = Math.min(xx - sx0, sx1 - 2 - xx), ey = Math.min(y - cy0, cy1 - 2 - y);
        if (y === cy1 - 1 || xx === sx1 - 1 || (ex < 1 && ey < 1)) { P.set(xx, y, pal[0]); continue; }
        let v = 0.38 + tone * 0.3 + (vn(xx / 3, y / 3) - 0.5) * 0.2;
        if (y === cy0 || xx === sx0) v += 0.22;
        if (y === cy1 - 2 || xx === sx1 - 2) v -= 0.2;
        P.set(xx, y, ramp(pal.slice(1), v, xx, y));
      }
      x = sx1; k++;
    }
    yy = cy0; row++;
  }
}
function wallBrick(P, x0, x1, y0, y1, seed) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const row = Math.floor((y1 - 1 - y) / 6), fy = (y1 - 1 - y) % 6, off = (row % 2) * 7;
    const fx = (x - x0 + off) % 14, id = Math.floor((x - x0 + off) / 14) * 7 + row * 131 + seed;
    if (fy === 0 || fx === 13) { P.set(x, y, '#4a3a32'); continue; }
    let v = 0.3 + rnd(id) * 0.45 + (rnd(x * 2.3 + y * 5.1) - 0.5) * 0.12;
    if (fy === 5) v += 0.2;
    if (fy === 1) v -= 0.18;
    P.set(x, y, ramp(BRICK, v, x, y));
  }
}
function wallAshlar(P, x0, x1, y0, y1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const row = Math.floor((y1 - 1 - y) / 10), fy = (y1 - 1 - y) % 10, off = (row % 2) * 13;
    const fx = (x - x0 + off) % 26, id = Math.floor((x - x0 + off) / 26) * 7 + row * 31;
    if (fy === 0 || fx === 25) { P.set(x, y, ASHLAR[1]); continue; }
    let v = 0.55 + rnd(id) * 0.2 + (vn(x / 4, y / 4) - 0.5) * 0.12;
    if (fy === 9 || fx === 0) v += 0.22;
    if (fy === 1 || fx === 24) v -= 0.2;
    P.set(x, y, ramp(ASHLAR, v, x, y));
  }
}
// A timber beam, vertical or horizontal, shaded across its width with a little grain
function beam(P, x, y, w, h, vert, v0 = 0.5) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = vert ? i : j, n = vert ? w : h;
    let v = v0 + (k === 0 ? 0.25 : k === n - 1 ? -0.3 : 0) + (vn(vert ? i * 2 : (x + i) / 6, vert ? (y + j) / 6 : j * 2) - 0.5) * 0.25;
    P.set(x + i, y + j, ramp(WOOD, v, x + i, y + j));
  }
}
function timberFrame(P, x0, x1, y0, y1, seed) {
  const mid = Math.round(y0 + (y1 - y0) * 0.42);
  beam(P, x0, y0, x1 - x0, 6, false, 0.45);
  beam(P, x0, mid, x1 - x0, 4, false, 0.5);
  const posts = [x0];
  for (let x = x0 + TILE * S; x < x1 - 12; x += TILE * S) posts.push(x - 3);
  posts.push(x1 - 6);
  // braces in the lower bays, leaning alternately
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i] + 6, b = posts[i + 1];
    if (b - a < 10) continue;
    if (i % 2) stick(P, a + 1, y1 - 2, b - 2, mid + 4, 4, WOOD, 0.4);
    else stick(P, a + 1, mid + 4, b - 2, y1 - 2, 4, WOOD, 0.4);
  }
  for (const x of posts) beam(P, x, y0, 6, y1 - y0, true, 0.45);
}
// Fieldstone footing along the bottom of a wall
function plinth(P, x0, x1, y1, h = 8, seed = 0) {
  wallStone(P, x0 - 1, x1 + 1, y1 - h, y1, seed + 99);
}

// The roof: a hipped slope seen from the front and above, its shingles lit from the top left.
function roof(P, x0, x1, top, bot, kind, seed) {
  const pal = ROOF[kind] || ROOF.clay, ov = 6, H = bot - top;
  const hip = Math.min(26, Math.round((x1 - x0) * 0.16));
  const tabbed = kind === 'clay' || kind === 'moss' || kind === 'gold';
  const rowH = kind === 'slate' || kind === 'smithy' ? 6 : 7, cellW = kind === 'slate' || kind === 'smithy' ? 12 : 9;
  const edge = (y) => { const t = (y - top) / H; return [Math.round(x0 - ov + (1 - t) * hip), Math.round(x1 + ov - (1 - t) * hip)]; };
  for (let y = top; y < bot; y++) {
    const t = (y - top) / H, [L, R] = edge(y);
    for (let x = L; x < R; x++) {
      let v;
      if (kind === 'thatch') {
        v = 0.74 - t * 0.34 + (vn(x / 1.3, y / 7 + seed) - 0.5) * 0.5 + (rnd(x * 1.7 + seed) - 0.5) * 0.14;
        if ((y - top) % 14 < 2) v -= 0.12;   // the courses of straw
      } else {
        const row = Math.floor((y - top) / rowH), fy = (y - top) % rowH, off = (row % 2) * Math.floor(cellW / 2);
        const cx = x - x0 + 400 + off, cell = Math.floor(cx / cellW), fx = cx % cellW;
        v = 0.76 - t * 0.4 + (rnd(cell * 7.13 + row * 13.7 + seed) - 0.5) * 0.24;
        if (tabbed) { const r = fy - (rowH - 3); if (r > 0 && (fx < r || fx > cellW - 1 - r)) v -= 0.42; }
        if (fy === 0) v -= 0.32; else if (fy === 1) v -= 0.12;
        if (fx === 0 && !tabbed) v -= 0.2;
        if (fy === rowH - 1) v += 0.06;
      }
      const dl = x - L, dr = R - 1 - x;
      if (dl < 3) v += 0.22;
      if (dr < 4) v -= 0.28;
      v -= Math.max(0, (x - (x0 + (x1 - x0) * 0.65)) / (x1 - x0)) * 0.55;
      let col = ramp(pal, v, x, y);
      if (dl === 0 || dr === 0) col = pal[0];
      P.set(x, y, col);
      // weathering: moss in damp patches
      if ((kind === 'clay' || kind === 'slate' || kind === 'moss') && vn(x / 8 + seed, y / 6) > 0.8 && rnd(x * 1.3 + y * 2.1) > 0.45) P.set(x, y, LEAVES[2 + (rnd(x + y * 3) > 0.6 ? 1 : 0)], 0.5);
    }
  }
  // Ridge along the top
  const [rl, rr] = edge(top);
  for (let x = rl; x < rr; x++) {
    const seg = (x - rl) % 8;
    for (let k = 0; k < 4; k++) {
      const y = top - 3 + k;
      if (k === 0 && (seg === 0 || seg === 7 || x === rl || x === rr - 1)) continue;
      const v = kind === 'thatch' ? 0.62 - k * 0.12 + (rnd(x * 2.1) - 0.5) * 0.3 : (k === 0 ? 0.55 : k === 1 ? 0.95 : k === 2 ? 0.7 : 0.25) - (x > rr - 8 ? 0.3 : 0);
      P.set(x, y, k === 0 ? pal[1] : ramp(pal, v, x, y));
    }
  }
  // The eave: a thick straw lip on thatch, a fascia board otherwise
  const [bl, br] = edge(bot - 1);
  if (kind === 'thatch') {
    for (let x = bl - 1; x < br + 1; x++) {
      const drop = Math.round(Math.sin(x * 0.45 + seed) * 1.2 + 1);
      for (let k = -4; k < 2 + drop; k++) {
        const v = k < 0 ? 0.8 + (rnd(x * 3.3) - 0.5) * 0.3 : 0.4 - k * 0.12;
        P.set(x, bot + k, ramp(pal, v - (x > x1 - 10 ? 0.2 : 0), x, bot + k));
      }
      P.set(x, bot + 2 + drop, pal[0]);
    }
  } else {
    for (let x = bl; x < br; x++) {
      P.set(x, bot, WOOD[4]); P.set(x, bot + 1, WOOD[2]); P.set(x, bot + 2, WOOD[1]);
    }
  }
}
// The shadow the roof casts on the wall, and shade across the far end of a wall
function wallShade(P, x0, x1, y0, y1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = y - y0;
    if (k < 10) P.tint(x, y, '#140a06', 0.5 * (1 - k / 10));
    const r = (x - (x1 - (x1 - x0) * 0.22)) / ((x1 - x0) * 0.22);
    if (r > 0) P.tint(x, y, '#140a1a', 0.28 * Math.min(1, r));
    if (y >= y1 - 2) P.tint(x, y, '#140a06', 0.45);
  }
}
// The building's own shadow on the ground, falling to the lower right
function groundShadow(P, x0, x1, base, depth) {
  for (let y = base - depth; y < base + 7; y++) for (let x = x0 + 8; x < x1 + 14; x++) {
    const right = x >= x1 && x - x1 < 14 - (base - y) * 0.08;
    const below = y >= base;
    if (!right && !below) continue;
    const fade = Math.max(Math.max(0, x - x1) / 14, Math.max(0, y - base) / 7);
    P.set(x, y, '#0e140a', 0.34 * (1 - fade * 0.7));
  }
}
function chimney(P, x, top, bot, w = 14) {
  for (let y = top + 4; y < bot; y++) for (let i = 0; i < w; i++) {
    const row = Math.floor((y - top - 4) / 5), fy = (y - top - 4) % 5, fx = (i + (row % 2) * 3) % 7;
    let col;
    if (fy === 4 || fx === 6) col = '#3a2a24';
    else {
      let v = 0.35 + rnd(row * 7 + Math.floor((i + (row % 2) * 3) / 7)) * 0.35;
      if (i < 2) v += 0.25;
      if (i > w - 4) v -= 0.3;
      if (y < top + 10) v -= 0.25;   // soot
      col = ramp(BRICK, v, x + i, y);
    }
    P.set(x + i, y, col);
  }
  // capstone and the dark flue
  for (let i = -2; i < w + 2; i++) for (let k = 0; k < 4; k++) P.set(x + i, top + k, ramp(STONE, k === 0 ? 0.9 : k === 3 ? 0.15 : 0.55 - (i > w - 2 ? 0.25 : 0), x + i, top + k));
  P.rect(x + 2, top + 1, w - 4, 2, '#120a08');
  // flashing where it meets the roof, and its shadow across the shingles
  for (let i = -1; i < w + 1; i++) { P.set(x + i, bot, IRON[3]); P.set(x + i, bot + 1, IRON[1]); }
  for (let y = top + 6; y < bot + 4; y++) for (let i = w; i < w + 6; i++) P.tint(x + i, y, '#0a0608', 0.35);
  return { x: x + w / 2, y: top };
}

// A window: wooden frame and cross bars, warm lamplight, curtains, shutters and a flower box.
function win(P, cx, top, o = {}) {
  const w = o.w || 20, h = o.h || 22, x0 = Math.round(cx - w / 2), x1 = x0 + w, bot = top + h;
  const seed = cx * 0.37 + top;
  if (o.shut) for (const sx0 of [x0 - 8, x1]) {
    for (let y = top; y < bot; y++) for (let x = sx0; x < sx0 + 8; x++) {
      const fx = x - sx0, fy = y - top;
      if (fx === 0 || fx === 7 || fy === 0 || fy === h - 1) { P.set(x, y, o.shut[0]); continue; }
      let v = 0.55 + (vn(x * 1.5, y / 4) - 0.5) * 0.2;
      if (fx % 3 === 0) v -= 0.28;
      if (Math.abs(fy - h * 0.25) < 1.5 || Math.abs(fy - h * 0.72) < 1.5) v += 0.3;
      if (fy === 1) v += 0.2;
      P.set(x, y, ramp(o.shut, v, x, y));
    }
  }
  for (let y = top; y < bot; y++) for (let x = x0; x < x1; x++) {
    const fx = x - x0, fy = y - top;
    const frame = fx < 2 || fx >= w - 2 || fy < 2 || fy >= h - 2;
    const mull = Math.abs(fx - (w / 2 - 0.5)) < 1 || Math.abs(fy - Math.round(h * 0.45)) < 1;
    if (frame || mull) {
      const v = frame ? (fx < 1 || fy < 1 ? 0.75 : fx >= w - 1 || fy >= h - 1 ? 0.15 : 0.5) : 0.42;
      P.set(x, y, ramp(WOOD, v, x, y)); continue;
    }
    let v = 0.98 - fy / h * 0.5;
    if (fy < 4 || fx < 3) v -= 0.22;                                  // the frame's shadow on the glass
    const d = (fx + fy) % 14;
    if (d === 9 || d === 10) v += 0.25;                                // a glint across the panes
    let col = ramp(GLASS, v, x, y);
    // curtains drawn back at the outer edges
    if ((fx < 5 || fx >= w - 5) && fy < h - 3) col = (fx + Math.floor(fy / 3)) % 3 === 0 ? '#bca884' : fy < 4 ? '#e8dcbc' : '#d8c8a2';
    if (o.dark) col = ramp(['#141820', '#1e2430', '#2a3242', '#3a4458'], v - 0.3, x, y);
    P.set(x, y, col);
  }
  // lintel
  for (let x = x0 - 3; x < x1 + 3; x++) for (let k = 0; k < 4; k++) P.set(x, top - 4 + k, ramp(WOOD, [0.8, 0.6, 0.45, 0.15][k] - (x >= x1 ? 0.15 : 0), x, top + k));
  // sill, and a box of flowers
  for (let x = x0 - 2; x < x1 + 2; x++) { P.set(x, bot, WOOD[5]); P.set(x, bot + 1, WOOD[3]); P.set(x, bot + 2, WOOD[1]); }
  if (o.box) {
    for (let x = x0 - 1; x < x1 + 1; x++) for (let k = 0; k < 5; k++) P.set(x, bot + 3 + k, ramp(WOOD, (k === 0 ? 0.7 : 0.45) - (x - x0) / w * 0.2 - (k === 4 ? 0.3 : 0), x, bot + k));
    const FL = ['#e85a5a', '#f4d050', '#f0f0f0', '#e880b8', '#8ab0f0'];
    for (let x = x0; x < x1; x++) {
      const r = rnd(x * 3.7 + seed);
      P.set(x, bot + 2, LEAVES[1 + Math.floor(r * 3)]);
      if (r > 0.3) P.set(x, bot + 1, LEAVES[2 + Math.floor(r * 2) % 2]);
      if (r > 0.55) { const c = FL[Math.floor(rnd(x * 1.9 + seed) * FL.length)]; P.set(x, bot - (r > 0.8 ? 1 : 0), c); }
    }
  }
}

// A door with a rounded top, in a stone surround, on a step. dbl: a double door.
function door(P, cx, bot, w, h, o = {}) {
  const x0 = Math.round(cx - w / 2), x1 = x0 + w, top = bot - h, r = w / 2;
  const archY = top + Math.min(r, h * 0.4) * 0.85;
  const inside = (x, y, g) => {
    if (y >= bot) return false;
    if (x < cx - r - g || x >= cx + r + g) return false;
    if (y >= archY) return true;
    const dx = (x + 0.5 - cx) / (r + g), dy = (archY - y) / (archY - top + g);
    return dx * dx + dy * dy <= 1;
  };
  const st = o.stone || STONE;
  for (let y = top - 5; y < bot; y++) for (let x = x0 - 5; x < x1 + 5; x++) {
    if (!inside(x, y, 4) || inside(x, y, 0)) continue;
    const ang = Math.atan2(archY - y, x + 0.5 - cx);
    const blk = y < archY ? Math.floor(ang * 3.2) : Math.floor((bot - y) / 8) + (x < cx ? 50 : 90);
    let v = 0.55 + (rnd(blk * 3.3 + 1) - 0.5) * 0.3;
    if (!inside(x - 1, y - 1, 4)) v += 0.25;
    if (inside(x, y, 1)) v -= 0.3;
    const seam = y < archY ? Math.abs(ang * 3.2 - Math.round(ang * 3.2)) < 0.06 : (bot - y) % 8 === 0;
    P.set(x, y, seam ? st[1] : ramp(st, v, x, y));
  }
  for (let y = top; y < bot; y++) for (let x = x0; x < x1; x++) {
    if (!inside(x, y, 0)) continue;
    const k = Math.floor((x - x0) / 5), fx = (x - x0) % 5;
    let v = 0.42 + (rnd(k * 5.7 + cx) - 0.5) * 0.2 + (vn(x * 2, y / 5 + k * 3) - 0.5) * 0.25;
    if (fx === 0) v -= 0.3; else if (fx === 1) v += 0.1;
    if (!inside(x, y - 3, 0)) v -= 0.35;
    if (x >= x1 - 2) v -= 0.2;
    if (o.dbl && Math.abs(x + 0.5 - cx) < 1) v = 0;
    P.set(x, y, ramp(o.wood || WOOD, v, x, y));
  }
  // iron straps with nail heads
  for (const f of [0.32, 0.76]) {
    const y = Math.round(top + h * f);
    for (let x = x0; x < x1; x++) {
      if (!inside(x, y, 0) || (o.dbl && Math.abs(x + 0.5 - cx) < 2)) continue;
      P.set(x, y, IRON[4]); P.set(x, y + 1, IRON[2]); P.set(x, y + 2, '#000000', 0.25);
      if ((x - x0) % 5 === 2) P.set(x, y, IRON[6]);
    }
  }
  // ring handles
  for (const hx of o.dbl ? [cx - 4, cx + 3] : [x1 - 5]) {
    const hy = Math.round(top + h * 0.55);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 1], [2, 1], [-1, 2], [2, 2], [0, 3], [1, 3]]) P.set(hx + dx, hy + dy, dy < 2 ? GOLD[5] : GOLD[2]);
  }
  // the step
  for (let y = bot - 3; y < bot + 1; y++) for (let x = x0 - 4; x < x1 + 4; x++) {
    P.set(x, y, ramp(STONE, y === bot - 3 ? 0.9 : y === bot ? 0.1 : 0.55 - (x > x1 ? 0.2 : 0), x, y));
  }
}

// A wooden board hanging from an iron bracket, with a little painted picture
function hangSign(P, ax, ay, len, bw, bh, pic) {
  for (let x = ax; x < ax + len; x++) { P.set(x, ay, IRON[4]); P.set(x, ay + 1, IRON[1]); }
  for (let k = 0; k < 6; k++) P.set(ax + 1 + Math.round(k * 0.8), ay + 2 + k, IRON[2]);   // strut
  const bx = ax + len - bw - 1, by = ay + 6;
  for (const cx of [bx + 3, bx + bw - 4]) for (let y = ay + 2; y < by; y++) P.set(cx, y, (y & 1) ? IRON[5] : IRON[2]);
  board(P, bx, by, bw, bh, pic);
}
function board(P, bx, by, bw, bh, pic) {
  for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
    const e = x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1;
    let v = 0.55 + (vn(x / 6, y * 1.5) - 0.5) * 0.3;
    if (y === by + 1) v += 0.25;
    if ((y - by) % 5 === 4) v -= 0.25;
    P.set(x, y, e ? WOOD[0] : ramp(WOOD, v, x, y));
  }
  pic(bx + Math.floor(bw / 2), by + Math.floor(bh / 2));
}

// ---------- buildings ----------
export function makeBuilding(o) {
  const w = o.w * TILE, fh = o.h * TILE, extra = 20, ox = 6;
  const P = new Pix((w + 26) * S, (fh + extra + 6) * S);
  const W = w * S, OX = ox * S, X1 = OX + W, BASE = (fh + extra) * S;
  const wallH = Math.min(32, Math.round(fh * 0.58)) * S;
  const WT = BASE - wallH, RT = (extra - 12) * S, EAVE = WT + 2 * S;
  const style = o.style, hall = style === 'house' && o.w >= 7;
  const seed = Math.floor(rnd(o.x * 3.71 + o.y * 9.13) * 1000);
  const look = (o.x * 5 + o.y * 3 + (o.x >> 2)) % 4;
  let roofKind, wallKind;
  if (style === 'bank') { roofKind = 'gold'; wallKind = 'ashlar'; }
  else if (style === 'smithy') { roofKind = 'smithy'; wallKind = 'stone'; }
  else if (style === 'cook') { roofKind = 'clay'; wallKind = 'brick'; }
  else if (hall) { roofKind = 'slate'; wallKind = 'timber'; }
  else { roofKind = ['clay', 'slate', 'thatch', 'moss'][look]; wallKind = look % 2 ? 'stone' : 'timber'; }
  const shut = SHUTTERS[(look + (o.y & 1)) % SHUTTERS.length];
  const smoke = [];

  groundShadow(P, OX, X1, BASE, wallH + 20);

  // Walls
  if (wallKind === 'ashlar') wallAshlar(P, OX, X1, WT, BASE);
  else if (wallKind === 'brick') { wallBrick(P, OX, X1, WT, BASE, seed); plinth(P, OX, X1, BASE, 8, seed); }
  else if (wallKind === 'stone') wallStone(P, OX, X1, WT, BASE, seed);
  else { wallPlaster(P, OX, X1, WT, BASE, seed); plinth(P, OX, X1, BASE, 8, seed); timberFrame(P, OX, X1, WT, BASE - 8, seed); }

  // What sits on the wall
  const doorCx = o.door != null ? OX + (o.door * TILE + 8) * S : OX + W / 2;
  if (style === 'house' && !hall) {
    door(P, doorCx, BASE, 20, 34, {});
    const wins = [OX + 11 * S, X1 - 13 * S].filter((x) => Math.abs(x - doorCx) > 26);
    wins.forEach((x, i) => win(P, x, WT + 13, { shut, box: (look + i) % 2 === 0 }));
    // a lamp by the door
    lamp(P, doorCx + 16, WT + 22);
  } else if (hall) {
    door(P, doorCx, BASE, 40, 42, { dbl: true });
    for (const f of [0.1, 0.3, 0.7, 0.9]) win(P, OX + Math.round(W * f), WT + 12, { shut, box: true });
    board(P, doorCx - 12, WT + 8, 24, 12, (cx, cy) => {
      ball(P, cx - 4, cy, 4, 4, GOLD.slice(1));                           // a coin
      for (let i = 0; i < 9; i++) { const y = cy + Math.round(Math.sin(i * 0.7) * 0.6); P.set(cx + 1 + i, y, i > 6 ? '#5a7aa0' : '#9ab8d8'); P.set(cx + 1 + i, y + 1, '#4a6a90'); }   // and a fish
      P.set(cx + 9, cy - 1, '#5a7aa0'); P.set(cx + 9, cy + 2, '#5a7aa0'); P.set(cx + 2, cy, '#101018');
    });
  } else if (style === 'cook') {
    door(P, doorCx, BASE, 20, 34, { stone: STONE });
    for (const x of [OX + 13 * S, X1 - 15 * S]) if (Math.abs(x - doorCx) > 26) win(P, x, WT + 14, { shut: SHUTTERS[2], box: true });
    hangSign(P, doorCx - 34, WT + 8, 22, 20, 16, (cx, cy) => {   // a steaming bowl
      for (let y = 0; y < 5; y++) for (let x = -6 + y; x <= 6 - y; x++) P.set(cx + x, cy + y, y === 0 ? '#e8d8b0' : ramp(['#5a2a18', '#8a4a2a', '#b06a3a'], 0.8 - y * 0.15 - (x > 0 ? 0.2 : 0), cx + x, cy + y));
      for (const sx of [-3, 0, 3]) for (let k = 0; k < 4; k++) P.set(cx + sx + ((k & 1) ? 1 : 0), cy - 2 - k, '#f4f0e8', 0.9 - k * 0.15);
    });
    // a barrel and a sack of flour at the corner
    barrel(P, X1 - 12, BASE - 1);
    ball(P, X1 - 26, BASE - 6, 6, 6, ['#8a7a5a', '#b0a07c', '#cfc29e', '#e8dec0']);
    P.set(X1 - 27, BASE - 12, '#6a5a3a'); P.set(X1 - 26, BASE - 13, '#6a5a3a');
  } else if (style === 'bank') bankFront(P, o, OX, W, WT, BASE);
  else if (style === 'smithy') smithyFront(P, OX, W, WT, BASE);

  wallShade(P, OX, X1, EAVE, BASE);
  if (style === 'smithy') smithySign(P, X1, WT);

  // Roof, then what stands on it
  roof(P, OX, X1, RT, EAVE, roofKind, seed);
  if (style === 'house' && !hall) {
    dormer(P, doorCx, EAVE - 12, 26, 26, roofKind, shut);
    const cxp = doorCx < OX + W / 2 ? X1 - 22 : OX + 10;
    smoke.push(chimney(P, cxp, RT - 14, RT + 12));
  } else if (hall) {
    for (const f of [0.28, 0.72]) dormer(P, OX + Math.round(W * f), EAVE - 12, 28, 28, roofKind, shut);
    smoke.push(chimney(P, OX + 22, RT - 14, RT + 10, 16));
    smoke.push(chimney(P, X1 - 38, RT - 14, RT + 10, 16));
  } else if (style === 'cook') {
    smoke.push(chimney(P, OX + 14, RT - 16, RT + 16, 18));
    smoke.push(chimney(P, X1 - 34, RT - 10, RT + 12, 12));
  } else if (style === 'bank') bankSign(P, OX, W, WT);

  const x = o.x * TILE - ox, y = (o.y + o.h) * TILE - (fh + extra);
  const out = { img: P.canvas(), x, y, sortY: (o.y + o.h) * TILE };
  if (smoke.length) {
    const pts = smoke.map((s, i) => [s.x / S, s.y / S, rnd(seed + i * 3.3)]);
    out.anim = (g, sx, sy, now) => chimneySmoke(g, sx, sy, now, pts);
  }
  return out;
}

// Soft grey puffs curling up from a chimney (drawn in world pixels, on the half-pixel grid)
function chimneySmoke(g, sx, sy, now, pts) {
  const h = (v) => Math.round(v * 2) / 2;
  for (const [cx, cy, ph] of pts) for (let i = 0; i < 6; i++) {
    const p = (now / 3400 + i / 6 + ph) % 1;
    const sz = h(1 + p * 2.5), x = sx + cx + Math.sin(p * 5 + i * 1.7 + ph * 6) * 1.5 + p * 8, y = sy + cy - 1 - p * 22;
    const c = Math.round(214 - p * 50);
    g.fillStyle = `rgba(${c},${c},${c + 6},${(0.45 * (1 - p) * Math.min(1, p * 6)).toFixed(3)})`;
    g.fillRect(h(x - sz / 2), h(y - sz / 2), sz, sz);
  }
}

// A small gabled window poking out of the roof
function dormer(P, cx, bot, w, h, kind, shut) {
  const pal = ROOF[kind] || ROOF.clay, x0 = Math.round(cx - w / 2), x1 = x0 + w;
  const wallTop = bot - Math.round(h * 0.5), peak = bot - h;
  // shadow on the roof to the right
  for (let y = peak + 4; y < bot + 2; y++) for (let x = x1; x < x1 + 6; x++) P.tint(x, y, '#0a0608', 0.35);
  // the gable front: plaster with a timber edge
  for (let y = peak + 3; y < bot; y++) {
    const half = y < wallTop ? (w / 2 - 3) * (y - peak - 3) / (wallTop - peak - 3) : w / 2 - 3;
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) {
      const v = 0.6 + (vn(x / 4, y / 4) - 0.5) * 0.25 - (x > cx + half - 3 ? 0.2 : 0);
      P.set(x, y, ramp(PLASTER, v, x, y));
    }
  }
  for (let y = wallTop + 2; y < bot - 1; y++) for (let x = Math.round(cx - 6); x < Math.round(cx + 6); x++) {
    const fx = x - Math.round(cx - 6), fy = y - wallTop - 2;
    const fr = fx === 0 || fx === 11 || fy === 0 || fy === bot - wallTop - 4 || fx === 5 || fx === 6;
    P.set(x, y, fr ? WOOD[2] : ramp(GLASS, 0.95 - fy / 10 * 0.4 - (fy < 2 ? 0.2 : 0), x, y));
  }
  for (let x = Math.round(cx - w / 2 + 2); x < Math.round(cx + w / 2 - 2); x++) { P.set(x, bot - 1, WOOD[4]); P.set(x, bot, WOOD[1]); }
  // the two slopes of its little roof
  for (const s of [-1, 1]) {
    for (let k = 0; k <= w / 2 + 2; k++) {
      const x = Math.round(cx + s * k), y = peak + Math.round(k * (wallTop - peak + 2) / (w / 2 + 2));
      for (let t = 0; t < 5; t++) P.set(x, y + t - 1, t === 0 ? pal[s < 0 ? 6 : 3] : t === 4 ? pal[0] : ramp(pal, (s < 0 ? 0.7 : 0.4) - t * 0.08, x, y + t));
    }
  }
}

function lamp(P, x, y) {
  P.rect(x, y - 2, 1, 4, IRON[2]); P.rect(x - 2, y + 2, 5, 1, IRON[3]);
  P.rect(x - 2, y + 3, 5, 6, IRON[1]);
  P.rect(x - 1, y + 4, 3, 4, '#ffd87a'); P.set(x, y + 5, '#fff4c8');
  P.rect(x - 2, y + 9, 5, 1, IRON[3]);
  for (let yy = y - 4; yy < y + 16; yy++) for (let xx = x - 7; xx < x + 8; xx++) {
    const d = Math.hypot(xx - x, (yy - y - 6) * 0.9);
    if (d < 7 && d > 2.5) P.tint(xx, yy, '#ffc860', 0.12 * (1 - d / 7));
  }
}

function barrel(P, cx, bot) {
  for (let y = bot - 20; y < bot; y++) {
    const t = (y - (bot - 10)) / 10, half = 7 + Math.round((1 - t * t) * 1.5);
    for (let x = -half; x < half; x++) {
      const st = (x + half) % 4 === 0, hoop = Math.abs(y - (bot - 5)) < 1 || Math.abs(y - (bot - 15)) < 1;
      let v = 0.75 - (x + half) / (2 * half) * 0.65;
      if (st) v -= 0.2;
      P.set(cx + x, y, hoop ? ramp(IRON, v + 0.1, cx + x, y) : ramp(WOOD, v, cx + x, y));
    }
  }
  for (let x = -7; x < 7; x++) { P.set(cx + x, bot - 21, WOOD[x < 4 ? 5 : 3]); P.set(cx + x, bot - 20, WOOD[2]); }
}

// ---------- bank ----------
const GLYPHS = {
  B: ['1110', '1001', '1110', '1001', '1110'],
  A: ['0110', '1001', '1111', '1001', '1001'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  K: ['1001', '1010', '1100', '1010', '1001'],
};
function bankSign(P, OX, W, WT) {
  const pw = 68, ph = 22, sx = Math.round(OX + W / 2 - pw / 2), sy = WT - 28;
  // brackets holding it to the roof
  for (const bx of [sx + 8, sx + pw - 10]) P.rect(bx, sy + ph, 3, 6, IRON[2]);
  for (let y = sy - 2; y < sy + ph + 2; y++) for (let x = sx - 2; x < sx + pw + 2; x++) {
    const ex = Math.min(x - sx + 2, sx + pw + 1 - x), ey = Math.min(y - sy + 2, sy + ph + 1 - y);
    if (ex < 1 && ey < 1) continue;
    let col;
    if (ex === 0 || ey === 0) col = '#3a2406';
    else if (ex < 3 || ey < 3) col = (x - sx < 1 || y - sy < 1) ? GOLD[6] : (x > sx + pw - 2 || y > sy + ph - 2) ? GOLD[1] : GOLD[3];
    else col = ramp(GOLD, 0.92 - (y - sy) / ph * 0.45 + (((x - sx) + (y - sy)) % 22 < 3 ? 0.12 : 0), x, y);
    P.set(x, y, col);
  }
  // engraved letters, two detail pixels per letter pixel, with a bright lower edge
  const tx = sx + 15, ty = sy + 6;
  [...'BANK'].forEach((ch, i) => GLYPHS[ch].forEach((row, j) => [...row].forEach((b, k) => {
    if (b !== '1') return;
    const x = tx + i * 10 + k * 2, y = ty + j * 2;
    P.rect(x, y, 2, 2, '#4a2e08');
    if (P.a(x + 2, y + 2)) P.set(x + 2, y + 2, GOLD[6], 0.8);
  })));
  ball(P, sx + 7, sy + 11, 4, 4, GOLD.slice(1));
  ball(P, sx + pw - 8, sy + 11, 4, 4, GOLD.slice(1));
}

function pillar(P, x, top, base) {
  const w = 10;
  for (let y = top + 6; y < base - 4; y++) for (let i = 0; i < w; i++) {
    const c = (i + 0.5) / w * 2 - 1;
    let v = 0.75 - c * 0.35 - c * c * 0.3;
    if (i % 3 === 2) v -= 0.18;                       // fluting
    P.set(x + i, y, ramp(MARBLE, v, x + i, y));
  }
  // capital with little scrolls, and a base
  for (let k = 0; k < 6; k++) for (let i = -3; i < w + 3; i++) {
    if (k > 3 && (i < -1 || i > w)) continue;
    P.set(x + i, top + k, ramp(MARBLE, (k === 0 ? 0.95 : k === 3 ? 0.35 : 0.7) - (i > w ? 0.25 : 0), x + i, top + k));
  }
  for (const i of [-2, w + 1]) { P.set(x + i, top + 4, MARBLE[2]); P.set(x + i, top + 5, MARBLE[1]); }
  for (let k = 0; k < 4; k++) for (let i = -2; i < w + 2; i++) P.set(x + i, base - 4 + k, ramp(MARBLE, (k === 0 ? 0.9 : 0.55 - k * 0.1) - (i > w ? 0.25 : 0), x + i, base - 4 + k));
}

// A bank attendant seen from the chest up, wearing a green eyeshade and a bow tie.
const TELLER_HAIR = [['#1a100c', '#2a1a14', '#40281c'], ['#5a3412', '#8a5a2a', '#b07a3a'], ['#8a8a92', '#b4b4bc', '#dcdce4'], ['#3e1a0c', '#6a3a1a', '#8c5226']];
function teller(P, cx, hy, seed) {
  const hair = TELLER_HAIR[seed % TELLER_HAIR.length], skin = SKIN[seed % SKIN.length];
  // shoulders and jacket
  for (let y = hy + 9; y < hy + 22; y++) {
    const half = Math.min(13, 7 + (y - hy - 9) * 2);
    for (let x = -half; x < half; x++) {
      let col = ramp(['#141420', '#1e1e30', '#2a2a42', '#38385a'], 0.7 - (x + half) / (2 * half) * 0.6, cx + x, y);
      if (Math.abs(x + 0.5) < 5) col = ramp(['#4a1414', '#6a2020', '#8a2e2a'], 0.7 - (x + 5) / 12 * 0.4, cx + x, y);
      if (Math.abs(x + 0.5) < 2) col = y < hy + 11 ? '#c8c0b0' : '#f0ece0';
      if (Math.abs(x + 0.5) === half - 0.5 || y === hy + 9) col = '#0e0a10';
      P.set(cx + x, y, col);
    }
  }
  for (let x = -3; x < 3; x++) { P.set(cx + x, hy + 10, '#d83a3a'); P.set(cx + x, hy + 11, x === -1 || x === 0 ? '#a02020' : '#d83a3a'); }   // bow tie
  P.rect(cx - 2, hy + 6, 4, 4, skin[1]);   // neck
  // head
  for (let y = hy - 8; y <= hy + 7; y++) for (let x = -7; x <= 7; x++) {
    const nx = (x + 0.5) / 6.6, ny = (y + 0.5 - hy) / 7.6, d = nx * nx + ny * ny;
    if (d > 1.15) continue;
    if (d > 0.88) { P.set(cx + x, y, '#120a0c'); continue; }
    const v = 0.75 - nx * 0.35 - ny * 0.15;
    P.set(cx + x, y, y < hy - 2 || (Math.abs(x) > 4 && y < hy + 1) ? ramp(hair, v, cx + x, y) : ramp(skin, v, cx + x, y));
  }
  // eyes, nose, mouth
  for (const ex of [-3, 2]) { P.set(cx + ex, hy, '#1a1018'); P.set(cx + ex, hy + 1, '#1a1018'); P.set(cx + ex + 1, hy, '#f4f0e8'); }
  P.set(cx, hy + 2, skin[1]); P.set(cx - 1, hy + 4, '#8a3a2a'); P.set(cx, hy + 4, '#8a3a2a'); P.set(cx + 1, hy + 4, '#a04a3a');
  // the eyeshade
  for (let x = -8; x <= 8; x++) { P.set(cx + x, hy - 4, '#6ad08a'); P.set(cx + x, hy - 3, x > 4 ? '#1e6a38' : '#2a8a4a'); P.set(cx + x, hy - 2, '#000000', 0.3); }
}

function tellerWindow(P, x0, BASE, seed) {
  const top = BASE - 52, ledge = BASE - 18, cx = x0 + 16, archY = top + 10;
  const inArch = (x, y, g) => {
    if (x < x0 + 4 - g || x >= x0 + 28 + g) return false;
    if (y >= archY) return y >= top - g;
    const dx = (x + 0.5 - cx) / (12 + g), dy = (archY - y) / (10 + g);
    return dx * dx + dy * dy <= 1;
  };
  // marble surround
  for (let y = top - 4; y < ledge; y++) for (let x = x0; x < x0 + 32; x++) {
    if (!inArch(x, y, 4) || inArch(x, y, 0)) continue;
    let v = 0.7 + (!inArch(x - 1, y - 1, 4) ? 0.25 : 0) - (inArch(x, y, 1) ? 0.4 : 0) - (x > x0 + 28 ? 0.2 : 0);
    P.set(x, y, ramp(MARBLE, v, x, y));
  }
  // panelled back wall, lit by a lamp
  for (let y = top; y < ledge; y++) for (let x = x0 + 4; x < x0 + 28; x++) {
    if (!inArch(x, y, 0)) continue;
    const glow = Math.max(0, 1 - Math.hypot(x - cx, y - top - 6) / 20);
    let v = 0.3 + glow * 0.55 + ((x - x0) % 8 === 4 ? -0.18 : 0) - (!inArch(x, y - 3, 0) ? 0.3 : 0);
    P.set(x, y, ramp(WOOD, v, x, y));
  }
  teller(P, cx, BASE - 33, seed);
  // brass grille across the top of the arch
  for (let x = x0 + 6; x < x0 + 27; x += 4) for (let y = top; y < top + 9; y++) if (inArch(x, y, 0)) { P.set(x, y, GOLD[5]); P.set(x + 1, y, GOLD[2]); }
  for (let x = x0 + 4; x < x0 + 28; x++) { P.set(x, top + 9, GOLD[4]); P.set(x, top + 10, GOLD[1]); }
  // marble counter with a little bell, and a panel below
  for (let x = x0 - 2; x < x0 + 34; x++) for (let k = 0; k < 5; k++) P.set(x, ledge + k, ramp(MARBLE, [0.98, 0.8, 0.5, 0.3, 0.05][k] - (x > x0 + 28 ? 0.15 : 0), x, ledge + k));
  ball(P, x0 + 24, ledge - 2, 3, 2.5, GOLD.slice(1));
  P.set(x0 + 24, ledge - 5, GOLD[6]);
  for (let y = ledge + 5; y < BASE - 2; y++) for (let x = x0 + 2; x < x0 + 30; x++) {
    const ix = x - x0 - 2, iy = y - ledge - 5, ih = BASE - 2 - ledge - 5;
    const inner = ix >= 3 && ix < 25 && iy >= 2 && iy < ih - 2;
    let v = inner ? 0.5 : 0.35;
    if (inner && (ix === 3 || iy === 2)) v -= 0.2;
    if (inner && (ix === 24 || iy === ih - 3)) v += 0.2;
    if (ix === 0 || iy === 0) v = 0.1;
    P.set(x, y, ramp(WOOD, v, x, y));
  }
}

function bankFront(P, o, OX, W, WT, BASE) {
  const X1 = OX + W;
  // granite footing and a cornice under the eave
  for (let y = BASE - 6; y < BASE; y++) for (let x = OX; x < X1; x++) P.set(x, y, ramp(STONE, y === BASE - 6 ? 0.85 : 0.45 + (rnd(Math.floor(x / 14)) - 0.5) * 0.2, x, y));
  for (let x = OX - 2; x < X1 + 2; x++) {
    for (let k = 0; k < 8; k++) {
      let v = [0.6, 0.95, 0.75, 0.55, 0.35, 0.85, 0.6, 0.2][k];
      if (k >= 5 && k <= 6 && (x - OX) % 6 >= 4) v = 0.25;       // dentils
      P.set(x, WT + 4 + k, ramp(MARBLE, v - (x > X1 - 10 ? 0.2 : 0), x, WT + 4 + k));
    }
  }
  // corner pilasters
  for (const px0 of [OX, X1 - 8]) for (let y = WT + 12; y < BASE - 6; y++) for (let i = 0; i < 8; i++) {
    P.set(px0 + i, y, ramp(MARBLE, 0.8 - i * 0.07 - (i === 7 ? 0.25 : 0), px0 + i, y));
  }
  // the grand arched double door with a fanlight, between two pillars, up two steps
  const dcx = OX + W / 2, dw = 44, dtop = BASE - 50, dbot = BASE - 6, archY = dtop + 14;
  const inD = (x, y, g) => {
    if (x < dcx - 22 - g || x >= dcx + 22 + g || y >= dbot) return false;
    if (y >= archY) return y >= dtop - g;
    const dx = (x + 0.5 - dcx) / (22 + g), dy = (archY - y) / (14 + g);
    return dx * dx + dy * dy <= 1;
  };
  for (let y = dtop - 5; y < dbot; y++) for (let x = dcx - 27; x < dcx + 27; x++) {
    if (!inD(x, y, 4) || inD(x, y, 0)) continue;
    let v = 0.75 + (!inD(x - 1, y - 1, 4) ? 0.2 : 0) - (inD(x, y, 1) ? 0.4 : 0) - (x > dcx + 20 ? 0.15 : 0);
    P.set(x, y, ramp(MARBLE, v, x, y));
  }
  for (let x = dcx - 3; x < dcx + 3; x++) for (let y = dtop - 6; y < dtop + 1; y++) P.set(x, y, ramp(MARBLE, y === dtop - 6 ? 0.98 : 0.7 - (x > dcx ? 0.2 : 0), x, y));   // keystone
  for (let y = dtop; y < dbot; y++) for (let x = dcx - 22; x < dcx + 22; x++) {
    if (!inD(x, y, 0)) continue;
    const ax = x + 0.5 - dcx;
    if (y < archY + 1) {   // fanlight: glass with spokes
      const ang = Math.atan2(archY + 1 - y, ax), spoke = Math.abs(ang * 6 / Math.PI - Math.round(ang * 6 / Math.PI)) < 0.08;
      P.set(x, y, spoke || y === archY ? GOLD[2] : ramp(GLASS, 0.95 - (archY - y < 3 ? 0 : 0.1) - (!inD(x, y - 2, 0) ? 0.3 : 0), x, y));
      continue;
    }
    const leaf = ax < 0 ? 0 : 1, lx = leaf ? ax : -ax - 1, ly = y - archY - 1, lh = dbot - archY - 1;
    const panel = lx >= 4 && lx < 17 && ((ly >= 4 && ly < lh * 0.45) || (ly >= lh * 0.45 + 4 && ly < lh - 4));
    let v = 0.42 + (vn(x * 2, y / 6) - 0.5) * 0.18;
    if (panel) v -= 0.08;
    if (lx < 1) v = 0.02;
    if (y < archY + 3) v -= 0.25;
    P.set(x, y, ramp(WOOD, v, x, y));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { P.set(dcx + s * 5 - (s > 0 ? 1 : 0), dbot - 22 + i, GOLD[i < 2 ? 5 : 2]); }   // handles
  for (const y of [archY + 6, dbot - 8]) for (let x = dcx - 18; x < dcx + 18; x += 6) P.set(x, y, GOLD[5]);   // studs
  pillar(P, dcx - 22 - 16, WT + 12, BASE - 6);
  pillar(P, dcx + 22 + 6, WT + 12, BASE - 6);
  // steps
  for (let y = BASE - 6; y < BASE; y++) {
    const half = y < BASE - 3 ? 44 : 50;
    for (let x = dcx - half; x < dcx + half; x++) P.set(x, y, ramp(MARBLE, (y === BASE - 6 || y === BASE - 3 ? 0.98 : 0.6 - (y - BASE + 6) * 0.08) - (x > dcx + half - 6 ? 0.2 : 0), x, y));
  }
  for (const t of o.tellers || []) tellerWindow(P, OX + t * TILE * S, BASE, t);
}

// ---------- smithy ----------
function smithyFront(P, OX, W, WT, BASE) {
  const X1 = OX + W, x0 = OX + 10, x1 = X1 - 10, y0 = WT + 14;
  // the dark workshop inside, lit warm from the forge yard at the bottom
  for (let y = y0; y < BASE - 2; y++) for (let x = x0; x < x1; x++) {
    const fx = (x - x0) % 12;
    const g = Math.pow((y - y0) / (BASE - y0), 2);
    let v = 0.15 + (vn(x / 3, y / 9) - 0.5) * 0.15 + g * 0.35 + (fx === 0 ? -0.15 : 0);
    P.set(x, y, ramp(['#0e0806', '#1a100a', '#26180e', '#382214', '#4a2c18', '#6a3a1c'], v, x, y));
    if (g > 0.25) P.set(x, y, '#ff7a2a', (g - 0.25) * 0.3);
  }
  for (let x = x0; x < x1; x++) for (let k = 0; k < 4; k++) P.set(x, y0 + k, '#000000', 0.35 - k * 0.08);
  // tool rack and hanging tools
  beam(P, x0 + 2, y0 + 6, x1 - x0 - 4, 3, false, 0.55);
  const tools = ['sword', 'tongs', 'hammer', 'axe', 'saw', 'shoes'];
  for (let i = 0, x = x0 + 9; x < x1 - 8; i++, x += 16) {
    const t = tools[i % tools.length], y = y0 + 9;
    P.set(x, y, IRON[5]);   // peg
    if (t === 'sword') {
      for (let k = 0; k < 18; k++) { P.set(x - 1, y + 2 + k, k < 16 ? IRON[6] : IRON[4]); P.set(x, y + 2 + k, IRON[4]); }
      P.rect(x - 3, y + 20, 6, 1, GOLD[4]); P.rect(x - 1, y + 21, 2, 4, WOOD[4]); P.set(x - 1, y + 25, GOLD[5]);
    } else if (t === 'axe') {
      for (let k = 0; k < 20; k++) P.set(x, y + 1 + k, WOOD[k < 2 ? 3 : 5]);
      for (let k = 0; k < 7; k++) for (let j = 0; j < 5 + (k > 1 && k < 5 ? 1 : 0); j++) P.set(x + 1 + j, y + 2 + k, j > 3 ? IRON[6] : IRON[4 - (k > 4 ? 1 : 0)]);
    } else if (t === 'hammer') {
      for (let k = 0; k < 16; k++) P.set(x, y + 5 + k, WOOD[5]);
      P.rect(x - 4, y + 1, 9, 4, IRON[3]); P.rect(x - 4, y + 1, 9, 1, IRON[5]); P.rect(x - 4, y + 1, 1, 4, IRON[4]);
    } else if (t === 'tongs') {
      for (let k = 0; k < 20; k++) { P.set(x - 1 - (k > 14 ? 1 : 0), y + 1 + k, IRON[4]); P.set(x + 1 + (k > 14 ? 1 : 0), y + 1 + k, IRON[2]); }
      P.rect(x - 1, y + 4, 3, 2, IRON[5]);
    } else if (t === 'saw') {
      P.rect(x - 1, y + 1, 3, 5, WOOD[5]);
      for (let k = 0; k < 14; k++) { P.set(x - 2, y + 6 + k, IRON[6]); P.set(x - 1, y + 6 + k, IRON[5]); P.set(x, y + 6 + k, IRON[4]); if (k % 2) P.set(x + 1, y + 6 + k, IRON[3]); }
    } else {
      for (const [dx, dy] of [[-3, 0], [3, 6]]) for (let a = 0; a < 10; a++) {
        const an = Math.PI * 0.15 + a / 9 * Math.PI * 1.7;
        P.set(x + dx + Math.round(Math.cos(an) * 3), y + 4 + dy - Math.round(Math.sin(an) * 3), a < 5 ? IRON[5] : IRON[3]);
      }
    }
  }
  // workbench with ingots on it
  const by = BASE - 16;
  for (let x = x0 + 3; x < x1 - 3; x++) for (let k = 0; k < 4; k++) P.set(x, by + k, ramp(WOOD, [0.9, 0.6, 0.45, 0.15][k], x, by + k));
  for (const lx of [x0 + 5, x1 - 9]) beam(P, lx, by + 4, 4, 11, true, 0.35);
  for (const [ix, pal] of [[x0 + 12, GOLD], [x0 + 20, IRON], [x0 + 27, ['#4a200e', '#7a3c18', '#a85a26', '#d07a36', '#f0a058']]]) {
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6 - (k === 0 ? 2 : 0); j++) P.set(ix + j + (k === 0 ? 1 : 0), by - 3 + k, ramp(pal, 0.85 - k * 0.25 - j * 0.04, ix + j, by - 3 + k));
  }
  // lintel and thick corner posts on stone footings
  beam(P, OX, WT + 6, W, 8, false, 0.45);
  for (const p of [OX, X1 - 10]) {
    beam(P, p, WT + 6, 10, BASE - WT - 14, true, 0.45);
    for (let y = BASE - 8; y < BASE; y++) for (let i = -1; i < 11; i++) P.set(p + i, y, ramp(STONE, (y === BASE - 8 ? 0.85 : 0.5) - (i > 7 ? 0.25 : 0), p + i, y));
  }
}
function smithySign(P, X1, WT) {
  hangSign(P, X1 - 4, WT + 8, 28, 22, 18, (cx, cy) => {   // an anvil
    const A = [[-8, -3, 16, 2], [-10, -2, 3, 1], [-5, -1, 10, 1], [-3, 0, 6, 3], [-6, 3, 12, 2]];
    for (const [dx, dy, w, h] of A) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P.set(cx + dx + i, cy + dy + j, dy === -3 && j === 0 ? IRON[5] : IRON[2 - (i > w - 3 ? 1 : 0)]);
    P.set(cx - 2, cy - 6, '#ffd060'); P.set(cx + 3, cy - 7, '#ff9a2a'); P.set(cx + 1, cy - 5, '#fff0a0');
  });
}

// ---------- town furniture ----------
// The town well, the heart of Hearthvale's square: a mossy fieldstone ring on a paved apron, stout
// posts under a slate gable roof, a windlass with a crank, a bucket hanging over the water and another
// on the ground, and a box of flowers. Its water shimmers and the hanging bucket drips now and then.
const MOSS = ['#1e3a1a', '#2e5426', '#44702e', '#5e8c3c', '#7eaa4e'];
const FLAG = ['#5a5448', '#716a5c', '#878070', '#9c9584', '#b0a998', '#c4bead'];
export function makeWell() {
  const WW = 96, HH = 108, cx = 48, cy = 78, rx = 28, ry = 10, G = 98;
  const P = new Pix(WW, HH);
  shadow(P, cx + 6, G + 2, 40, 8, 0.3);
  // the paved apron: worn flagstones in a ring round the well
  for (let y = G - 10; y <= G + 9; y++) for (let x = 2; x < WW - 2; x++) {
    const nx = (x + 0.5 - cx) / 46, ny = (y + 0.5 - G) / 9.5, d = nx * nx + ny * ny;
    if (d > 1) continue;
    const a = Math.atan2(ny, nx), ring = Math.floor(d * 3), cell = Math.floor((a + Math.PI) / (Math.PI * 2) * (10 + ring * 6));
    const edge = Math.abs(((a + Math.PI) / (Math.PI * 2) * (10 + ring * 6)) % 1 - 0.5) > 0.42 || Math.abs((d * 3) % 1 - 0.5) > 0.42;
    let v = 0.55 + (rnd(cell * 5.3 + ring * 17) - 0.5) * 0.35 - ny * 0.15;
    if (edge) v -= 0.35;
    if (d > 0.88) v -= 0.2;
    P.set(x, y, ramp(FLAG, v, x, y), d > 0.94 ? 0.6 : 1);
    if (edge && rnd(x * 2.1 + y * 3.7) > 0.8) P.set(x, y, MOSS[2], 0.7);   // moss in the cracks
  }
  // the stone ring: fieldstones with moss, back half first
  const stoneAt = (x, y) => {
    const a = Math.atan2((y - cy) / ry, (x - cx) / rx), f = (a + Math.PI) / (Math.PI * 2) * 16;
    return [Math.floor(f), Math.abs((f % 1) - 0.5) > 0.42];
  };
  const rim = (half) => {
    for (let y = cy - ry - 1; y <= cy + ry + 1; y++) for (let x = cx - rx - 1; x <= cx + rx + 1; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
      const ni = (x + 0.5 - cx) / (rx - 7), nj = (y + 0.5 - cy) / (ry - 4);
      if (d > 1 || ni * ni + nj * nj < 1) continue;
      if (half === 'back' ? y > cy : y <= cy) continue;
      const [blk, seam] = stoneAt(x, y);
      let v = 0.62 + (rnd(blk * 4.1) - 0.5) * 0.3 - nx * 0.2 - ny * 0.2;
      if (d > 0.84) v -= 0.25;
      P.set(x, y, seam ? STONE[1] : ramp(STONE, v, x, y));
      if (!seam && ny < -0.2 && rnd(blk * 9.7 + x) > 0.86) P.set(x, y, MOSS[3]);
    }
  };
  rim('back');
  // dark water, lighter toward the front
  for (let y = cy - ry + 4; y <= cy + ry - 4; y++) for (let x = cx - rx + 7; x <= cx + rx - 7; x++) {
    const ni = (x + 0.5 - cx) / (rx - 7), nj = (y + 0.5 - cy) / (ry - 4), d = ni * ni + nj * nj;
    if (d >= 1) continue;
    P.set(x, y, ramp(['#061018', '#0c1c2c', '#123048', '#1c4464', '#285a80', '#3a7098'], 0.2 + (1 - d) * 0.3 + (nj > 0 ? 0.2 : 0), x, y));
  }
  // posts on stone footings, with braces up to the roof
  for (const x0 of [17, 73]) {
    for (let y = cy - 4; y < cy + 3; y++) for (let x = x0 - 2; x < x0 + 8; x++) P.set(x, y, ramp(STONE, 0.7 - (x - x0 + 2) / 12 - (y - cy + 4) * 0.03, x, y));
    beam(P, x0, 28, 6, cy - 32, true, 0.5);
  }
  stick(P, 23, 44, 32, 31, 3, WOOD, 0.5); stick(P, 73, 44, 64, 31, 3, WOOD, 0.35);
  // ivy climbing the left post
  for (let k = 0; k < 26; k++) {
    const y = cy - 6 - k * 1.6, x = 17 + Math.round(Math.sin(k * 0.9) * 2.4 + 2.5);
    P.set(x, y, MOSS[1 + (k % 3)]); P.set(x + (k % 2 ? 1 : -1), y + 1, MOSS[2 + (k % 2)]);
    if (k % 4 === 0) { P.set(x - 2, y, MOSS[4]); P.set(x - 1, y - 1, MOSS[3]); }
  }
  // the windlass: a log axle, rope wound round it, and an iron crank on the right
  stick(P, 22, 46, 74, 46, 6, WOOD, 0.55);
  for (let x = 38; x <= 58; x++) for (let y = 43; y <= 49; y++) P.set(x, y, (x + (y >> 1)) % 3 ? '#c8b07a' : '#9a8256');
  for (let y = 43; y <= 49; y++) P.set(38, y, '#7a6440');
  stick(P, 79, 46, 84, 54, 2, IRON, 0.6); stick(P, 84, 54, 90, 54, 3, WOOD, 0.6);
  P.rect(78, 44, 3, 5, IRON[4]);
  // the rope down to a bucket hanging over the water
  for (let y = 50; y < 60; y++) P.set(cx, y, (y & 1) ? '#c8b07a' : '#9a8256');
  for (let y = 60; y < 69; y++) for (let x = -5; x <= 5; x++) {
    if (Math.abs(x) > 5 - (y > 66 ? 1 : 0)) continue;
    const hoop = y === 61 || y === 66;
    P.set(cx + x, y, hoop ? IRON[4] : ramp(WOOD, 0.75 - (x + 5) / 11 * 0.55, cx + x, y));
  }
  for (let x = -4; x <= 4; x++) P.set(cx + x, 59 - (Math.abs(x) > 3 ? 0 : 1), IRON[5]);
  // the front of the ring: a stone wall under the rim
  for (let y = cy; y <= G; y++) for (let x = cx - rx; x <= cx + rx; x++) {
    const nx = (x + 0.5 - cx) / rx, yb = cy + Math.sqrt(Math.max(0, 1 - nx * nx)) * ry;
    if (y < yb - 1 || y > Math.min(G, yb + 9)) continue;
    const row = Math.floor((y - yb + 1) / 4.5), fx = (x + row * 6) % 11;
    let v = 0.56 - nx * 0.3 + (rnd(Math.floor((x + row * 6) / 11) * 3 + row * 7) - 0.5) * 0.3;
    if (fx === 0 || (y - yb + 1) % 4.5 < 1) v -= 0.32;
    if (y > yb + 6) v -= 0.2;
    P.set(x, y, ramp(STONE, v, x, y));
    if (y > yb + 6 && rnd(x * 1.7 + y) > 0.7) P.set(x, y, MOSS[1 + (x % 2)]);   // moss along the foot
  }
  rim('front');
  // the slate gable roof, with carved bargeboards and a finial
  const top = 6, eave = 30;
  for (let y = top; y <= eave; y++) {
    const half = 8 + (y - top) / (eave - top) * 38;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const row = Math.floor((y - top) / 4), fy = (y - top) % 4, off = (row % 2) * 3, fxx = (x + off) % 6;
      let v = 0.75 - (y - top) / (eave - top) * 0.3 + (rnd(Math.floor((x + off) / 6) * 3.1 + row * 7) - 0.5) * 0.25;
      if (fy === 0) v -= 0.3;
      if (fy === 3 && fxx === 0) v -= 0.3;
      if (x > cx + half * 0.35) v -= 0.2;
      P.set(x, y, ramp(ROOF.slate, v, x, y));
    }
  }
  for (let y = top; y <= eave + 1; y++) {   // bargeboards down both edges
    const half = 8 + (y - top) / (eave - top) * 38;
    for (const [x, v] of [[Math.round(cx - half) - 1, 0.7], [Math.round(cx - half), 0.55], [Math.round(cx + half), 0.35], [Math.round(cx + half) + 1, 0.25]]) P.set(x, y, ramp(WOOD, v, x, y));
  }
  for (let x = cx - 47; x <= cx + 47; x++) { P.set(x, eave + 1, WOOD[2]); P.set(x, eave + 2, WOOD[1]); }
  for (let x = cx - 8; x <= cx + 8; x++) { P.set(x, top - 1, WOOD[5]); P.set(x, top, WOOD[3]); }
  P.rect(cx - 1, 0, 3, 6, WOOD[4]); P.rect(cx - 2, 0, 5, 2, '#d8aa34'); P.set(cx, 0, '#fff0a8');   // a brass-capped finial
  // a bucket left on the ground, front left
  for (let y = 92; y < 101; y++) for (let x = 6; x < 17; x++) {
    if (Math.abs(x - 11) > 5 - (y > 98 ? 1 : 0)) continue;
    P.set(x, y, y === 93 || y === 98 ? IRON[4] : ramp(WOOD, 0.75 - (x - 6) / 11 * 0.5, x, y));
  }
  for (let x = 7; x < 16; x++) P.set(x, 92, '#1c4464');
  // a box of flowers, front right
  for (let y = 94; y < 102; y++) for (let x = 76; x < 92; x++) P.set(x, y, ramp(WOOD, y === 94 ? 0.85 : 0.5 - (y - 94) * 0.03 + (x % 5 === 0 ? -0.2 : 0), x, y));
  for (let k = 0; k < 14; k++) {
    const x = 77 + k, y = 92 - (k % 3);
    P.set(x, y + 1, MOSS[2 + (k % 2)]); P.set(x, y + 2, MOSS[1]);
    if (k % 2 === 0) { const c = ['#ff5a6a', '#ffd84a', '#ff8ad0', '#ffffff'][k % 4]; P.set(x, y, c); P.set(x + 1, y, c); P.set(x, y - 1, c); }
  }
  for (let x = cx - 46; x < cx + 46; x++) P.tint(x, eave + 3, '#000000', 0.35);   // the roof's shadow on the posts
  return {
    img: P.canvas(), ax: WW / 4, ay: G / 2,
    // shimmering water, and now and then a drip from the bucket sends a ring across it
    anim(g, sx, sy, now) {
      const wx = sx + cx / 2, wy = sy + cy / 2;
      const s = (now / 900) % 1;
      g.fillStyle = 'rgba(170,220,255,0.55)';
      g.fillRect(wx - 5 + s * 6, wy + 2, 2, 0.5);
      g.fillRect(wx + 3 - s * 5, wy + 3, 1.5, 0.5);
      const d = (now / 2600) % 1;
      if (d < 0.12) { g.fillStyle = '#9ad4ff'; g.fillRect(wx, sy + 35 + d / 0.12 * 3.5, 0.5, 1); }
      else if (d < 0.5) {
        const r = (d - 0.12) / 0.38 * 7;
        g.strokeStyle = `rgba(180,225,255,${0.6 * (1 - (d - 0.12) / 0.38)})`; g.lineWidth = 0.5;
        g.beginPath(); g.ellipse(wx, wy + 1, r, r * 0.38, 0, 0, Math.PI * 2); g.stroke();
      }
    },
  };
}

export function makeSign() {
  const P = new Pix(24 * S, 30 * S);
  shadow(P, 26, 54, 13, 4);
  // tufts and stones at the foot of the post
  ball(P, 19, 53, 3.5, 2.5, STONE.slice(1)); ball(P, 30, 54, 3, 2, STONE.slice(1));
  beam(P, 22, 18, 6, 36, true, 0.45);
  for (const [x, h] of [[17, 4], [18, 6], [20, 3], [28, 5], [29, 3], [31, 4]]) for (let k = 0; k < h; k++) P.set(x + (k > 2 ? (x < 24 ? -1 : 1) : 0), 54 - k, LEAVES[1 + (k > 1 ? 1 : 0) + (k > 3 ? 1 : 0)]);
  // the board: two planks, a carved border, nails, and a little roof of shadow under it
  const bx = 4, by = 8, bw = 40, bh = 20;
  for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
    const ex = Math.min(x - bx, bx + bw - 1 - x), ey = Math.min(y - by, by + bh - 1 - y);
    if (ex < 2 && ey < 2 && ex + ey < 2) continue;
    if (ex === 0 || ey === 0) { P.set(x, y, WOOD[0]); continue; }
    let v = 0.62 + (vn(x / 7, y * 1.3) - 0.5) * 0.3;
    if (y === by + 1) v += 0.25;
    if (y === by + 10) v -= 0.4;                        // the seam between the planks
    if (y === by + bh - 2 || x === bx + bw - 2) v -= 0.3;
    if ((ex === 3 || ey === 3) && ex >= 3 && ey >= 3) v -= 0.22;   // carved border
    P.set(x, y, ramp(WOOD, v, x, y));
  }
  for (const [x, y] of [[bx + 5, by + 5], [bx + bw - 6, by + 5], [bx + 5, by + 14], [bx + bw - 6, by + 14]]) { P.set(x, y, IRON[5]); P.set(x + 1, y + 1, IRON[1]); }
  for (let x = bx + 9; x < bx + bw - 9; x++) { if (rnd(x * 1.7) > 0.25) P.set(x, by + 7, WOOD[1]); if (x < bx + bw - 15 && rnd(x * 2.3) > 0.25) P.set(x, by + 13, WOOD[1]); }
  for (let x = 22; x < 28; x++) P.tint(x, by + bh, '#000000', 0.45);
  return { img: P.canvas(), ax: 12, ay: 27 };
}

export function makeBench(o) {
  const P = new Pix(28 * S, 26 * S), base = 46;
  shadow(P, 30, base, 27, 6, 0.38);
  // legs and a stretcher
  for (const x of [6, 46]) beam(P, x, 26, 5, base - 26, true, 0.4);
  beam(P, 9, 36, 38, 3, false, 0.3);
  // thick top, plank by plank, end grain at the ends
  for (let y = 18; y < 28; y++) for (let x = 2; x < 54; x++) {
    const p = Math.floor((x - 2) / 17), fx = (x - 2) % 17;
    let v = 0.6 + (rnd(p * 3.3) - 0.5) * 0.2 + (vn(x / 6, y * 1.2 + p) - 0.5) * 0.2;
    if (y === 18) v += 0.3;
    if (y >= 21) v -= 0.25 + (y - 21) * 0.04;
    if (fx === 0 && y < 21) v -= 0.3;
    if (y === 27) v = 0.05;
    P.set(x, y, ramp(WOOD, v, x, y));
  }
  // a vise on the left end
  P.rect(0, 16, 6, 10, IRON[2]); P.rect(0, 16, 6, 1, IRON[5]); P.rect(1, 18, 1, 8, IRON[4]);
  P.rect(-1, 21, 3, 1, IRON[5]);
  // a log waiting to be worked
  for (let y = 9; y < 18; y++) for (let x = 8; x < 26; x++) {
    const t = (y - 9) / 9;
    P.set(x, y, ramp(['#2a1608', '#4a2c14', '#6a4420', '#8a5c30'], 0.9 - t * 0.8 + (rnd(x * 1.3 + y) - 0.5) * 0.2, x, y));
  }
  for (let y = 9; y < 18; y++) for (let x = 26; x < 30; x++) {
    const d = Math.hypot(x - 26.5, (y - 13.5) * 0.45);
    if (d > 3.2) continue;
    P.set(x, y, d < 1 ? '#8a6438' : (Math.round(d * 2) % 2 ? '#c8a070' : '#dcb888'));
  }
  // a mallet, a chisel and a hand saw
  P.rect(32, 14, 8, 4, WOOD[5]); P.rect(32, 14, 8, 1, WOOD[6]); P.rect(39, 15, 7, 2, WOOD[4]);
  P.rect(34, 8, 12, 4, IRON[5]); P.rect(34, 11, 12, 1, IRON[3]);
  for (let x = 34; x < 46; x += 2) P.set(x, 12, IRON[3]);
  P.rect(46, 7, 5, 6, '#7a3c18'); P.rect(47, 9, 3, 2, '#3a1a08');
  P.rect(12, 18, 10, 1, IRON[6]); P.rect(22, 18, 6, 1, WOOD[5]);
  // shavings
  for (const [x, y] of [[12, 42], [18, 44], [40, 42], [30, 45], [24, 41]]) { P.set(x, y, '#e0bc84'); P.set(x + 1, y, '#c8a070'); P.set(x + 1, y - 1, '#e0bc84'); }
  return { img: P.canvas(), x: o.x * TILE + 8 - 14, y: o.y * TILE + 15 - 23, sortY: o.y * TILE + 15 };
}

export function makeStall(o, bare) {
  const P = new Pix(30 * S, 34 * S), bakery = o.type === 'bakery';
  const stripe = bakery ? [['#6a1a16', '#9a2a24', '#c8403a', '#e0645a'], ['#a8988a', '#d0c4b4', '#f0e6d8', '#fffaf0']]
    : [['#14305a', '#1e4a88', '#2a6ab0', '#4a8ad0'], ['#a0aab8', '#c8d2e0', '#e8f0f8', '#ffffff']];
  shadow(P, 32, 62, 28, 6);
  // corner poles
  for (const x of [6, 50]) beam(P, x, 16, 4, 48, true, 0.4);
  // the counter, with a cloth hung over its front
  for (let y = 38; y < 60; y++) for (let x = 2; x < 58; x++) {
    let col;
    if (y < 42) col = ramp(WOOD, y === 38 ? 0.95 : y === 41 ? 0.2 : 0.65 - x / 120, x, y);
    else {
      const t = (y - 42) / 18, fold = (x % 7 < 2 ? -0.12 : x % 7 === 2 ? 0.1 : 0);
      const band = y > 54 && y < 57;
      col = band ? stripe[0][2] : stripe[1][clamp(Math.round(2.6 - t * 1.2 + fold * 5 - (x > 50 ? 1 : 0)), 0, 3)];
      if (y >= 58) col = y === 59 && (x % 6 < 3) ? null : stripe[1][0];
    }
    if (col) P.set(x, y, col);
  }
  // the striped awning with a scalloped edge, lit from above
  for (let y = 4; y < 22; y++) for (let x = 0; x < 60; x++) {
    const sx = Math.floor(x / 10) % 2, fx = x % 10;
    if (y >= 18) { const sc = Math.hypot(fx - 4.5, (y - 18) * 1.6); if (sc > 5.5) continue; }
    let v = 0.85 - (y - 4) / 18 * 0.45 + (y < 7 ? 0.15 : 0) - (x > 48 ? 0.2 : 0) + Math.sin(fx / 9 * Math.PI) * 0.1;
    if (y === 4) v = 1;
    if (y >= 18 && Math.hypot(fx - 4.5, (y - 18) * 1.6) > 4.5) v = 0.05;
    P.set(x, y, ramp(stripe[sx], v, x, y));
  }
  for (let x = 0; x < 60; x++) P.set(x, 3, x % 10 < 5 ? stripe[0][1] : stripe[1][1]);
  for (let y = 22; y < 30; y++) for (let x = 8; x < 52; x++) P.tint(x, y, '#000000', 0.25 * (1 - (y - 22) / 8));
  if (!bare) {
    if (bakery) {
      const BREAD = ['#5a2e10', '#8a4a1a', '#b46a2a', '#d8944a', '#f0be78'];
      for (const [x, y, rx, ry] of [[12, 34, 7, 4], [27, 33, 8, 4.5], [43, 34, 7, 4], [19, 38, 6, 3.5], [36, 38, 6, 3.5]]) {
        ball(P, x, y, rx, ry, BREAD);
        for (let k = -1; k <= 1; k++) { P.set(x + k * 3, y - 1, BREAD[1]); P.set(x + k * 3 + 1, y - 2, BREAD[1]); }   // scoring
        P.set(x - Math.round(rx / 2), y - Math.round(ry / 2), '#fff0c8');
      }
      // a basket of buns at the end
      for (let y = 36; y < 41; y++) for (let x = 47; x < 57; x++) P.set(x, y, (x + y) % 2 ? '#8a6a3a' : '#a8844a');
      for (const bx of [49, 53, 51]) ball(P, bx + 0.5, bx === 51 ? 33 : 35, 2.5, 2, BREAD.slice(1));
    } else {
      // crushed ice, and fish laid out on it
      for (let x = 4; x < 56; x++) for (let k = 0; k < 3; k++) if (rnd(x * 3.1 + k) > 0.3) P.set(x, 37 + k, k === 0 ? '#ffffff' : rnd(x + k) > 0.5 ? '#d0e8f8' : '#a8c8e0');
      for (const [x, y, flip] of [[8, 33, 0], [24, 32, 1], [38, 33, 0], [16, 36, 1], [32, 36, 0]]) {
        for (let i = 0; i < 14; i++) {
          const ww = Math.round(Math.sin((i + 1) / 13 * Math.PI) * 2.6);
          const xx = flip ? x + 13 - i : x + i;
          for (let j = -ww; j <= ww; j++) P.set(xx, y + j, j < 0 ? '#c8d8e8' : j === 0 ? '#8aa4c0' : '#5a7898');
        }
        const tx = flip ? x - 1 : x + 14;
        for (let j = -2; j <= 2; j++) P.set(tx, y + j, '#6a88a8'); P.set(tx + (flip ? -1 : 1), y - 2, '#6a88a8'); P.set(tx + (flip ? -1 : 1), y + 2, '#6a88a8');
        P.set(flip ? x + 11 : x + 2, y - 1, '#101018');
      }
      ball(P, 50, 34, 5, 3.5, ['#6a1a10', '#9a3020', '#c84a30', '#e8785a']);   // a crab
      P.set(46, 31, '#c84a30'); P.set(54, 31, '#c84a30');
    }
  } else {
    // only crumbs or meltwater are left
    for (const [x, y] of bakery ? [[14, 37], [26, 38], [40, 37], [33, 39]] : [[12, 38], [30, 38], [44, 39]]) P.set(x, y, bakery ? '#d8944a' : '#a8c8e0');
  }
  return { img: P.canvas(), x: o.x * TILE + 8 - 15, y: o.y * TILE + 15 - 31, sortY: o.y * TILE + 15 };
}

// The cinder door: a low iron door set in the black rock, cracks glowing like coals.
const CINDER = ['#140e0e', '#201818', '#2c2220', '#3a2e2a', '#4a3c36', '#5c4c44'];
export function makeDoor(o) {
  const P = new Pix(24 * S, 36 * S), cx = 24, bot = 72;
  // rough rock around the door, in big wedge blocks
  for (let y = 0; y < bot; y++) for (let x = 0; x < 48; x++) {
    const dx = (x + 0.5 - cx) / 24, dy = (y - bot) / 72;
    if (dx * dx + dy * dy > 1 - vn(x / 3, y / 3) * 0.06) continue;
    const ang = Math.atan2(bot - y, x + 0.5 - cx), blk = Math.floor(ang * 3.5);
    let v = 0.4 + (rnd(blk * 2.7) - 0.5) * 0.3 + (vn(x / 3, y / 3) - 0.5) * 0.3 - dx * 0.2;
    if (Math.abs(ang * 3.5 - Math.round(ang * 3.5)) < 0.05) v = 0;
    P.set(x, y, ramp(CINDER, v, x, y));
  }
  // the iron door: riveted plates
  const seams = [];
  for (let y = 20; y < bot; y++) for (let x = 10; x < 38; x++) {
    const dx = (x + 0.5 - cx) / 14, dy = (y - bot) / 52;
    const d = dx * dx + dy * dy;
    if (d > 1) continue;
    if (d > 0.86) { P.set(x, y, '#0a0606'); continue; }
    let v = 0.45 - dx * 0.25 + (vn(x / 4, y / 6) - 0.5) * 0.2;
    if ((y - 20) % 13 === 0) v -= 0.3;
    if ((y - 20) % 13 === 1) v += 0.2;
    P.set(x, y, ramp(['#1a1416', '#2a2224', '#3a3034', '#4e4246', '#62565a'], v, x, y));
    if ((y - 20) % 13 === 3 && (x - 10) % 6 === 3) { P.set(x, y, '#8a7e80'); P.set(x + 1, y + 1, '#1a1416'); }
  }
  // glowing cracks
  for (const [x0, y0, steps] of [[18, 30, [[1, 1], [0, 1], [1, 1], [1, 1], [0, 1]]], [28, 42, [[1, 1], [1, 1], [-1, 1], [0, 1]]], [16, 54, [[1, 1], [1, 1], [1, 0], [1, 1]]], [32, 60, [[-1, 1], [0, 1], [-1, 1]]], [24, 26, [[0, 1], [1, 1]]]]) {
    let x = x0, y = y0;
    for (const [dx, dy] of steps) { seams.push([x, y]); P.set(x, y, '#ff8a2a'); P.set(x, y - 1, '#ffd080', 0.7); x += dx; y += dy; }
  }
  // a ring handle
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 1], [2, 1], [-1, 2], [2, 2], [0, 3], [1, 3]]) P.set(30 + dx, 50 + dy, dy < 2 ? '#e0b880' : '#9a7048');
  const wx = o.x * TILE + 8, wy = (o.y + 1) * TILE;
  return {
    img: P.canvas(), x: wx - 12, y: wy - 36, sortY: wy - 1,
    light: { x: wx, y: o.y * TILE + 4, r: 20 },
    anim(g, sx, sy, now) {
      // the cracks breathe like coals
      const k = 0.5 + Math.sin(now / 700 + o.x) * 0.5;
      g.fillStyle = `rgba(255,${200 + Math.round(k * 40)},${120 + Math.round(k * 60)},${(0.25 + k * 0.5).toFixed(2)})`;
      for (const [x, y] of seams) g.fillRect(sx + x / 2, sy + y / 2, 0.5, 0.5);
    },
  };
}

export function makeLantern(o) {
  const P = new Pix(10 * S, 24 * S);
  shadow(P, 10, 44, 7, 2.5);
  // stone footing and a timber post
  for (let y = 38; y < 44; y++) for (let x = 5; x < 15; x++) P.set(x, y, ramp(STONE, (y === 38 ? 0.9 : 0.5) - (x > 11 ? 0.25 : 0) + (rnd(x * 3 + y) - 0.5) * 0.15, x, y));
  beam(P, 8, 14, 4, 24, true, 0.45);
  // an iron lantern: a peaked cap with a ring, four glass panes and a base
  P.set(10, 0, IRON[5]); P.set(9, 1, IRON[4]); P.set(11, 1, IRON[4]); P.set(10, 2, IRON[3]);
  for (let k = 0; k < 4; k++) for (let x = 10 - 2 - k; x < 10 + 2 + k; x++) P.set(x, 2 + k, k === 3 ? IRON[1] : x < 10 ? IRON[4] : IRON[2]);
  for (let y = 6; y < 15; y++) for (let x = 4; x < 16; x++) {
    const fx = x - 4;
    const fr = fx === 0 || fx === 11 || fx === 5 || fx === 6;
    if (fr) { P.set(x, y, fx === 0 ? IRON[4] : IRON[1]); continue; }
    const d = Math.hypot(x + 0.5 - 10, (y - 11) * 0.8);
    P.set(x, y, d < 2 ? '#fff8d8' : d < 3.5 ? '#ffe08a' : d < 5 ? '#ffc858' : '#e89a3a');
  }
  for (let x = 3; x < 17; x++) { P.set(x, 15, IRON[4]); P.set(x, 16, IRON[1]); }
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return {
    img: P.canvas(), x: x - 5, y: y - 22, sortY: y, light: { x, y: y - 18, r: 22 },
    anim(g, sx, sy, now) {
      // the flame flickers
      const f = Math.floor(now / 120 + o.x * 3) % 4;
      g.fillStyle = f === 0 ? '#fffbe8' : f === 2 ? '#ffd070' : '#fff0b0';
      g.fillRect(sx + 4.5, sy + 4.5 + (f === 1 ? -0.5 : 0), 1, 1.5);
    },
  };
}
