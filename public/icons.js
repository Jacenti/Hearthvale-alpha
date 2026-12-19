// Item icons: 32 x 32 pixel art drawn in code.
// Each icon is built from shapes (masks). Every shape gets a five-colour ramp (dark to light)
// and is lit from the top left; overlapping parts get a dark edge so they read apart,
// and a final pass draws a dark outline around the whole icon.
const N = 32;

// ---------- colour helpers ----------
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hx = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hx(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, k) => mix(c, '#0c0810', k);
const cl = (v) => Math.max(0, Math.min(4, Math.round(v)));

// ---------- palettes (dark to light) ----------
// Ember steel: a dark, smoky metal whose edges and seams glow
const EMBER_STEEL = ['#140e10', '#2a1e22', '#40302f', '#5e4640', '#86685a'];
const R = {
  wood:    ['#3a2212', '#5c381c', '#7f5128', '#a46c38', '#c8904e'],
  dwood:   ['#26160a', '#3e2614', '#58381e', '#74502c', '#90683c'],
  pale:    ['#4a3418', '#7a5a2e', '#a88048', '#ccaa6c', '#ecd29a'],
  leather: ['#24120a', '#40220e', '#5e3416', '#7c4a22', '#9a6430'],
  cork:    ['#5a3e22', '#86603a', '#ae8454', '#ceaa76', '#e8cc9c'],
  twine:   ['#5a4a2a', '#867048', '#b09a68', '#d4c08e', '#f0e2b8'],
  stone:   ['#2c2c36', '#4a4a58', '#6c6c7c', '#9494a4', '#c4c4d0'],
  rock:    ['#2a241e', '#463c32', '#64584a', '#867a68', '#aca08a'],
  iron:    ['#262a34', '#444c5a', '#687282', '#98a2b0', '#d0d8e2'],
  copper:  ['#46180a', '#7a3414', '#b25a22', '#e08a3a', '#ffc282'],
  gold:    ['#5a3606', '#9a660e', '#d49e1c', '#f6cc3c', '#fff0a0'],
  essence: ['#34304a', '#58527a', '#8680a8', '#b6b0d2', '#e8e4f6'],
  red:     ['#480c0e', '#86181c', '#c42e30', '#ec5a4c', '#ff9c88'],
  white:   ['#6a6c7a', '#9a9cac', '#c6c8d4', '#e6e8f0', '#ffffff'],
  slime:   ['#14501e', '#24782c', '#3ca23c', '#6ccc54', '#b6f28a'],
  gel:     ['#0a4a56', '#10727a', '#1ea8a8', '#4ad8cc', '#bafff2'],   // slime gel: the slimes' aqua jelly
  silk:    ['#6a6478', '#9a94aa', '#c6c0d4', '#e4e0ee', '#ffffff'],
  hole:    ['#0e0a0a', '#1a1210', '#241a16', '#30241c', '#3c2e24'],
  frost:   ['#1e3450', '#3a5e84', '#6a94bc', '#a8cce8', '#e8f6ff'],
  ice:     ['#2a5a8a', '#4a8ac0', '#7ab8e8', '#b8e4ff', '#f4fcff'],
  silver:  ['#3a3e4a', '#5e6472', '#8a92a2', '#bcc4d0', '#eef2f8'],
  hide:    ['#2a180c', '#4a2c16', '#6a4224', '#8a5a34', '#a87648'],
  pelt:    ['#2a2c32', '#464a54', '#6a707a', '#9aa0aa', '#cfd4da'],
  meat:    ['#4a0e10', '#7a1c1e', '#b0343a', '#d8606a', '#f0a0a8'],
  fat:     ['#a89a8a', '#c8baa8', '#e0d4c4', '#f0e8dc', '#fffaf2'],
  bread:   ['#5a300e', '#8a5018', '#c07c2c', '#e4a850', '#f8d690'],
  cloth:   ['#3a2a1a', '#5e4428', '#86643c', '#ac8a5a', '#d0b282'],
  willow:  ['#3a3622', '#5e5838', '#86805a', '#aea67e', '#d4cca4'],
  pine:    ['#3a140c', '#64261a', '#94402a', '#bc6040', '#e08a5c'],
  night:   ['#121418', '#22262e', '#363c48', '#525a68', '#7a8494'],
  scale:   ['#0a2422', '#14403c', '#226860', '#3a9488', '#7acabc'],
  dusk:    ['#160e20', '#2a1c3a', '#433058', '#624a7c', '#8e74a8'],
  // Stage 7: the ember tier
  ember:   ['#2a1c1e', '#4a3434', '#6a4c48', '#c85a1e', '#ffb040'],
  embglow: ['#5a1404', '#9a300a', '#e8641a', '#ffa840', '#fff0b0'],
  char:    ['#120c0c', '#201818', '#30262a', '#40343a', '#5a4a4c'],
  drake:   ['#2a0c08', '#4a1a10', '#6e2a18', '#963e22', '#c25a32'],
  demon:   ['#3a0806', '#6a120c', '#a82416', '#d8461e', '#f87a3a'],
  horn:    ['#3a3028', '#6a5a48', '#9a8a70', '#c8b898', '#ece0c4'],
};
const BARK = {
  logs:        { bark: ['#2e1c0e', '#4a2e18', '#6a4424', '#8a5c32', '#a87444'], end: ['#8a5c34', '#b0804c', '#d0a46a', '#e6c48c', '#f6e0b0'] },
  oak_logs:    { bark: ['#1c1008', '#301c0e', '#4a2c16', '#64401e', '#7c5428'], end: ['#6a4424', '#906038', '#b4844e', '#cca46a', '#e2c28c'] },
  willow_logs: { bark: ['#363624', '#545238', '#74704c', '#948e62', '#b2ac80'], end: ['#9a9060', '#bcb282', '#d8d0a2', '#ece6c2', '#faf6e0'] },
  pine_logs:   { bark: ['#3a140c', '#5e2414', '#84381e', '#a8502a', '#c86e3c'], end: ['#b08a4a', '#d0aa66', '#e8c886', '#f6e0aa', '#fff4d0'] },
  ashwood_logs: { bark: ['#0e0a0a', '#1a1414', '#2a2020', '#3a2e2c', '#4e403c'], end: ['#7a1e08', '#b0400e', '#e06a1a', '#ff9a3a', '#ffd080'] },
};
const FISH = {
  minnow: { body: ['#3c4654', '#62707e', '#909eaa', '#c4ced6', '#eef4f8'], fin: ['#4a5462', '#6e7a88', '#98a4b0', '#c0c8d0', '#e0e6ea'] },
  perch:  { body: ['#2c3c12', '#4c6418', '#7a8c24', '#b4b844', '#e8e486'], fin: ['#6a2408', '#a03c10', '#d4601a', '#f08a2e', '#ffb860'] },
  pike:   { body: ['#1a2c1c', '#2c4630', '#46663e', '#6e8a4e', '#a6b874'], fin: ['#2a3a22', '#40542e', '#5c7040', '#7e8e56', '#a4b07a'] },
};
const COOKED = {
  minnow: ['#4a240e', '#7a4018', '#ae6626', '#d89444', '#f4c27a'],
  perch:  ['#42200c', '#703814', '#a45a22', '#d08638', '#eeb468'],
  pike:   ['#3a1c0a', '#663212', '#965220', '#c27c34', '#e4a858'],
};
const BURNT = ['#08060a', '#141012', '#221c1c', '#342a26', '#4a3c34'];
const GLOW = {
  leaf_rune:  ['#1e5a14', '#3a8a1e', '#6cc63a', '#a8f070', '#e8ffc8'],
  earth_rune: ['#5a3010', '#8a5018', '#c47e2c', '#f0ae4a', '#ffe0a0'],
  frost_rune: ['#1a4a6a', '#2a74a0', '#4aa4d8', '#8ad4ff', '#e0f6ff'],
  tide_rune:  ['#0a3a5a', '#14649a', '#2a9ad8', '#7acaff', '#d8f2ff'],
  ember_rune: ['#5a1404', '#9a300a', '#e8641a', '#ffa840', '#fff0b0'],
};

// ---------- masks ----------
const blank = () => new Uint8Array(N * N);
function maskOf(test) {
  const m = blank();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (test(x + 0.5, y + 0.5)) m[y * N + x] = 1;
  return m;
}
const or = (...ms) => { const m = blank(); for (const a of ms) for (let i = 0; i < m.length; i++) if (a[i]) m[i] = 1; return m; };
const minus = (a, b) => a.map((v, i) => (v && !b[i] ? 1 : 0));
const and = (a, b) => a.map((v, i) => (v && b[i] ? 1 : 0));
function ell(cx, cy, rx, ry, ang = 0) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return maskOf((x, y) => {
    const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = -dx * s + dy * c;
    return (u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1;
  });
}
const rect = (x0, y0, w, h) => maskOf((x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h);
function poly(pts) {
  return maskOf((x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}
// A thick line, its radius going from r0 to r1
function seg(x0, y0, x1, y1, r0, r1 = r0) {
  const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
  return maskOf((x, y) => {
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2));
    const px = x0 + dx * t, py = y0 + dy * t, r = r0 + (r1 - r0) * t;
    return (x - px) ** 2 + (y - py) ** 2 <= r * r;
  });
}
// A curve as a chain of discs: f(t) gives [x, y, r]
function curve(f, steps = 60) {
  const pts = []; for (let i = 0; i <= steps; i++) pts.push(f(i / steps));
  return maskOf((x, y) => pts.some(([px, py, r]) => (x - px) ** 2 + (y - py) ** 2 <= r * r));
}
function edgeOf(m) {   // the mask's own border pixels
  const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
  return maskOf((fx, fy) => { const x = fx - 0.5, y = fy - 0.5; return at(x, y) && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)); });
}

// ---------- shading: each returns a ramp index (0 dark .. 4 light) for a pixel ----------
const LX = -0.55, LY = -0.68, LZ = 0.48;
const flat = (i) => () => i;
function sphere(cx, cy, rx, ry, lift = 0) {
  return (x, y) => {
    const nx = Math.max(-1, Math.min(1, (x + 0.5 - cx) / rx)), ny = Math.max(-1, Math.min(1, (y + 0.5 - cy) / ry));
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const d = nx * LX + ny * LY + nz * LZ;
    return cl((d + 0.35) * 3.4 + lift);
  };
}
// A round rod: lit along its top-left side
function cyl(x0, y0, x1, y1, r, lift = 0) {
  let nx = -(y1 - y0), ny = x1 - x0; const L = Math.hypot(nx, ny); nx /= L; ny /= L;
  if (nx + ny > 0) { nx = -nx; ny = -ny; }          // point the normal up-left, toward the light
  return (x, y) => {
    const t = ((x + 0.5 - x0) * nx + (y + 0.5 - y0) * ny) / r;
    return cl(2 + t * 2.1 + lift - (t < -0.55 ? 0.6 : 0));
  };
}
// Flat plates: lighter on edges facing the light, darker on the far side
function bevel(base = 2) {
  return (x, y, at) => {
    let i = base;
    const up = !at(x, y - 1), lf = !at(x - 1, y), dn = !at(x, y + 1), rt = !at(x + 1, y);
    if (up || lf) i += 1; if (up && lf) i += 1;
    if (dn || rt) i -= 1; if (dn && rt) i -= 1;
    return i;
  };
}
const add = (a, b) => (x, y, at) => a(x, y, at) + b(x, y, at);
const vgrad = (y0, y1, from = 4, to = 1) => (x, y) => from + (to - from) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));

// ---------- the canvas we paint into ----------
class Pic {
  constructor() { this.c = new Array(N * N).fill(null); this.o = new Array(N * N).fill(null); }
  // Paint a shape. edge: darken existing pixels around it so the new part stands out.
  paint(m, ramp, shade = bevel(), { edge = true, ol } = {}) {
    ol = ol || dark(ramp[0], 0.5);
    const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
    if (edge) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (!m[i] && this.c[i] && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.c[i] = ol;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (m[i]) { this.c[i] = ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(shade(x, y, at))))]; this.o[i] = ol; }
    }
    return this;
  }
  dot(x, y, col) { if (x >= 0 && y >= 0 && x < N && y < N && this.c[y * N + x]) this.c[y * N + x] = col; return this; }
  // Tint pixels near a mask (a soft glow), without adding new pixels
  glow(m, col, k) {
    const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (m[i] || !this.c[i]) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy)) { near = true; break; }
      if (near) this.c[i] = mix(this.c[i], col, k);
    }
    return this;
  }
  canvas() {
    // Outline: every empty pixel touching the icon takes the dark edge colour of its neighbour.
    // On the lit (top and left) side the outline is softened toward the colour it wraps,
    // so shapes keep a firm shadow edge without a hard black box all round.
    const c = this.c.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (this.c[i]) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        const j = Y * N + X;
        if (this.c[j] && this.o[j]) { c[i] = dx > 0 || dy > 0 ? mix(this.o[j], this.c[j], 0.28) : this.o[j]; break; }
      }
    }
    // A soft shadow under the icon, down and to the right
    const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (c[i]) { const [r, g, b] = rgb(c[i]); img.data.set([r, g, b, 255], i * 4); }
      else if (x > 0 && y > 0 && c[(y - 1) * N + x - 1]) img.data.set([0, 0, 0, 70], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
  finish() { return this.canvas().toDataURL(); }
}

// ---------- materials ----------
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
// Metal ramps get a sixth, near-white tone for the hot spot of polished plate
const shiny = (M) => (M.length > 5 ? M : [...M, mix(M[4], '#fffcf0', 0.6)]);
const mirror = (pts) => pts.map(([x, y]) => [N - x, y]);
// Polished metal: a ball lit from the top left with a sharp hot spot and a dark band just
// under its middle, where the polish reflects the ground. Reads as shine, not paint.
function metal(cx, cy, rx, ry, lift = 0) {
  return (x, y) => {
    const nx = clamp1((x + 0.5 - cx) / rx), ny = clamp1((y + 0.5 - cy) / ry);
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const d = nx * LX + ny * LY + nz * LZ;
    let v = (d + 0.24) * 3.3 + lift;
    if (ny > 0.2 && ny < 0.5 && nx > -0.75) v -= 0.75;
    if (d > 0.9) v = 5;
    return v;
  };
}
// A polished metal column (a leg, a greave): round across, straight along
function metalCol(cx, r, lift = 0) {
  return (x) => {
    const nx = clamp1((x + 0.5 - cx) / r), nz = Math.sqrt(1 - nx * nx);
    const d = nx * LX * 1.15 + nz * 0.62 - 0.12;
    let v = (d + 0.22) * 3.4 + lift;
    if (nx > 0.2 && nx < 0.55) v -= 0.75;
    if (d > 0.7) v = 5;
    return v;
  };
}
// Leather and cloth: a gentle ball with no hot spot
function soft(cx, cy, rx, ry, lift = 0) {
  return (x, y) => {
    const nx = clamp1((x + 0.5 - cx) / rx), ny = clamp1((y + 0.5 - cy) / ry);
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const d = nx * LX + ny * LY + nz * LZ;
    return (d + 0.55) * 2.3 + lift;
  };
}
// Hanging folds: soft vertical waves in cloth or leather
const fold = (k, amp, ph = 0, lean = 0) => (x, y) => amp * Math.sin((x + 0.5 + (y - 16) * lean) * k + ph);
// Stitches: every other pixel along a path, only where something is already painted
function stitch(p, pts, col, gap = 2) {
  let last = -1, n = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0);
    for (let s = 0; s <= L; s += 0.4) {
      const x = Math.floor(x0 + ((x1 - x0) * s) / L), y = Math.floor(y0 + ((y1 - y0) * s) / L), k = y * N + x;
      if (k === last) continue;
      last = k;
      if (n++ % gap === 0) p.dot(x, y, col);
    }
  }
}
const spark = (p, x, y, col = '#ffffff') => p.dot(x, y, col);

// ---------- shared parts ----------
function handle(p, x0, y0, x1, y1, r, ramp = R.wood) {
  const m = seg(x0, y0, x1, y1, r);
  p.paint(m, ramp, cyl(x0, y0, x1, y1, r));
  // wood grain: a broken dark streak down the shaded side, and a light one on the lit side
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
  let nx = -uy, ny = ux; if (nx + ny > 0) { nx = -nx; ny = -ny; }
  for (const [a, b] of [[0.12, 0.34], [0.46, 0.62], [0.74, 0.9]]) {
    const o = -r * 0.45;
    p.paint(and(m, seg(x0 + (x1 - x0) * a + nx * o, y0 + (y1 - y0) * a + ny * o, x0 + (x1 - x0) * b + nx * o, y0 + (y1 - y0) * b + ny * o, 0.45)), ramp, flat(1), { edge: false });
  }
  p.paint(and(m, seg(x0 + (x1 - x0) * 0.2 + nx * r * 0.5, y0 + (y1 - y0) * 0.2 + ny * r * 0.5, x0 + (x1 - x0) * 0.5 + nx * r * 0.5, y0 + (y1 - y0) * 0.5 + ny * r * 0.5, 0.4)), ramp, flat(4), { edge: false });
  p.paint(ell(x0, y0, r * 0.95, r * 0.95), ramp, flat(1), { edge: false });   // the butt end
}
function wrap(p, x0, y0, x1, y1, r, ramp, bands = 4) {
  const m = seg(x0, y0, x1, y1, r);
  p.paint(m, ramp, cyl(x0, y0, x1, y1, r));
  for (let k = 1; k < bands; k++) {
    const t = k / bands, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    p.paint(and(seg(x - 1.4, y - 1.4, x + 1.4, y + 1.4, 0.55), m), ramp, flat(0.6), { edge: false });
    p.paint(and(seg(x - 1.4 + 0.9, y - 1.4 - 0.2, x + 1.4 + 0.9, y + 1.4 - 0.2, 0.4), m), ramp, flat(3.4), { edge: false });
  }
}
// A bearded axe head: a socket round the haft, a neck, and a blade swept into a curved edge
function axeHead(p, M, ox = 0, oy = 0, crude = false, loose = false, glow = null) {
  M = crude ? M : shiny(M);
  const cx = 15.6 + ox, cy = 10 + oy, R0 = 12.4;
  const arc = [];
  for (let a = -46; a <= 54; a += 5) arc.push([cx + R0 * Math.cos((a * Math.PI) / 180), cy + R0 * Math.sin((a * Math.PI) / 180)]);
  const pts = [[14.6 + ox, 7 + oy], [16.5 + ox, 6.2 + oy], [19.6 + ox, 6.6 + oy], ...arc, [21.2 + ox, 16.4 + oy], [19.6 + ox, 13.2 + oy], [16.5 + ox, 13.6 + oy], [14.4 + ox, 12 + oy], [13.6 + ox, 9.5 + oy]];
  let m = poly(pts);
  if (crude) m = minus(m, or(ell(cx + 10.6, cy - 3.6, 1.3, 1.3), ell(cx + 9.8, cy + 5.6, 1.4, 1.2), ell(cx + 11.2, cy + 1.5, 0.9, 0.9)));
  // the flat cheek of the blade: lit toward the top left, with a soft sheen across it
  p.paint(m, M, crude ? soft(18 + ox, 7 + oy, 10, 10) : (x, y) => 2.7 - (x - ox - 20) * 0.05 - (y - oy - 9) * 0.11 + (Math.abs(x - ox - 22 + (y - oy - 9) * 0.55) < 0.9 ? 1 : 0));
  // the honed edge: a bright band, and the grind line behind it
  const ring = (r0, r1) => and(m, minus(ell(cx, cy, r1, r1), ell(cx, cy, r0, r0)));
  p.paint(ring(R0 - 2.9, R0 - 2.2), M, flat(crude ? 1 : 1.3), { edge: false });
  if (glow) { p.glow(ring(R0 - 2.2, R0 + 1), glow[3], 0.4); p.paint(ring(R0 - 2.2, R0 + 1), glow, (x, y) => (y - oy < 9 ? 4 : 3), { edge: false }); }
  else p.paint(ring(R0 - 2.2, R0 + 1), M, (x, y) => (y - oy < 9 ? (crude ? 3 : 5) : crude ? 3 : 4), { edge: false });
  // the socket, wrapped round the haft
  const sock = ell(16.4 + ox, 9.9 + oy, 3.9, 2.7, -1.0);
  p.paint(sock, M, crude ? soft(15 + ox, 8 + oy, 4, 4) : metal(15.2 + ox, 8.6 + oy, 3.6, 4.2, 0.7), { edge: true });
  if (loose) p.paint(ell(16.4 + ox, 9.9 + oy, 1.8, 1.1, -1.0), R.hole, flat(0), { edge: false });
  if (crude) {
    p.paint(and(sock, or(seg(14 + ox, 8 + oy, 18.6 + ox, 9.4 + oy, 0.6), seg(13.8 + ox, 10.4 + oy, 18.4 + ox, 11.8 + oy, 0.6))), R.twine, flat(3), { edge: false });
  } else if (!loose) {
    p.dot(20 + ox, 9 + oy, M[1]).dot(19 + ox, 9 + oy, M[4]);        // a rivet on the cheek
  }
  if (!crude) { spark(p, Math.round(cx + 8.2), Math.round(cy - 8.6), M[5]); spark(p, Math.round(cx + 9.4), Math.round(cy - 7.4), M[5]); }
}
function pickHead(p, M, ox = 0, oy = 0, hole = false, glow = null) {
  const crude = M === R.stone;
  M = crude ? M : shiny(M);
  const A = [4.5, 14.5], B = [30, 9.5], C = [20.5, 0.5];
  const at = (t) => [(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * C[0] + t * t * B[0] + ox, (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * C[1] + t * t * B[1] + oy];
  const m = curve((t) => [...at(t), 0.5 + 2.2 * Math.sin(Math.PI * t) ** 0.75]);
  p.paint(m, M, crude ? bevel(2) : (x, y, a) => bevel(2)(x, y, a) + (a(x, y - 1) && !a(x, y + 1) ? -0.3 : 0.2));
  p.paint(and(m, curve((t) => { const [x, y] = at(t); return [x - 0.4, y - 1.5, 0.8]; })), glow || M, flat(glow ? 3.4 : crude ? 4 : 4.6), { edge: false });
  p.paint(and(m, curve((t) => { const [x, y] = at(t); return [x + 0.3, y + 1.6, 0.6]; })), M, flat(0.8), { edge: false });
  const [mx, my] = at(0.53);
  // a collar binding the head to the haft
  const col = ell(mx, my + 0.5, 2.6, 3.3, -0.5);
  if (hole) p.paint(ell(mx, my + 0.3, 1.4, 1.6, -0.5), R.hole, flat(0), { edge: false });
  else p.paint(col, crude ? R.twine : M, crude ? bevel(3) : metal(mx - 1, my - 1, 3, 3.6), { edge: true });
  if (crude && !hole) p.paint(and(col, or(rect(0, Math.round(my) - 1, N, 1), rect(0, Math.round(my) + 1, N, 1))), R.twine, flat(1), { edge: false });
  if (!crude) { const [tx, ty] = at(0.88); spark(p, Math.round(tx), Math.round(ty - 1.4), M[5]); }
}

// ---------- plate armour and blades, in any metal ----------
// opts: gem (a ramp for the hilt or brow stone), glow (a ramp: seams and slits glow, for ember gear)
const GEAR = {
  sword(p, M = R.copper, T = R.gold, o = {}) {
    M = shiny(M); T = shiny(T);
    const Bx = 12.5, By = 19.5, Tx = 28.6, Ty = 3.4;
    const L = Math.hypot(Tx - Bx, Ty - By), ux = (Tx - Bx) / L, uy = (Ty - By) / L, vx = -uy, vy = ux;   // v points down-right, away from the light
    const P = (a, b) => [Bx + ux * a + vx * b, By + uy * a + vy * b];
    let bl = poly([P(0, 2.5), P(L - 4.5, 1.9), P(L, 0), P(L - 4.5, -1.9), P(0, -2.5)]);
    if (o.serrate) for (let a = 3; a < L - 5; a += 3.2) bl = minus(bl, ell(...P(a, 2.9), 1.05, 1.05));   // a jagged back edge
    // the blade: two flat bevels meeting at a ridge, the lit one bright, its edges honed
    p.paint(bl, M, (x, y, at) => {
      const s = (x + 0.5 - Bx) * vx + (y + 0.5 - By) * vy;
      const e = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
      return s < 0 ? (e ? 5 : 4) : e ? 3 : 2;
    });
    p.paint(and(bl, seg(...P(3, -0.9), ...P(9, -0.9), 0.5)), M, flat(5), { edge: false });   // a long glint
    if (o.glow) {
      const f = and(bl, seg(...P(2.5, 0.3), ...P(L - 8, 0.3), 0.5));
      p.glow(f, o.glow[3], 0.18);
      p.paint(f, o.glow, flat(3), { edge: false });
    }
    wrap(p, ...P(-1.5, 0), ...P(-6.4, 0), 1.35, R.leather, 4);                                           // grip
    // crossguard, its quillons swept toward the point
    const g0 = P(0.2, -5.2), g1 = P(0.2, 5.2);
    const gm = or(seg(...g0, ...g1, 1.45), ell(...P(1, -5.5), 1.15, 1.15), ell(...P(1, 5.5), 1.15, 1.15));
    p.paint(gm, T, (x, y, at) => bevel(2.6)(x, y, at) + (x + y < Bx + By ? 0.4 : -0.2));
    spark(p, Math.round(g0[0] + 0.5), Math.round(g0[1] - 0.5), T[5]);
    p.paint(ell(...P(-8.3, 0), 2.3, 2.3), T, metal(...P(-8.3 + 0.8, -0.8), 2.6, 2.6));                  // pommel
    const gem = o.gem || R.red;
    p.paint(ell(Bx, By, 1.5, 1.5), gem, sphere(Bx - 0.6, By - 0.6, 1.8, 1.8, 0.6));
    spark(p, Math.round(Bx - 1), Math.round(By - 1), '#ffffff');
  },
  helmet(p, M = R.copper, T = R.gold, o = {}) {
    M = shiny(M); T = shiny(T);
    const shell = or(and(ell(16, 15, 10.5, 12.2), rect(0, 0, N, 17)), poly([[5.5, 14], [26.5, 14], [26.2, 21], [23.6, 26.5], [19, 29.6], [13, 29.6], [8.4, 26.5], [5.8, 21]]));
    p.paint(shell, M, metal(12.5, 11.5, 12.5, 14.5));
    // the comb over the crown: a raised ridge, lit on its left face
    p.paint(and(shell, rect(15, 3, 1, 11)), M, (x, y) => (y < 7 ? 5 : 4), { edge: false });
    p.paint(and(shell, rect(16, 3, 1, 11)), M, flat(1), { edge: false });
    // the brow band, standing proud of the dome
    const brow = and(shell, rect(0, 13, N, 3));
    p.paint(brow, M, (x, y) => metal(12, 14, 13, 8)(x, y) + (y === 13 ? 1.2 : y === 15 ? -0.9 : 0.2));
    for (const x of [8, 12, 20, 24]) p.dot(x, 14, T[4]).dot(x + 1, 15, M[1]);
    // the eye slit (it smoulders on ember gear)
    const slit = poly([[8.2, 17], [23.8, 17], [22.8, 19], [9.2, 19]]);
    if (o.glow) { p.glow(slit, o.glow[3], 0.45); p.paint(slit, o.glow, (x) => (Math.abs(x - 16) < 4 ? 4 : 3), { edge: false }); }
    else p.paint(slit, R.hole, (x) => (x < 12 ? 1 : 0), { edge: false });
    p.paint(and(shell, rect(8, 19, 16, 1)), M, flat(4), { edge: false });                     // light catching the slit's lower lip
    // the face plate: a ridge down the middle, breaths on the cheeks
    p.paint(and(shell, rect(15, 20, 1, 9)), M, flat(4), { edge: false });
    p.paint(and(shell, rect(16, 20, 1, 9)), M, flat(1.3), { edge: false });
    for (const [x, y] of [[10, 22], [10, 24], [11, 26], [21, 22], [21, 24], [20, 26]]) p.dot(x, y, o.glow ? o.glow[2] : R.hole[1]).dot(x + 1, y, o.glow ? o.glow[1] : R.hole[2]);
    // a rolled rim along the bottom
    p.paint(and(shell, minus(rect(0, 27, N, 3), ell(16, 22, 8.2, 6.8))), M, flat(3.4), { edge: false });
    spark(p, 10, 7, M[5]); spark(p, 9, 8, M[5]);
  },
  platebody(p, M = R.copper, T = R.gold, o = {}) {
    M = shiny(M); T = shiny(T);
    // faulds: the overlapping plates hanging from the waist, drawn first so the breastplate sits on them
    const f2 = poly([[8.6, 23.6], [23.4, 23.6], [25, 29.4], [7, 29.4]]);
    const f1 = poly([[9.2, 20.4], [22.8, 20.4], [24.2, 26], [7.8, 26]]);
    for (const f of [f2, f1]) p.paint(f, M, (x, y, at) => metal(13, 22, 13, 12)(x, y) + (!at(x, y - 1) ? 1.2 : !at(x, y + 1) ? -0.8 : 0));
    // the breastplate: broad at the chest, tapering to a narrow waist
    const chest = poly([[10, 5.6], [13, 7.2], [19, 7.2], [22, 5.6], [24.6, 8.6], [24, 15.4], [22, 21.6], [16, 23.4], [10, 21.6], [8, 15.4], [7.4, 8.6]]);
    p.paint(chest, M, metal(13, 11.5, 11, 12.5));
    p.paint(and(chest, rect(15, 8, 1, 14)), M, (x, y) => (y < 13 ? 5 : 4), { edge: false });   // the keel down the middle
    p.paint(and(chest, rect(16, 8, 1, 14)), M, flat(1.2), { edge: false });
    // the ribbed line under the chest
    p.paint(and(chest, curve((t) => [9.5 + t * 13, 16.6 + Math.sin(Math.PI * t) * 1.6, 0.5])), M, flat(1), { edge: false });
    p.paint(and(chest, curve((t) => [9.5 + t * 13, 17.6 + Math.sin(Math.PI * t) * 1.6, 0.45])), M, (x) => (x < 16 ? 4 : 2.6), { edge: false });
    // the gorget round the neck
    p.paint(minus(ell(16, 6.6, 4.8, 2.4), ell(16, 6.1, 3.2, 1.3)), M, metal(14, 5.5, 5, 3, 0.5));
    p.paint(ell(16, 6.1, 3.2, 1.3), R.hole, flat(1), { edge: false });
    // pauldrons: a dome and a lame below it on each shoulder
    for (const [s, cx] of [[1, 7.4], [-1, 24.6]]) {
      const a = -0.35 * s;
      const ox = cx - 0.8 * s;
      p.paint(ell(ox, 12.6, 4.2, 2.4, a), M, metal(ox - 1.6, 11.6, 5, 4, s < 0 ? -0.5 : 0.1));
      const dome = ell(cx, 9.4, 4.9, 3.4, a);
      p.paint(dome, M, metal(cx - 1.8, 7.8, 6, 5.4, s < 0 ? -0.4 : 0.2));
      p.dot(Math.round(cx - 0.5 + s), 10, T[4]).dot(Math.round(cx + 0.5 + s), 11, M[1]);   // a rivet
    }
    spark(p, 5, 8, M[5]); spark(p, 11, 10, M[5]); spark(p, 11, 11, M[5]);
    if (o.glow) {
      const seam = and(or(f1, f2), or(rect(0, 23, N, 1), rect(0, 26, N, 1)));
      p.glow(seam, o.glow[3], 0.3);
      p.paint(seam, o.glow, flat(3), { edge: false });
      p.paint(ell(16, 19, 1.4, 1.4), o.glow, flat(4), { edge: false });
    } else {
      p.paint(ell(16, 19.4, 1.3, 1.3), T, sphere(15.5, 19, 1.6, 1.6, 0.6), { edge: false });   // a boss at the waist
    }
  },
  platelegs(p, M = R.copper, T = R.gold, o = {}) {
    M = shiny(M); T = shiny(T);
    const legL = poly([[7.4, 8], [15.3, 8], [14.9, 13], [14.4, 17.6], [14.5, 21], [14.1, 25], [13.8, 27.4], [13.8, 29.6], [5.2, 29.6], [5.8, 28.2], [9.4, 27], [9.1, 25], [8.7, 21], [8.8, 17.6], [8, 13]]);
    for (const [leg, cx] of [[legL, 11.4], [poly(mirror([[7.4, 8], [15.3, 8], [14.9, 13], [14.4, 17.6], [14.5, 21], [14.1, 25], [13.8, 27.4], [13.8, 29.6], [5.2, 29.6], [5.8, 28.2], [9.4, 27], [9.1, 25], [8.7, 21], [8.8, 17.6], [8, 13]])), 20.6]]) {
      const right = cx > 16;
      p.paint(leg, M, (x, y) => metalCol(cx - 0.4, 3.6, right ? -0.4 : 0)(x) + (y > 26.5 ? -0.3 : 0));
      // thigh lames, and a sabaton over the foot
      p.paint(and(leg, rect(0, 13, N, 1)), M, flat(1), { edge: false });
      p.paint(and(leg, rect(0, 14, N, 1)), M, (x) => (x + 0.5 < cx ? 4 : 2), { edge: false });
      p.paint(and(leg, rect(0, 27, N, 1)), M, flat(1), { edge: false });
      p.paint(and(leg, rect(0, 28, N, 1)), M, flat(3.6), { edge: false });
      // a knee cop with a fan on its outer side
      const kx = cx + (right ? 0.2 : -0.2);
      p.paint(poly(right ? [[kx + 1, 18], [kx + 5, 17.4], [kx + 4.2, 21.6], [kx + 1, 21]] : [[kx - 1, 18], [kx - 5, 17.4], [kx - 4.2, 21.6], [kx - 1, 21]]), M, metal(kx - 2, 18, 4, 4, right ? -0.6 : 0.2));
      p.paint(ell(kx, 19.6, 3.3, 2.5), M, metal(kx - 1.2, 18.6, 3.4, 2.8, right ? -0.2 : 0.2));
      p.dot(Math.round(kx), 20, T[4]);
      spark(p, Math.round(cx - 2), 10, M[5]); spark(p, Math.round(cx - 2), 23, M[5]);
    }
    // the waist: a belt of plate with tassets hanging over each hip
    const waist = poly([[7, 4.2], [25, 4.2], [25.2, 8.6], [16, 9.6], [6.8, 8.6]]);
    p.paint(waist, M, (x, y, at) => metal(13, 6, 13, 6)(x, y) + (!at(x, y - 1) ? 1 : 0));
    p.paint(and(waist, rect(0, 5, N, 2)), R.leather, add(bevel(2), (x) => (x < 12 ? 0.6 : 0)), { edge: false });
    p.paint(rect(14.5, 4.6, 3, 3), T, bevel(3));
    if (o.glow) {
      const s = or(and(legL, rect(0, 13, N, 1)), and(poly(mirror([[7.4, 8], [15.3, 8], [14.9, 13], [14.4, 17.6], [14.5, 21], [14.1, 25], [13.8, 27.4], [13.8, 29.6], [5.2, 29.6], [5.8, 28.2], [9.4, 27], [9.1, 25], [8.7, 21], [8.8, 17.6], [8, 13]])), rect(0, 13, N, 1)));
      p.glow(s, o.glow[3], 0.3); p.paint(s, o.glow, flat(3), { edge: false });
    }
  },
};

// ---------- archery and leathers ----------
function bow(p, W, grip = R.leather, o = {}) {
  const A = (t) => Math.sin(Math.PI * t);
  const f = (t, k = 0) => [7 + 18 * t - 6.3 * A(t) + k, 26 - 22 * t - 5.2 * A(t) + k];
  // the string, straight from nock to nock
  p.paint(seg(25, 4, 7, 26, 0.5), R.twine, flat(4), { edge: false, ol: '#6a5a3a' });
  // the limbs, thick at the grip and thin at the tips; recurves flick their tips forward
  const limb = curve((t) => [...f(t), 0.55 + 1.25 * A(t) ** 0.8]);
  const tips = o.recurve ? or(curve((t) => [7 - t * 2.2, 26 - t * 0.6 + t * t * 2, 0.8 - t * 0.2], 12), curve((t) => [25 + t * 0.6 - t * t * 2, 4 - t * 2.2, 0.8 - t * 0.2], 12)) : blank();
  const m = or(limb, tips);
  p.paint(m, W, bevel(2));
  p.paint(and(m, curve((t) => [...f(t, -0.7), 0.45])), W, flat(4), { edge: false });       // the lit back of the limb
  p.paint(and(m, curve((t) => [...f(t, 0.8), 0.45])), W, flat(1), { edge: false });
  if (o.tipRamp) p.paint(or(ell(25.3, 3.7, 1.5, 1.5), ell(6.7, 26.3, 1.5, 1.5)), o.tipRamp, bevel(3));
  // the grip, bound in leather
  const [gx, gy] = f(0.5);
  wrap(p, gx - 1.6, gy + 2, gx + 1.6, gy - 2, 1.8, grip, 3);
}
function arrowBundle(p, tip) {
  tip = shiny(tip);
  for (let k = 0; k < 3; k++) {
    const x0 = 5 + k * 3, y0 = 28 - k * 1, x1 = 24 + k * 3, y1 = 7 - k * 1;
    p.paint(seg(x0, y0, x1, y1, 0.9), R.pale, cyl(x0, y0, x1, y1, 0.9));
    p.paint(poly([[x1 - 2, y1 + 3], [x1 + 3, y1 - 3], [x1 + 2, y1 + 2]]), tip, (x, y, at) => bevel(3)(x, y, at) + (!at(x - 1, y) || !at(x, y - 1) ? 1 : 0));
    p.paint(poly([[x0 - 1, y0 + 2], [x0 + 1, y0 - 3], [x0 + 3, y0 - 2], [x0 + 1, y0 + 3]]), R.white, bevel(3));
    p.paint(seg(x0 - 0.2, y0 + 1.6, x0 + 1.6, y0 - 1.6, 0.4), R.red, flat(3), { edge: false });   // a dyed vane
  }
  p.paint(seg(12, 21, 17, 16, 1.5), R.twine, cyl(12, 21, 17, 16, 1.5));
}
// A deep cowl that drapes onto a short mantle; opts.peak: a tall point; opts.trim: a ramp for a glowing edge
function hood(p, M, o = {}) {
  const th = mix(M[2], M[4], 0.65);
  const peak = o.peak ? poly([[17.5, 0.5], [22.5, 8], [10, 8]]) : poly([[16.5, 1.6], [21.8, 8], [10.4, 8]]);
  const cowl = or(ell(16, 13.6, 9.6, 10.2), peak);
  const mantle = poly([[7, 18.6], [25, 18.6], [28.6, 24.5], [28.2, 28.4], [24, 27.4], [20, 29.4], [16, 28.4], [12, 29.4], [8, 27.4], [3.8, 28.4], [3.4, 24.5]]);
  p.paint(mantle, M, add(soft(13, 20, 17, 10), fold(1.05, 0.7, 0.6)));
  p.paint(cowl, M, add(soft(12.5, 9.5, 12, 13, 0.2), fold(0.9, 0.35, 1.6)));
  // the soft roll of cloth round the face, then the shadow inside
  p.paint(minus(ell(16, 15.4, 6.4, 7.4), ell(16, 16.2, 5, 6.2)), M, (x, y) => (x < 15 && y < 17 ? 3.6 : x > 18 ? 1.6 : 2.6), { edge: false });
  p.paint(ell(16, 16.2, 5, 6.2), R.hole, vgrad(10, 22, 2, 0), { edge: false });
  p.dot(14, 17, '#ffd84a').dot(18, 17, '#ffd84a');                         // eyes glinting in the dark
  // seams: down the crown of the hood and round the mantle's edge
  stitch(p, [[16.2, 3.5], [16.2, 8.6]], th);
  stitch(p, [[5, 26.4], [8, 25.6], [12, 27.3], [16, 26.4], [20, 27.3], [24, 25.6], [27, 26.4]], th);
  if (o.trim) {
    const t = and(or(mantle, cowl), or(edgeOf(ell(16, 15.4, 6.4, 7.4)), minus(mantle, poly([[0, 0], [32, 0], [32, 27], [24, 25.6], [20, 27.6], [16, 26.6], [12, 27.6], [8, 25.6], [0, 27]]))));
    p.glow(t, o.trim[3], 0.3);
    p.paint(t, o.trim, (x, y) => (y < 20 ? 4 : 3), { edge: false });
  }
}
function jerkin(p, M, o = {}) {
  const th = mix(M[2], M[4], 0.65);
  const body = poly([[10, 5], [13, 6.6], [19, 6.6], [22, 5], [25.6, 7.2], [27.6, 13.4], [24.6, 15], [23.6, 13.6], [23.8, 26.4], [22.4, 28.6], [16, 29.2], [9.6, 28.6], [8.2, 26.4], [8.4, 13.6], [7.4, 15], [4.4, 13.4], [6.4, 7.2]]);
  p.paint(body, M, add(soft(12.5, 12, 15, 17), fold(0.75, 0.35, 0.4)));
  // shoulder pads, stitched round
  for (const [cx, a] of [[7.6, 0.5], [24.4, -0.5]]) {
    const pad = ell(cx, 9.4, 4.2, 3.4, a);
    p.paint(pad, M, soft(cx - 1.6, 8, 4.6, 4, cx > 16 ? -0.2 : 0.3));
    stitch(p, [[cx - 3, 11.4], [cx, 12.3], [cx + 3, 11.4]].map(([x, y]) => [x, y - (cx > 16 ? 0 : 0)]), th);
  }
  // the laced opening at the throat
  p.paint(poly([[13, 6.6], [16, 13.6], [19, 6.6]]), R.hole, vgrad(7, 13, 2, 0));
  for (const [x, y, i] of [[14, 8, 3], [17, 8, 2], [15, 9, 4], [16, 9, 3], [15, 11, 3], [16, 11, 2], [15, 12, 2]]) p.dot(x, y, R.twine[i]);
  // a seam down the front, and side seams
  p.paint(and(body, rect(15, 14, 1, 7)), M, flat(1), { edge: false });
  stitch(p, [[14.4, 14], [14.4, 20.6]], th);
  stitch(p, [[17.6, 14], [17.6, 20.6]], th);
  stitch(p, [[9.6, 15], [9.6, 26.6], [12, 27.6], [16, 28], [20, 27.6], [22.4, 26.6], [22.4, 15]], th);
  // the belt
  p.paint(and(body, rect(0, 21, N, 3)), R.leather, add(bevel(2), (x) => (x < 13 ? 0.5 : x > 20 ? -0.5 : 0)), { edge: false });
  p.paint(rect(15, 20.6, 3, 3.6), shiny(R.silver), (x, y, at) => (at(x, y) && (!at(x - 1, y) || !at(x, y - 1)) ? 5 : 2));
  p.dot(16, 22, R.leather[1]);
  if (o.studs) for (const [x, y] of [[11, 10], [20, 10], [11, 16], [20, 16], [11, 19], [20, 19]]) p.dot(x, y, o.studs[4]).dot(x + 1, y + 1, o.studs[1]);
  if (o.scales) for (let y = 15; y < 21; y += 2) for (let x = (y % 4 ? 10 : 11); x < 22; x += 2) if (x < 14 || x > 18) p.dot(x, y, M[3]).dot(x, y + 1, M[1]);
}
function chaps(p, M, o = {}) {
  const th = mix(M[2], M[4], 0.65);
  const L = [[7.6, 7], [15.4, 7], [15, 15], [14.6, 23], [14.6, 29.4], [8, 29.4], [8.2, 23], [7.6, 15]];
  for (const [leg, cx] of [[poly(L), 11.3], [poly(mirror(L)), 20.7]]) {
    p.paint(leg, M, (x, y) => soft(cx - 1.4, 16, 4.6, 40, cx > 16 ? -0.3 : 0.1)(x, y) + fold(1.4, 0.3, cx)(x, y));
    // a knee patch, stitched on
    const patch = ell(cx, 18.8, 2.6, 2.4);
    p.paint(patch, M, (x, y, at) => soft(cx - 1, 18, 3, 3, -0.4)(x, y) + (!at(x, y - 1) ? 0.9 : 0));
    // creases behind the knee and above the cuff
    for (const [y, w] of [[15.4, 1.6], [24.6, 1.4]]) p.paint(and(leg, seg(cx - w, y, cx + w, y + 0.6, 0.45)), M, flat(0.8), { edge: false });
    // the rolled cuff
    p.paint(and(leg, rect(0, 27, N, 3)), M, (x, y) => (y === 27 ? 3.6 : 2.2) + (x + 0.5 < cx ? 0.3 : -0.4), { edge: false });
    // the outer seam, stitched down the leg
    const sx = cx > 16 ? 22.6 : 9.4;
    stitch(p, [[sx, 9], [sx + (cx > 16 ? 0.4 : -0.4), 26.6]], th);
  }
  // the hips and belt
  p.paint(poly([[7.4, 5], [24.6, 5], [24.6, 11], [16, 12.2], [7.4, 11]]), M, soft(13, 7, 14, 8));
  p.paint(rect(7.4, 5, 17.2, 2.6), R.leather, add(bevel(2), (x) => (x < 12 ? 0.5 : x > 20 ? -0.5 : 0)));
  p.paint(rect(14.6, 4.6, 3, 3.4), shiny(R.silver), (x, y, at) => (!at(x - 1, y) || !at(x, y - 1) ? 5 : 2));
  p.paint(and(poly([[7.4, 5], [24.6, 5], [24.6, 11], [16, 12.2], [7.4, 11]]), rect(15, 8, 2, 4)), M, (x) => (x === 15 ? 1 : 3), { edge: false });   // the fly seam
  if (o.studs) for (const [x, y] of [[9, 13], [9, 17], [9, 21], [22, 13], [22, 17], [22, 21]]) p.dot(x, y, o.studs[4]);
}
// Long cloth: the embercloth robe and skirt glow red with ember trim
const CLOTH_GLOW = '#ff8a2a';
function robe(p, M, G) {
  const body = poly([[12, 4], [20, 4], [23.2, 6], [22.4, 12], [25, 29.6], [7, 29.6], [9.6, 12], [8.8, 6]]);
  p.paint(body, M, add(soft(13, 12, 15, 22, 0.1), fold(1.25, 0.55, 0.5, -0.05)));
  // bell sleeves, falling wide at the cuff
  const sl = [[9.4, 5.6], [5.8, 8.2], [4, 14], [2.4, 20.6], [5.4, 21.8], [9.8, 20.6], [10.4, 12]];
  p.paint(poly(sl), M, add(soft(6, 11, 7, 12, 0.3), fold(1.3, 0.4)));
  p.paint(poly(mirror(sl)), M, add(soft(25, 11, 7, 12, -0.5), fold(1.3, 0.4)));
  // the open collar, the trim down the front, the cuffs and hem: all embroidered in ember thread
  p.paint(poly([[13, 4.4], [16, 10], [19, 4.4]]), R.hole, vgrad(4, 10, 2, 0));
  const trim = and(or(body, poly(sl), poly(mirror(sl))), or(
    edgeOf(poly([[12.6, 3.6], [16, 10.6], [19.4, 3.6]])), rect(15, 10, 2, 20),
    and(poly(sl), seg(2.4, 20.4, 9.8, 19.2, 0.9)), and(poly(mirror(sl)), seg(29.6, 20.4, 22.2, 19.2, 0.9)),
    and(body, rect(0, 28, N, 2))));
  p.glow(trim, CLOTH_GLOW, 0.32);
  p.paint(trim, G, (x, y) => (x === 15 || y === 28 ? 4 : 3), { edge: false });
  // a dark sash with an ember clasp
  p.paint(and(body, poly([[9, 13.6], [23, 13.6], [23, 15.8], [9, 15.8]])), R.char, add(bevel(2), (x) => (x < 13 ? 0.6 : 0)), { edge: false });
  p.paint(ell(16, 14.6, 1.6, 1.4), G, sphere(15.4, 14, 2, 2, 0.6), { edge: false });
  for (const [x, y] of [[11, 22], [20, 19], [12, 17], [21, 25], [10, 26]]) p.dot(x, y, G[2]);   // stray embers in the weave
}
function skirt(p, M, G) {
  const m = poly([[9.4, 5], [22.6, 5], [24.6, 15], [27.2, 28.6], [21, 29.6], [16, 28.8], [11, 29.6], [4.8, 28.6], [7.4, 15]]);
  p.paint(m, M, add(soft(13, 12, 15, 22), fold(1.15, 0.7, 0.2, 0.28 * 0)));
  for (const x of [11.6, 16, 20.4]) p.paint(and(m, seg(x, 9, x + (x - 16) * 0.42, 27.4, 0.45)), M, flat(0.8), { edge: false });   // deep folds
  for (const x of [12.6, 17, 21.4]) p.paint(and(m, seg(x, 10, x + (x - 16) * 0.42, 27.4, 0.4)), M, flat(3.6), { edge: false });
  p.paint(rect(9.4, 5, 13.2, 3.4), R.char, add(bevel(2), (x) => (x < 13 ? 0.6 : 0)));
  p.paint(ell(16, 6.7, 1.5, 1.3), G, sphere(15.4, 6.1, 2, 2, 0.6), { edge: false });
  const hem = and(m, minus(rect(0, 25.6, N, 6), poly([[0, 31], [32, 31], [32, 27.8], [27, 26.8], [21, 27.8], [16, 27], [11, 27.8], [5, 26.8], [0, 27.8]])));
  p.glow(hem, CLOTH_GLOW, 0.32);
  p.paint(hem, G, (x, y) => (y > 27 ? 3 : 4), { edge: false });
  for (const [x, y] of [[12, 18], [19, 14], [21, 22], [10, 23]]) p.dot(x, y, G[2]);
}

// ---------- the icons ----------
const ICONS = {
  coins(p) {
    const coin = (x, y, ramp = R.gold) => {
      p.paint(ell(x, y + 1.3, 5.2, 2.8), ramp, flat(1));
      p.paint(ell(x, y, 5.2, 2.8), ramp, sphere(x - 1, y - 1, 6, 3.5), { edge: false });
      p.paint(ell(x, y, 2.6, 1.2), ramp, flat(2), { edge: false });
      p.dot(Math.round(x - 3), Math.round(y - 1), ramp[4]);
    };
    for (let k = 0; k < 4; k++) coin(10, 24 - k * 2.4);
    for (let k = 0; k < 3; k++) coin(21, 26 - k * 2.4);
    coin(21.5, 13);
    coin(14, 28);
  },
  crude_axe(p) { handle(p, 6, 29, 20, 7, 1.7); axeHead(p, R.stone, 0, 0, true); },
  copper_axe(p) { handle(p, 6, 29, 20, 7, 1.7, R.dwood); wrap(p, 6, 29, 9.5, 23.5, 2, R.leather); axeHead(p, R.copper); },
  crude_pickaxe(p) { handle(p, 8, 29, 19, 8, 1.7); pickHead(p, R.stone); p.paint(and(seg(19, 4, 19, 10, 0.8), pickMask()), R.twine, flat(3), { edge: false }); },
  copper_pickaxe(p) { handle(p, 8, 29, 19, 8, 1.7, R.dwood); wrap(p, 8, 29, 10.5, 24, 2, R.leather); pickHead(p, R.copper); },
  crude_rod(p) { rod(p, R.wood, false); },
  copper_rod(p) { rod(p, R.dwood, true); },
  copper_axe_head(p) { axeHead(p, R.copper, -6, 7, false, true); },
  copper_pick_head(p) { pickHead(p, R.copper, -1, 7, true); },
  copper_hook(p) {
    const m = or(seg(19, 7, 19, 20, 1.5), curve((t) => [15 + 4 * Math.cos(Math.PI * t), 20 + 4 * Math.sin(Math.PI * t), 1.5]),
      seg(11, 20, 11, 15, 1.5), poly([[9, 16], [11, 11], [14, 17]]));
    p.paint(m, R.copper, add(bevel(2), (x) => (x < 16 ? 0.3 : -0.3)));
    p.paint(minus(ell(19, 5, 3.2, 3.2), ell(19, 5, 1.4, 1.4)), R.copper, sphere(18, 4, 3.5, 3.5));
    p.dot(18, 9, R.copper[4]).dot(18, 10, R.copper[4]).dot(18, 11, R.copper[4]);
  },
  copper_arrowtips(p) {
    for (const [cx, cy] of [[9, 13], [22, 10], [16, 24]]) {
      p.paint(seg(cx, cy + 1, cx, cy + 5, 0.8), R.dwood, flat(2));
      p.paint(poly([[cx, cy - 8], [cx + 4, cy], [cx + 1.5, cy + 2], [cx - 1.5, cy + 2], [cx - 4, cy]]), R.copper, add(bevel(2), (x) => (x < cx ? 1 : -0.5)));
      p.dot(cx - 1, cy - 4, R.copper[4]).dot(cx - 1, cy - 3, R.copper[4]);
    }
  },
  oak_handle(p) {
    handle(p, 6, 27, 26, 6, 2.2, R.wood);
    p.paint(ell(26, 6, 1.6, 2.2, Math.PI / 4 + 0.1), R.pale, flat(3), { edge: true });
  },
  oak_rod(p) {
    p.paint(seg(4, 29, 28, 3, 1.9, 0.9), R.wood, cyl(4, 29, 28, 3, 1.6));
    for (const t of [0.3, 0.55, 0.78]) p.paint(seg(4 + 24 * t - 0.8, 29 - 26 * t - 0.8, 4 + 24 * t + 0.8, 29 - 26 * t + 0.8, 0.7), R.dwood, flat(2), { edge: false });
  },
  oak_shafts(p) {
    for (let k = 3; k >= 0; k--) {
      const x0 = 4 + k * 2.2, y0 = 26 + k * 0.6, x1 = 24 + k * 2.2, y1 = 4 + k * 0.6;
      p.paint(seg(x0, y0, x1, y1, 1), R.pale, cyl(x0, y0, x1, y1, 1));
      p.paint(poly([[x0 - 1, y0 + 2], [x0 + 1, y0 - 2], [x0 + 3, y0 - 1], [x0 + 1, y0 + 3]]), R.white, bevel(3));   // fletching
    }
    p.paint(seg(13, 20, 18, 14, 1.4), R.twine, cyl(13, 20, 18, 14, 1.4));
  },
  copper_sword(p) { GEAR.sword(p, R.copper, R.gold, { gem: R.red }); },
  copper_helmet(p) { GEAR.helmet(p); },
  copper_platebody(p) { GEAR.platebody(p); },
  copper_platelegs(p) { GEAR.platelegs(p); },
  frost_sword(p) { GEAR.sword(p, R.frost, R.silver, { gem: R.ice }); },
  frost_helmet(p) { GEAR.helmet(p, R.frost, R.silver); },
  frost_platebody(p) { GEAR.platebody(p, R.frost, R.silver); },
  frost_platelegs(p) { GEAR.platelegs(p, R.frost, R.silver); },
  rimecrest_helm(p) {
    GEAR.helmet(p, R.ice, R.gold);
    const I = shiny(R.ice), G = shiny(R.gold);
    // a crown of ice, each spike cut into a lit face and a shaded one
    for (const [x, b, h] of [[8.4, 10.5, 5], [12, 8.6, 7], [16, 8, 8], [20, 8.6, 7], [23.6, 10.5, 5]]) {
      p.paint(poly([[x - 1.9, b], [x, b - h], [x + 1.9, b]]), I, (xx, y, at) => (xx + 0.5 < x ? 4 : 2) + (xx + 0.5 < x && (!at(xx - 1, y) || !at(xx, y - 1)) ? 1 : 0));
    }
    const band = and(ell(16, 15, 10.6, 12.3), curve((t) => [5.8 + 20.4 * t, 11 - Math.sin(Math.PI * t) * 2.6, 0.95]));
    p.paint(band, G, (x, y, at) => metal(12, 8, 12, 6)(x, y) + (!at(x, y - 1) ? 0.8 : 0));
    p.paint(ell(16, 8.6, 1.5, 1.5), I, sphere(15.4, 8, 1.8, 1.8, 0.8), { edge: true });
    spark(p, 15, 8);
  },
  frost_axe(p) { handle(p, 6, 29, 20, 7, 1.7, R.dwood); wrap(p, 6, 29, 9.5, 23.5, 2, R.leather); axeHead(p, R.frost); },
  frost_pickaxe(p) { handle(p, 8, 29, 19, 8, 1.7, R.dwood); wrap(p, 8, 29, 10.5, 24, 2, R.leather); pickHead(p, R.frost); },
  frost_axe_head(p) { axeHead(p, R.frost, -6, 7, false, true); },
  frost_pick_head(p) { pickHead(p, R.frost, -1, 7, true); },
  frost_shard(p) {
    p.paint(poly([[16, 2], [21, 10], [19, 28], [13, 28], [11, 10]]), R.ice, add(bevel(2), (x) => (x < 16 ? 1 : -0.5)));
    p.paint(poly([[8, 14], [11, 18], [10, 27], [6, 27], [5, 18]]), R.ice, add(bevel(2), (x) => (x < 8 ? 1 : -0.5)));
    p.paint(poly([[24, 16], [27, 20], [26, 28], [22, 28], [21, 20]]), R.ice, add(bevel(2), (x) => (x < 24 ? 1 : -0.5)));
    p.paint(seg(15, 6, 14, 24, 0.5), R.ice, flat(4), { edge: false });
    for (const [x, y] of [[15, 4], [14, 5], [16, 5], [15, 6]]) p.dot(x, y, '#ffffff');
  },
  boar_hide(p) {
    const m = poly([[5, 9], [10, 5], [16, 7], [22, 4], [27, 9], [26, 17], [28, 24], [21, 27], [15, 25], [9, 28], [4, 23], [6, 16]]);
    p.paint(m, R.hide, add(sphere(14, 13, 16, 14), (x, y) => ((x * 7 + y * 3) % 11 === 0 ? -1 : 0)));
    for (const [x, y] of [[10, 12], [14, 11], [18, 13], [12, 18], [20, 19], [16, 21]]) p.dot(x, y, R.hide[1]).dot(x + 1, y - 1, R.hide[1]);
    p.paint(seg(9, 9, 22, 8, 0.6), R.hide, flat(0), { edge: false });   // bristle ridge
  },
  wolf_pelt(p) {
    const m = poly([[4, 12], [8, 6], [14, 8], [20, 5], [27, 8], [28, 16], [25, 24], [18, 27], [11, 25], [5, 22]]);
    p.paint(m, R.pelt, sphere(14, 13, 16, 14));
    p.paint(and(m, ell(16, 18, 7, 5)), R.pelt, flat(4), { edge: false });   // pale belly fur
    for (const [x, y] of [[8, 10], [12, 9], [21, 8], [24, 12], [9, 16]]) p.dot(x, y, R.pelt[1]);
    p.paint(curve((t) => [25 + t * 4, 22 + t * 6 - Math.sin(t * 3) * 2, 1.3 - t * 0.6]), R.pelt, bevel(2));   // tail
  },
  bowstring(p) {
    p.paint(curve((t) => [16 + 9 * Math.cos(t * Math.PI * 4), 16 + 9 * Math.sin(t * Math.PI * 4) * (1 - t * 0.3), 0.8]), R.twine, flat(3));
    p.paint(curve((t) => [16 + 6 * Math.cos(t * Math.PI * 4 + 1), 16 + 6 * Math.sin(t * Math.PI * 4 + 1), 0.7]), R.twine, flat(4), { edge: false });
  },
  oak_shortbow(p) { bow(p, R.wood); },
  willow_recurve(p) { bow(p, R.willow, R.leather, { recurve: true }); },
  pine_longbow(p) { bow(p, R.pine, R.night, { tipRamp: shiny(R.gold) }); },
  copper_arrows(p) { arrowBundle(p, R.copper); },
  frost_arrows(p) { arrowBundle(p, R.frost); },
  frost_arrowtips(p) {
    for (const [cx, cy] of [[9, 13], [22, 10], [16, 24]]) {
      p.paint(seg(cx, cy + 1, cx, cy + 5, 0.8), R.dwood, flat(2));
      p.paint(poly([[cx, cy - 8], [cx + 4, cy], [cx + 1.5, cy + 2], [cx - 1.5, cy + 2], [cx - 4, cy]]), R.frost, add(bevel(2), (x) => (x < cx ? 1 : -0.5)));
    }
  },
  serpent_scale(p) {
    p.paint(poly([[16, 3], [27, 12], [24, 25], [16, 29], [8, 25], [5, 12]]), R.scale, sphere(13, 11, 14, 14));
    for (const y of [12, 18, 24]) p.paint(curve((t) => [9 + t * 14, y - Math.sin(t * Math.PI) * 3, 0.5]), R.scale, flat(4), { edge: false });
  },
  harpy_feather(p) {
    p.paint(seg(7, 28, 25, 4, 0.6), R.white, flat(3));
    p.paint(curve((t) => [9 + t * 15 - Math.sin(t * Math.PI) * 4, 25 - t * 21 - Math.sin(t * Math.PI) * 3, 3.6 * Math.sin(t * Math.PI) + 0.3]), R.frost, add(bevel(2), (x, y) => ((x + y) % 4 === 0 ? -1 : 0)));
  },
  hunter_hood(p) { hood(p, R.hide); },
  hunter_jerkin(p) { jerkin(p, R.hide); },
  hunter_chaps(p) { chaps(p, R.hide); },
  nightstalker_hood(p) { hood(p, R.night); },
  nightstalker_jerkin(p) { jerkin(p, R.night, { studs: R.silver }); },
  nightstalker_chaps(p) { chaps(p, R.night, { studs: R.silver }); },
  shadowscale_hood(p) { hood(p, R.scale); },
  shadowscale_jerkin(p) { jerkin(p, R.scale, { scales: true }); },
  shadowscale_chaps(p) { chaps(p, R.scale); },
  duskfeather_cloak(p) {
    const D = R.dusk, FE = ['#1e1428', '#34264a', '#4c4070', '#6c70a2', '#aabce0'];
    const cape = poly([[11, 4.5], [21, 4.5], [24.6, 8.6], [26.8, 16], [27.8, 22], [4.2, 22], [5.2, 16], [7.4, 8.6]]);
    p.paint(cape, D, add(soft(12, 11, 16, 20, 0.4), fold(1.0, 0.85, 0.9)));
    // feathers along the hem in two overlapping rows, dusk at the root and frost at the tip
    const feather = (x, y, len) => poly([[x - 1.6, y], [x + 1.6, y], [x + 2.3, y + len * 0.55], [x + 0.8, y + len - 1], [x - 0.6, y + len], [x - 2.2, y + len * 0.5]]);
    for (const [row, y0, len] of [[0, 15.5, 9], [1, 19.5, 10]]) for (let x = row ? 5.8 : 7.8; x <= (row ? 26.6 : 24.6); x += 3.6) {
      const fm = feather(x, y0, len + ((Math.round(x) * 5) % 3) * 0.6 - (row ? 0.6 : 0));
      p.paint(fm, FE, (xx, yy) => (xx + 0.5 < x ? 2 : 1.1) + Math.max(0, (yy - y0) / len - 0.55) * 4 - (row ? 0 : 0.4));
      p.paint(and(fm, seg(x - 0.5, y0 + 1, x - 0.2, y0 + len - 2, 0.45)), FE, (xx, yy) => (yy > y0 + len * 0.5 ? 3 : 2.4), { edge: false });   // the quill
    }
    // a high collar and a silver clasp
    const collar = poly([[9.2, 2.6], [22.8, 2.6], [24.2, 7.6], [16, 9.6], [7.8, 7.6]]);
    p.paint(collar, D, (x, y, at) => soft(12, 4, 12, 7, 0.6)(x, y) + (!at(x, y - 1) ? 1 : 0));
    p.paint(and(collar, seg(8.4, 7.4, 16, 9.2, 0.5)), FE, flat(3), { edge: false });
    p.paint(and(collar, seg(16, 9.2, 23.6, 7.4, 0.5)), FE, flat(2), { edge: false });
    p.paint(ell(16, 7.6, 2.1, 2.1), shiny(R.silver), metal(15, 6.6, 2.5, 2.5));
    p.paint(ell(16, 7.6, 0.9, 0.9), R.ice, flat(3), { edge: false });
    spark(p, 15, 7);
  },
  // ---------- stage 7: the ember tier ----------
  ember_axe(p) { handle(p, 6, 29, 20, 7, 1.7, R.dwood); wrap(p, 6, 29, 9.5, 23.5, 2, R.leather); axeHead(p, EMBER_STEEL, 0, 0, false, false, R.embglow); },
  ember_pickaxe(p) { handle(p, 8, 29, 19, 8, 1.7, R.dwood); wrap(p, 8, 29, 10.5, 24, 2, R.leather); pickHead(p, EMBER_STEEL, 0, 0, false, R.embglow); },
  ember_axe_head(p) { axeHead(p, EMBER_STEEL, -6, 7, false, true, R.embglow); },
  ember_pick_head(p) { pickHead(p, EMBER_STEEL, -1, 7, true, R.embglow); },
  ember_sword(p) { GEAR.sword(p, EMBER_STEEL, R.embglow, { glow: R.embglow, gem: R.embglow }); },
  ember_helmet(p) { GEAR.helmet(p, EMBER_STEEL, R.embglow, { glow: R.embglow }); },
  ember_platebody(p) { GEAR.platebody(p, EMBER_STEEL, R.embglow, { glow: R.embglow }); },
  ember_platelegs(p) { GEAR.platelegs(p, EMBER_STEEL, R.embglow, { glow: R.embglow }); },
  ember_arrowtips(p) {
    for (const [cx, cy] of [[9, 13], [22, 10], [16, 24]]) {
      p.paint(seg(cx, cy + 1, cx, cy + 5, 0.8), R.dwood, flat(2));
      p.paint(poly([[cx, cy - 8], [cx + 4, cy], [cx + 1.5, cy + 2], [cx - 1.5, cy + 2], [cx - 4, cy]]), R.embglow, add(bevel(2), (x) => (x < cx ? 1 : -0.5)));
    }
  },
  ember_arrows(p) { arrowBundle(p, R.embglow); },
  ashwood_bow(p) { bow(p, R.char, R.drake, { recurve: true, tipRamp: R.embglow }); },
  drake_hide(p) {
    const m = poly([[5, 10], [11, 5], [16, 8], [23, 4], [28, 10], [26, 18], [28, 25], [20, 27], [15, 24], [8, 28], [4, 22], [7, 16]]);
    p.paint(m, R.drake, add(sphere(14, 13, 16, 14), (x, y) => ((x + y * 2) % 5 === 0 ? -1 : 0)));   // scaly
    for (const [x, y] of [[12, 10], [17, 12], [21, 9], [11, 18], [19, 19]]) p.dot(x, y, R.drake[4]);
  },
  drake_hood(p) { hood(p, R.drake); },
  drake_jerkin(p) { jerkin(p, R.drake, { scales: true, studs: R.horn }); },
  drake_chaps(p) { chaps(p, R.drake, { studs: R.horn }); },
  demon_cloth(p) {
    const m = poly([[5, 7], [26, 5], [27, 24], [20, 22], [14, 27], [6, 24]]);
    p.paint(m, R.demon, add(bevel(2), (x, y) => (Math.sin(x * 0.7 + y * 0.3) > 0.6 ? -1 : 0)));
    p.paint(and(m, or(seg(7, 22, 25, 8, 0.5), seg(8, 12, 22, 21, 0.5))), R.embglow, flat(4), { edge: false });   // smouldering threads
  },
  demon_horn(p) {
    p.paint(curve((t) => [7 + t * 18 + Math.sin(t * Math.PI) * 3, 27 - t * 22 + Math.sin(t * Math.PI) * 2, 3.6 * (1 - t) + 0.5]), R.horn, bevel(2));
    for (const t of [0.2, 0.38, 0.56]) p.paint(seg(4 + t * 18, 26 - t * 22, 10 + t * 18, 30 - t * 22, 0.4), R.horn, flat(1), { edge: false });   // ridges
    p.dot(25, 5, '#ff8a2a');
  },
  embercloth_hood(p) { hood(p, R.demon, { peak: true, trim: R.embglow }); },
  embercloth_robe(p) { robe(p, R.demon, R.embglow); },
  embercloth_skirt(p) { skirt(p, R.demon, R.embglow); },
    imp_pouch(p) { pouch(p, R.embglow, 'horn'); },
  raw_meat(p) { meat(p, false); },
  cooked_meat(p) { meat(p, true); },
  bread(p) {
    p.paint(ell(16, 18, 12, 7), R.bread, sphere(14, 15, 12.5, 8));
    for (const k of [-5, 0, 5]) p.paint(and(seg(16 + k - 2, 13, 16 + k + 2, 18, 0.6), ell(16, 18, 11, 6)), R.bread, flat(4), { edge: false });
    p.paint(and(ell(16, 23.5, 11, 2), ell(16, 18, 12, 7)), R.bread, flat(1), { edge: false });
  },
  sprite_pouch(p) { pouch(p, R.slime, 'leaf'); },
  wolf_pouch(p) { pouch(p, R.pelt, 'paw'); },
  wisp_pouch(p) { pouch(p, R.ice, 'star'); },
  rune_essence(p) {
    const out = [[6, 18], [10, 8], [17, 4], [25, 8], [27, 17], [22, 26], [12, 27]];
    p.paint(poly(out), R.essence, flat(2));
    const c = [15, 14];
    p.paint(poly([out[0], out[1], out[2], c]), R.essence, flat(4), { edge: false });
    p.paint(poly([out[2], out[3], c]), R.essence, flat(3), { edge: false });
    p.paint(poly([out[3], out[4], out[5], c]), R.essence, flat(0.6), { edge: false });
    p.paint(poly([out[5], out[6], out[0], c]), R.essence, flat(2), { edge: false });
    for (const [x, y] of [[11, 9], [11, 11], [10, 10], [12, 10]]) p.dot(x, y, '#ffffff');
  },
  summon_reagent(p) {   // a corked flask of violet powder, sparking
    const body = or(ell(16, 20, 9.5, 8.5), poly([[13, 6], [19, 6], [19.5, 14], [12.5, 14]]));
    p.paint(body, R.ice, sphere(13, 16, 13, 13));
    p.paint(and(ell(16, 20, 8, 7.2), poly([[6, 18], [12, 17], [18, 19], [26, 17], [26, 30], [6, 30]])), ['#2e0e5a', '#5a22a0', '#8e44dc', '#c084ff', '#f0d8ff'], sphere(14, 19, 9, 9), { edge: false });
    p.paint(poly([[12.5, 2.5], [19.5, 2.5], [19, 7], [13, 7]]), R.cork, bevel(2));
    for (const [x, y] of [[12, 22], [18, 24], [21, 20], [15, 19]]) p.dot(x, y, '#ffe8ff');
    p.dot(10, 16, '#ffffff').dot(10, 17, '#ffffff').dot(11, 15, '#ffffff');
  },
  slime_gel(p) {
    const m = or(ell(16, 20, 10, 8), poly([[12, 15], [16, 3], [20, 15]]));
    p.paint(m, R.gel, sphere(14.5, 17, 11, 11, 0.3));
    p.paint(ell(11.5, 17, 2.2, 1.6, -0.5), R.white, flat(4), { edge: false });
    p.dot(15, 9, '#ffffff').dot(15, 10, '#d8fff8');
    for (const [x, y, r] of [[20, 22, 1.6], [14, 24, 1.1], [22, 17, 1]]) p.paint(ell(x, y, r, r), R.gel, flat(4), { edge: false });
  },
  spider_silk(p) {
    p.paint(ell(15, 16, 10, 10), R.silk, sphere(14, 15, 10.5, 10.5));
    for (let k = -2; k <= 2; k++) p.paint(and(ell(15, 16, 9.5, 9.5), curve((t) => [5 + t * 20, 16 + k * 3.6 + Math.sin(t * Math.PI) * -3 + (t - 0.5) * 4, 0.5])), R.silk, flat(1), { edge: false });
    p.paint(curve((t) => [23 + t * 6, 22 + t * 7 + Math.sin(t * 6) * 1.2, 0.6]), R.silk, flat(3));
  },
};
// ---------- stage 7: Embers of the Wyrm (agent WYRM) ----------
const WYRM_R = ['#1a0a08', '#3a160e', '#5e2616', '#8e3a1e', '#c8602e'];
const FLAME = ['#7a1a06', '#c23a0e', '#f07a1e', '#ffb84a', '#fff0b0'];
function seal(p, M, mark) {
  p.paint(ell(16, 16, 12, 12), M, sphere(13, 13, 13, 13));
  p.paint(minus(ell(16, 16, 10, 10), ell(16, 16, 9, 9)), M, flat(0.5), { edge: false });   // a raised rim
  p.glow(mark, FLAME[3], 0.35);
  p.paint(mark, FLAME, bevel(3), { edge: false });
}
Object.assign(ICONS, {
  wyrm_map(p) {
    p.paint(poly([[5, 8], [25, 5], [27, 24], [7, 27]]), R.pale, add(bevel(3), (x, y) => ((x * 3 + y * 5) % 11 === 0 ? -1 : 0)));
    p.paint(seg(25, 5, 27, 24, 1.8), R.pale, cyl(25, 5, 27, 24, 1.8));               // the rolled edge
    p.paint(minus(ell(17, 13, 4.5, 3.5), ell(17, 13, 3, 2.2)), R.dwood, flat(1), { edge: false });   // the crater
    p.paint(curve((t) => [9 + t * 8, 24 - t * 9 + Math.sin(t * 7) * 1.2, 0.45]), R.dwood, flat(2), { edge: false });   // a dotted trail
    p.paint(or(seg(15, 11, 19, 15, 0.6), seg(19, 11, 15, 15, 0.6)), R.red, flat(3), { edge: false });   // X marks the wyrm
    p.paint(ell(9, 24, 1.3, 1.3), R.red, flat(2), { edge: false });
  },
  frost_ward(p) {
    p.paint(curve((t) => [16 + Math.cos(Math.PI * (1 + t)) * 11, 15 + Math.sin(Math.PI * (1 + t)) * 11, 0.8]), R.silver, flat(3));   // chain
    p.paint(poly([[16, 12], [24, 19], [16, 30], [8, 19]]), R.frost, sphere(13, 16, 11, 12));
    p.paint(poly([[16, 15], [21, 19.5], [16, 26], [11, 19.5]]), R.ice, bevel(3), { edge: false });
    const rune = or(seg(16, 16, 16, 24, 0.55), seg(13, 18, 19, 22, 0.5), seg(19, 18, 13, 22, 0.5));
    p.glow(rune, '#e8f8ff', 0.4);
    p.paint(rune, R.white, flat(4), { edge: false });
    p.paint(ell(16, 11, 2, 1.6), R.silver, bevel(3));
  },
  seal_drake(p) { seal(p, R.rock, or(seg(11, 10, 15, 22, 0.8), seg(15, 9, 18, 22, 0.8), seg(19, 9, 21, 21, 0.8))); },   // three claw marks
  seal_demon(p) { seal(p, WYRM_R, or(curve((t) => [10 + t * 5, 12 - Math.sin(t * Math.PI) * 3 + t * 4, 0.8]), curve((t) => [22 - t * 5, 12 - Math.sin(t * Math.PI) * 3 + t * 4, 0.8]), ell(16, 21, 2.5, 2.5))); },
  seal_chest(p) { seal(p, R.stone, or(minus(ell(16, 12, 3.2, 3.2), ell(16, 12, 1.6, 1.6)), seg(16, 15, 16, 24, 0.9), seg(16, 20, 19, 20, 0.7), seg(16, 23, 19, 23, 0.7))); },   // a key
  wyrmscale_blade(p) { GEAR.sword(p, ['#140806', '#2a100a', '#461c10', '#6a2c18', '#9a4a2c'], FLAME, { glow: FLAME, gem: FLAME, serrate: true }); },
  wyrmscale_helm(p) {
    // horns first, so they sweep up from behind the cheeks
    const H = shiny(R.horn);
    for (const sg of [1, -1]) {
      const hx = (t) => 16 + sg * (9 + t * 5 - Math.sin(t * Math.PI) * 0.6 + t * t * -2.4);
      const hm = curve((t) => [hx(t), 12 - t * 11 + Math.sin(t * Math.PI) * 0.4, 2.1 * (1 - t) + 0.35]);
      p.paint(hm, H, (x, y, at) => bevel(2)(x, y, at) + (sg > 0 ? -0.4 : 0.3));
      for (const t of [0.25, 0.45, 0.65]) p.paint(and(hm, rect(0, Math.round(12 - t * 11), N, 1)), H, flat(1.2), { edge: false });   // ridges
    }
    GEAR.helmet(p, WYRM_R, FLAME, { glow: FLAME });
    // scales over the dome
    for (const [x, y] of [[10, 9], [13, 7], [19, 7], [22, 9], [11, 11], [21, 11]]) p.dot(x, y, WYRM_R[4]).dot(x, y + 1, WYRM_R[1]);
  },
    wyrm_scale(p) {
    p.paint(poly([[16, 3], [27, 12], [24, 25], [16, 29], [8, 25], [5, 12]]), WYRM_R, sphere(13, 11, 14, 14));
    const crack = or(curve((t) => [10 + t * 12, 13 + Math.sin(t * 5) * 2 + t * 6, 0.55]), seg(16, 16, 14, 24, 0.5));
    p.glow(crack, FLAME[3], 0.3);
    p.paint(crack, FLAME, flat(3), { edge: false });
  },
  wyrm_heart(p) {
    const m = or(ell(12, 13, 7, 7), ell(20, 13, 7, 7), poly([[6, 16], [26, 16], [16, 29]]));
    p.paint(m, FLAME, sphere(12, 11, 15, 15));
    const crack = or(seg(16, 8, 14, 16, 0.6), seg(14, 16, 18, 21, 0.6), seg(18, 21, 16, 26, 0.5), seg(10, 12, 13, 15, 0.5));
    p.paint(crack, WYRM_R, flat(0), { edge: false });
    p.dot(10, 9, '#ffffff').dot(11, 9, '#fff0b0');
  },
});
function pickMask() { const p = new Pic(); pickHead(p, R.stone); return p.c.map((v) => (v ? 1 : 0)); }
function rod(p, wood, copper) {
  p.paint(seg(4, 29, 28, 3, 1.8, 0.8), wood, cyl(4, 29, 28, 3, 1.5));
  p.paint(seg(4, 29, 9, 23.5, 2.2), R.cork, cyl(4, 29, 9, 23.5, 2.2));
  const M = copper ? R.copper : R.iron;
  p.paint(ell(12, 22, 3, 3), M, sphere(11, 21, 3.2, 3.2));
  p.paint(ell(12, 22, 1, 1), M, flat(0), { edge: false });
  if (copper) for (const t of [0.5, 0.75]) p.paint(seg(4 + 24 * t - 1, 29 - 26 * t - 1, 4 + 24 * t + 1, 29 - 26 * t + 1, 0.8), R.copper, flat(3));
  // the line, hanging from the tip
  p.paint(rect(28, 4, 1, 15), R.white, flat(3), { edge: false, ol: '#4a4e58' });
  if (copper) p.paint(or(seg(28.5, 19, 28.5, 23, 0.8), curve((t) => [26.5 + 2 * Math.cos(Math.PI * t), 23 + 2 * Math.sin(Math.PI * t), 0.8])), R.copper, bevel(2));
  else { p.paint(ell(28.5, 22, 2.6, 2.6), R.red, sphere(27.5, 21, 2.8, 2.8)); p.paint(and(ell(28.5, 22, 2.6, 2.6), rect(0, 0, N, 21)), R.white, flat(4), { edge: false }); }
}
function logs(p, id) {
  const { bark, end } = BARK[id];
  const ang = Math.atan2(-9, 18);
  for (const [x0, y0] of [[4, 18], [8, 26]]) {
    const x1 = x0 + 18, y1 = y0 - 9;
    p.paint(seg(x0, y0, x1, y1, 4.2), bark, cyl(x0, y0, x1, y1, 4.2));
    // bark ridges along the log
    for (const off of [-2, 1.5]) {
      const nx = 0.45 * off, ny = 0.9 * off;
      p.paint(and(seg(x0 + 3 + nx, y0 - 1.5 + ny, x1 - 4 + nx, y1 + 2 + ny, 0.5), seg(x0, y0, x1, y1, 3.6)), bark, flat(id === 'willow_logs' ? 2 : 0), { edge: false });
    }
    p.paint(ell(x1, y1, 2.2, 4.2, ang), end, sphere(x1 - 1, y1 - 1, 4, 4.5));
    p.paint(ell(x1, y1, 1.2, 2.6, ang), end, flat(1), { edge: false });
    p.dot(Math.round(x1), Math.round(y1), end[2]);
  }
}
function fish(p, id, cooked, burnt) {
  const kind = id.replace(/^raw_/, '');
  const f = FISH[kind];
  const body = burnt ? BURNT : cooked ? COOKED[kind] : f.body, fin = burnt ? BURNT : cooked ? COOKED[kind] : f.fin;
  const long = kind === 'pike', small = kind === 'minnow', deep = kind === 'perch';
  const rx = long ? 12 : small ? 8.5 : 10, ry = long ? 4.2 : small ? 3.8 : 5.4, cx = long ? 15 : 14, cy = 16;
  const tx = cx + rx - 1;
  p.paint(poly([[tx, cy], [tx + 6, cy - 6], [tx + 5, cy], [tx + 6, cy + 6]]), fin, bevel(2));                         // tail
  p.paint(poly([[cx - 4, cy - ry + 1], [cx - 1, cy - ry - (deep ? 5 : 3)], [cx + 5, cy - ry - (deep ? 3 : 1)], [cx + 4, cy - ry + 1]]), fin, bevel(2)); // back fin
  const snout = long ? poly([[cx - rx - 3, cy + 0.5], [cx - rx + 3, cy - 2.5], [cx - rx + 3, cy + 3]]) : blank();
  p.paint(or(ell(cx, cy, rx, ry), snout), body, add(vgrad(cy - ry, cy + ry, 1, 4), (x, y) => (y < cy - ry + 1.5 ? -0.5 : 0)));
  p.paint(poly([[cx - 1, cy + ry - 1], [cx + 2, cy + ry + 2.5], [cx + 4, cy + ry - 1]]), fin, bevel(2));              // belly fin
  if (!cooked && !burnt) {
    if (deep) for (const x of [cx - 2, cx + 2, cx + 6]) p.paint(and(rect(x, 0, 2, N), ell(cx, cy - 1, rx, ry - 1.5)), body, flat(0), { edge: false });
    if (long) for (const [x, y] of [[cx - 2, cy - 1], [cx + 3, cy], [cx + 7, cy - 1], [cx + 1, cy + 2], [cx + 6, cy + 2]]) p.dot(x, y, body[4]);
    if (small) p.paint(and(rect(cx - rx + 3, cy, rx * 2 - 3, 1), ell(cx, cy, rx, ry)), body, flat(1), { edge: false });
    p.paint(curve((t) => [cx - rx + 4 + Math.sin(t * Math.PI) * 1.2, cy - 2 + t * 4, 0.45]), body, flat(0), { edge: false });   // gill
  } else {
    for (const k of [-3, 1, 5]) p.paint(and(seg(cx + k - 2, cy - ry, cx + k + 2, cy + ry, 0.55), ell(cx, cy, rx - 1, ry - 1)), burnt ? ['#3a1a10', '#5a2410', '#8a3a14', '#c05a1a', '#f08a30'] : body, flat(burnt ? 1 : 0), { edge: false });
  }
  const ex = cx - rx + (long ? 3 : 2.5), ey = cy - 1.5;
  p.paint(ell(ex, ey, 1.4, 1.4), burnt ? BURNT : R.white, flat(burnt ? 3 : cooked ? 2 : 4), { edge: false });
  p.dot(Math.round(ex - 0.5), Math.round(ey - 0.5), burnt || cooked ? '#2a1a10' : '#101018');
}
function rune(p, id) {
  const g = GLOW[id];
  const tab = maskOf((x, y) => Math.abs((x - 16) / 11) ** 4 + Math.abs((y - 16) / 12.5) ** 4 <= 1);
  p.paint(tab, R.essence, add(sphere(14, 13, 14, 16), (x, y, at) => (!at(x, y + 1) || !at(x + 1, y) ? -1 : 0)));
  let sym;
  if (id === 'leaf_rune') sym = or(edgeOf(ell(16, 15, 7, 3.6, -Math.PI / 4)), seg(10, 21, 20, 11, 0.5), seg(9, 22, 11, 20, 0.6));
  else if (id === 'tide_rune') sym = or(...[0, 5].map((k) => curve((t) => [8 + t * 16, 13 + k + Math.sin(t * Math.PI * 2) * 2.2, 0.55])), ell(16, 23, 1.2, 1.2));
  else if (id === 'ember_rune') sym = or(edgeOf(or(ell(16, 19, 5, 4.5), poly([[11, 18], [16, 7], [21, 18]]))), ell(16, 19.5, 1.6, 2), seg(16, 14, 16, 17, 0.5));
  else if (id === 'earth_rune') sym = or(edgeOf(poly([[8, 23], [16, 8], [24, 23]])), seg(10, 19, 22, 19, 0.5), ell(16, 15.5, 1.3, 1.3));
  else {
    const arms = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 2, c = Math.cos(a) * 7.5, s = Math.sin(a) * 7.5;
      arms.push(seg(16 - c, 16 - s, 16 + c, 16 + s, 0.55));
      for (const sgn of [-1, 1]) {
        const bx = 16 + sgn * c * 0.6, by = 16 + sgn * s * 0.6, a2 = a + sgn * 0.0;
        arms.push(seg(bx, by, bx + Math.cos(a2 + 2.4 * sgn) * 2.4 * sgn, by + Math.sin(a2 + 2.4 * sgn) * 2.4 * sgn, 0.5));
        arms.push(seg(bx, by, bx + Math.cos(a2 - 2.4 * sgn) * 2.4 * sgn, by + Math.sin(a2 - 2.4 * sgn) * 2.4 * sgn, 0.5));
      }
    }
    sym = or(...arms);
  }
  sym = and(sym, tab);
  p.glow(sym, g[3], 0.35);
  p.paint(sym, g, (x, y) => (Math.hypot(x + 0.5 - 16, y + 0.5 - 16) < 4 ? 4 : 3), { edge: false });
}

function meat(p, cooked) {
  const M = cooked ? ['#3a1a0a', '#5e2c12', '#8a4a1e', '#b06a30', '#d09050'] : R.meat;
  p.paint(seg(6, 26, 11, 21, 1.6), R.fat, cyl(6, 26, 11, 21, 1.6));   // bone
  p.paint(or(ell(5, 27, 1.8, 1.8), ell(7, 28, 1.8, 1.8)), R.fat, flat(3));
  const body = ell(18, 14, 10, 8, -0.5);
  p.paint(body, R.fat, sphere(16, 12, 11, 9));
  p.paint(ell(18.5, 14, 8.5, 6.5, -0.5), M, sphere(16, 12, 10, 8), { edge: false });
  if (cooked) for (const k of [-4, 0, 4]) p.paint(and(seg(14 + k, 8, 22 + k, 18, 0.55), ell(18.5, 14, 8, 6, -0.5)), M, flat(0), { edge: false });
  else p.paint(curve((t) => [13 + t * 10, 12 + Math.sin(t * 5) * 2 + t * 2, 0.5]), R.fat, flat(2), { edge: false });   // marbling
}
function pouch(p, M, mark) {
  p.paint(or(ell(16, 20, 10, 9), poly([[11, 12], [21, 12], [19, 8], [13, 8]])), R.cloth, sphere(14, 17, 11, 11));
  p.paint(seg(11, 11.5, 21, 11.5, 1.2), R.twine, cyl(11, 11.5, 21, 11.5, 1.2));   // drawstring
  p.paint(or(ell(14, 5, 3, 2.2, 0.4), ell(18.5, 5, 3, 2.2, -0.4)), R.cloth, bevel(2));   // the neck, flared
  let m;
  if (mark === 'leaf') m = or(ell(16, 21, 4.5, 2.6, -0.7), seg(12, 25, 15, 22, 0.5));
  else if (mark === 'horn') m = or(curve((t) => [12 + t * 5, 26 - t * 9 - Math.sin(t * Math.PI) * 1.5, 1.3 - t * 0.8]), curve((t) => [20 - t * 5, 26 - t * 9 - Math.sin(t * Math.PI) * 1.5, 1.3 - t * 0.8]));
  else if (mark === 'paw') m = or(ell(16, 23, 3, 2.4), ell(12.5, 19, 1.2, 1.4), ell(15, 17.5, 1.2, 1.4), ell(17.5, 17.5, 1.2, 1.4), ell(20, 19, 1.2, 1.4));
  else m = or(seg(16, 15, 16, 27, 0.6), seg(10, 21, 22, 21, 0.6), seg(12, 17, 20, 25, 0.5), seg(20, 17, 12, 25, 0.5));
  p.glow(m, M[3], 0.3);
  p.paint(m, M, bevel(3), { edge: false });
}

// ---------- ores and bars ----------
// A lump of rock cut into flat facets, each shaded by which way it faces
const ROCK_OUT = [[4.5, 21], [5.6, 14], [10.6, 8.4], [18, 6.6], [24.6, 9], [28, 15.6], [27, 23], [20.6, 27.6], [10, 27.2]];
function rockLump(p, ramp, lift = 0) {
  const c = [15, 15], m = poly(ROCK_OUT);
  p.paint(m, ramp, flat(2));
  for (let i = 0; i < ROCK_OUT.length; i++) {
    const a = ROCK_OUT[i], b = ROCK_OUT[(i + 1) % ROCK_OUT.length];
    const mx = (a[0] + b[0]) / 2 - c[0], my = (a[1] + b[1]) / 2 - c[1], L = Math.hypot(mx, my);
    p.paint(poly([a, b, c]), ramp, flat(1.9 + ((mx / L) * LX + (my / L) * LY) * 1.7 + lift), { edge: false });
  }
  p.paint(poly([[9.6, 11.6], [17, 8.4], [22.4, 11], [15.6, 15]]), ramp, flat(3.5 + lift), { edge: false });   // the flat top
  p.paint(and(m, or(seg(15.6, 15, 13, 22, 0.45), seg(13, 22, 15, 26, 0.4), seg(22.4, 11, 25, 15, 0.4))), ramp, flat(0.6), { edge: false });   // cracks
  p.paint(and(m, edgeOf(m)), ramp, (x, y) => (x + y < 26 ? 3 : 0.5), { edge: false });
  return m;
}
// A cast ingot seen from above and to one side: top, front and end faces
function ingot(p, M, o = {}) {
  M = shiny(M);
  const A = [3.6, 19.6], B = [16.4, 25.8], C = [28.6, 18.6];
  const a = [6.4, 12.8], b = [16.4, 17.8], c = [26, 12.2], d = [16.6, 7.2];
  const front = poly([A, B, b, a]), end = poly([B, C, c, b]), top = poly([a, b, c, d]);
  p.paint(or(front, end, top), M, flat(2));
  p.paint(front, M, (x, y) => 2.5 - (x - 4) * 0.04, { edge: false });
  p.paint(end, M, (x) => 1.3 - (x - 17) * 0.03, { edge: false });
  p.paint(top, M, (x, y) => 3.6 + (Math.abs(x - y * 1.6 + 5) < 1.3 ? 1.4 : 0), { edge: false });
  // bright edges where the faces meet, catching the light
  p.paint(and(or(front, top), seg(a[0], a[1], b[0], b[1], 0.55)), M, flat(5), { edge: false });
  p.paint(and(or(end, top), seg(b[0], b[1], c[0], c[1], 0.5)), M, flat(3), { edge: false });
  p.paint(and(front, seg(A[0], A[1], a[0], a[1], 0.5)), M, flat(3.6), { edge: false });
  // a stamped smith's mark on top
  p.paint(and(top, or(seg(14, 11.8, 18.6, 10.2, 0.45), seg(16.4, 9.8, 16.4, 12.6, 0.45))), M, flat(2), { edge: false });
  if (o.glow) {
    const g = and(or(front, end), or(seg(A[0] + 1, A[1] - 1.6, B[0], B[1] - 2, 0.5), seg(B[0], B[1] - 2, C[0] - 1, C[1] - 1.6, 0.5)));
    p.glow(g, o.glow[3], 0.35);
    p.paint(g, o.glow, flat(3), { edge: false });
  }
}
Object.assign(ICONS, {
  copper_ore(p) {
    rockLump(p, R.rock);
    const C = shiny(R.copper);
    for (const [x, y, rx, ry] of [[11, 13.5, 2.8, 2.2], [20, 19, 3.4, 2.5], [14, 23, 2.4, 1.9], [21.6, 11.6, 2, 1.6], [8, 20, 1.7, 1.4]]) {
      p.paint(ell(x, y, rx, ry), C, metal(x - 0.8, y - 0.8, rx + 0.6, ry + 0.6, 0.4));
    }
    for (const [x, y] of [[17, 15], [25, 18], [10, 24], [12, 16]]) p.dot(x, y, '#4ab896');   // verdigris
    p.dot(18, 15, '#2e8a70');
  },
  frost_ore(p) {
    rockLump(p, R.rock, -0.3);
    const I = shiny(R.ice);
    for (const [x, y, w, h] of [[8.6, 10, 3.4, 8], [17.4, 9, 3.6, 10], [13, 17.5, 3, 7], [22.6, 12, 2.8, 6]]) {
      const m = poly([[x, y + h], [x, y + 1.2], [x + w / 2, y - 1.6], [x + w, y + 1.2], [x + w, y + h]]);
      p.paint(m, I, (xx, yy, at) => (xx + 0.5 < x + w / 2 ? 4 : 2) + (yy < y + 1 ? 1 : 0) - (yy > y + h - 2 ? 1 : 0));
    }
    p.dot(9, 10, '#ffffff').dot(18, 9, '#ffffff');
  },
  ember_ore(p) {
    const m = rockLump(p, R.char, 0.3);
    const veins = and(m, or(seg(8, 12, 15, 18, 0.7), seg(15, 18, 22, 14, 0.7), seg(15, 18, 13, 25, 0.6), seg(20, 9, 22, 14, 0.6)));
    p.glow(veins, '#ff6a1a', 0.45);
    p.paint(veins, R.embglow, flat(3), { edge: false });
    for (const [x, y] of [[11, 13], [19, 18], [14, 23]]) p.paint(ell(x, y, 1.8, 1.4), R.embglow, flat(4), { edge: false });
  },
  copper_bar(p) { ingot(p, R.copper); },
  frost_bar(p) { ingot(p, R.frost); p.dot(9, 15, '#ffffff'); },
  ember_bar(p) { ingot(p, EMBER_STEEL, { glow: R.embglow }); },
});

const cache = new Map();
function iconPic(id) {
  const p = new Pic();
  if (ICONS[id]) ICONS[id](p);
  else if (BARK[id]) logs(p, id);
  else if (GLOW[id]) rune(p, id);
  else if (id === 'burnt_fish') fish(p, 'perch', true, true);
  else if (/^(raw_)?(minnow|perch|pike)$/.test(id)) fish(p, id, !id.startsWith('raw_'), false);
  else p.paint(rect(8, 8, 16, 16), R.stone, bevel(2));
  return p;
}
// A noted item: a slip of parchment with a small picture of the item on it
function noteIcon(base) {
  const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(5, 4, 24, 26);
  g.fillStyle = '#5a4022'; g.fillRect(3, 2, 24, 26);
  g.fillStyle = '#e8d8a8'; g.fillRect(4, 3, 22, 24);
  g.fillStyle = '#f6ecc8'; g.fillRect(4, 3, 22, 3);
  g.fillStyle = '#c8b480'; g.fillRect(4, 24, 22, 3);
  g.fillStyle = '#b8a070'; g.beginPath(); g.moveTo(20, 27); g.lineTo(26, 21); g.lineTo(26, 27); g.fill();   // a turned-up corner
  g.fillStyle = '#e8d8a8'; g.beginPath(); g.moveTo(20, 27); g.lineTo(26, 21); g.lineTo(20, 21); g.fill();
  g.imageSmoothingEnabled = false;
  g.drawImage(iconPic(base).canvas(), 0, 0, N, N, 6, 4, 18, 18);
  g.fillStyle = '#a83a2a'; g.fillRect(6, 22, 2, 2); g.fillRect(9, 22, 8, 1); g.fillRect(9, 24, 6, 1);   // a seal and two lines of writing
  return cv.toDataURL();
}
export function itemIcon(id) {
  if (cache.has(id)) return cache.get(id);
  const base = id.endsWith('_note') ? id.slice(0, -5) : null;
  const url = base ? noteIcon(base) : iconPic(id).finish();   // every *_note item is a noted item (shared/game.js)
  cache.set(id, url);
  return url;
}

// ---------- stage 8: the Deeps, charms and the Hearth Board ----------
const CAP = ['#1a4a4a', '#2a7a74', '#4ab0a4', '#8ae0d0', '#e0fff6'];
const STALK = ['#6a6a5a', '#8e8c78', '#b4b29a', '#d4d2bc', '#f2f0e0'];
const DEEPC = ['#2a1a4a', '#4a2a7a', '#7a4ab8', '#4ad0e0', '#e0fcff'];
const BRONZE = ['#3a200c', '#6a3e18', '#a0622a', '#d08e44', '#f4c27a'];
const ROOT = ['#2a1a0c', '#4a2e16', '#6e4824', '#94683a', '#b88c56'];
function shroom(p, x, y, s) {
  p.paint(seg(x, y + 5 * s, x + 0.5, y + 0.5, 1.4 * s), STALK, cyl(x, y + 5 * s, x + 0.5, y + 0.5, 1.4 * s));
  const cap = and(ell(x, y, 5 * s, 3.6 * s), rect(0, 0, N, Math.round(y + 1)));
  p.glow(cap, CAP[3], 0.3);
  p.paint(cap, CAP, sphere(x - 1, y - 2, 5.5 * s, 4.5 * s, 0.4));
  for (const [dx, dy] of [[-2, -1], [1, -2], [2.5, 0]]) p.dot(Math.round(x + dx * s), Math.round(y + dy * s), CAP[4]);
}
function charm(p, M, mark, markRamp) {
  M = shiny(M);
  // a braided cord, and the bail it threads through
  const cord = curve((t) => [16 + Math.cos(Math.PI * (1 + t)) * 8.4, 12.5 + Math.sin(Math.PI * (1 + t)) * 9.4, 0.65]);
  p.paint(cord, R.twine, (x, y) => ((x + y) % 2 ? 3 : 2), { ol: '#4a3a22' });
  p.paint(minus(ell(16, 8.6, 2.2, 2.2), ell(16, 8.6, 0.9, 0.9)), M, metal(15, 7.6, 2.6, 2.6));
  // the medallion: a polished rim round a sunken field
  p.paint(ell(16, 19.4, 9.6, 9.8), M, metal(13, 15.5, 11, 11.5));
  p.paint(ell(16, 19.6, 7.6, 7.8), M, (x, y) => 1.7 + ((x - 16) + (y - 19.6)) * 0.07, { edge: true, ol: dark(M[0], 0.3) });
  p.glow(mark, markRamp[3], 0.4);
  p.paint(mark, markRamp, (x, y, at) => bevel(3)(x, y, at), { edge: false });
  spark(p, 10, 13, M[5]); spark(p, 9, 14, M[5]); spark(p, 21, 27, M[3]);
}
Object.assign(ICONS, {
  glowcap(p) { shroom(p, 11, 15, 1.2); shroom(p, 21, 18, 1); shroom(p, 15, 23, 0.75); },
  glowcap_stew(p) {
    p.paint(or(ell(16, 18, 12, 9), rect(4, 14, 24, 5)), R.wood, sphere(13, 14, 14, 12));                // bowl
    p.paint(ell(16, 15, 10.5, 3.6), ['#1a3a30', '#2a5a48', '#3e8a70', '#6ac0a0', '#b4f0d8'], flat(2), { edge: false });
    for (const [x, y] of [[12, 14], [19, 15], [15, 16]]) p.paint(ell(x, y, 1.8, 1.1), CAP, flat(3), { edge: false });
    for (const [x, y] of [[13, 13], [20, 14]]) p.dot(x, y, CAP[4]);
    p.paint(or(curve((t) => [11 + Math.sin(t * 6) * 1.2, 10 - t * 7, 0.5]), curve((t) => [20 + Math.sin(t * 6 + 2) * 1.2, 10 - t * 6, 0.5])), R.white, flat(2), { edge: false, ol: '#8a9aa0' });
  },
  deep_crystal(p) {
    const shard = (pts, lit) => p.paint(poly(pts), DEEPC, add(bevel(2), (x) => (x < lit ? 1 : -0.5)));
    shard([[6, 27], [9, 13], [13, 9], [14, 27]], 10);
    shard([[11, 28], [14, 8], [17, 2], [21, 9], [22, 28]], 16);
    shard([[19, 28], [23, 14], [27, 11], [27, 28]], 24);
    p.paint(seg(16, 5, 15, 24, 0.5), DEEPC, flat(4), { edge: false });
    p.dot(17, 4, '#ffffff').dot(9, 15, '#ffffff');
  },
  charm_root(p) {
    const mark = or(seg(16, 26, 16, 16, 0.8), seg(16, 23, 12, 27, 0.6), seg(16, 23, 20, 27, 0.6), seg(16, 25, 14, 28, 0.5),
      ell(13, 14.5, 3.4, 2, -0.7), ell(19, 14.5, 3.4, 2, 0.7));
    charm(p, ROOT, mark, R.slime);
  },
  charm_keen(p) {
    const eye = ell(16, 19, 6.5, 3.6);
    const mark = or(edgeOf(eye), ell(16, 19, 2.2, 2.2));
    charm(p, R.silver, mark, R.ice);
    p.dot(15, 18, '#ffffff');
  },
  charm_cinder(p) {
    const ward = edgeOf(poly([[10, 14], [22, 14], [22, 20], [16, 27], [10, 20]]));
    const flame = or(ell(16, 21, 2.6, 2.6), poly([[13.5, 20], [16, 14.5], [18.5, 20]]));
    charm(p, WYRM_R, or(ward, flame), FLAME);
  },
  hearth_token(p) {
    p.paint(ell(16, 17.5, 11, 11), BRONZE, flat(1));
    p.paint(ell(16, 16, 11, 11), BRONZE, sphere(13, 13, 12, 12), { edge: false });
    p.paint(minus(ell(16, 16, 9, 9), ell(16, 16, 8, 8)), BRONZE, flat(1), { edge: false });
    p.paint(seg(11, 22, 21, 22, 0.8), R.dwood, flat(2), { edge: false });                                // logs
    const flame = or(ell(16, 18, 3.4, 3), poly([[12.6, 17.5], [15, 9], [16.5, 13], [18, 10], [19.4, 17.5]]));
    p.glow(flame, FLAME[3], 0.3);
    p.paint(flame, FLAME, (x, y) => (y > 17 ? 4 : y > 14 ? 3 : 2), { edge: false });
  },
});

// ---------- UI icons: the side panel's tab symbols and the spell cards ----------
// uiIcon('tab:bag'), uiIcon('spell:frost_bolt'). Same 32 x 32 painter as the items.
const SPELLC = {
  leaf_strike: ['#0e2a0c', '#1e5a14', '#4a9a2a', '#8ad858', '#e0ffc0'],
  earth_blast: ['#2a160a', '#5a3010', '#9a6424', '#d8a050', '#ffe0a0'],
  tide_wave:   ['#06203a', '#0e4a7a', '#2a8ad0', '#7acaff', '#e0f6ff'],
  frost_bolt:  ['#0e2a44', '#2a5a88', '#5a9ad0', '#a8dcff', '#ffffff'],
  ember_burst: ['#3a0a02', '#8a2408', '#e0561a', '#ffa840', '#fff0b0'],
};
// A round spell card: a dark disc in the spell's colour with a bright rim
function spellCard(p, C) {
  p.paint(ell(16, 16, 14, 14), C, flat(1));
  p.paint(ell(16, 16, 12, 12), [dark(C[0], 0.5), C[0], C[1], C[1], C[2]], sphere(13, 12, 14, 14, -1.2), { edge: false });
}
const UI_ICONS = {
  'spell:leaf_strike'(p) {
    const C = SPELLC.leaf_strike;
    spellCard(p, C);
    for (const [x, y, l] of [[7, 21, 6], [9, 25, 5], [6, 17, 4]]) p.paint(seg(x, y, x + l, y - l, 0.5), C, flat(3), { edge: false });
    const leaf = ell(18, 14, 7.5, 3.6, -Math.PI / 4);
    p.paint(leaf, R.slime, sphere(16, 12, 8, 6));
    p.paint(seg(12, 20, 23, 9, 0.5), C, flat(1), { edge: false });
    p.paint(seg(10, 22, 13, 19, 0.6), R.wood, flat(2), { edge: false });
    p.dot(20, 10, '#ffffff');
  },
  'spell:earth_blast'(p) {
    const C = SPELLC.earth_blast;
    spellCard(p, C);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.3;
      p.paint(seg(16 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, 16 + Math.cos(a) * 11.5, 16 + Math.sin(a) * 11.5, 0.6), C, flat(3), { edge: false });
    }
    p.paint(poly([[10, 18], [12, 11], [18, 9], [22, 13], [21, 20], [15, 22]]), R.rock, bevel(2));
    p.paint(seg(13, 14, 17, 17, 0.45), R.rock, flat(0), { edge: false });
    for (const [x, y] of [[8, 9], [24, 22], [7, 23]]) p.paint(rect(x, y, 2, 2), R.rock, flat(3));
  },
  'spell:tide_wave'(p) {
    const C = SPELLC.tide_wave;
    spellCard(p, C);
    const wave = or(
      curve((t) => [6 + t * 20, 22 - Math.sin(t * Math.PI) * 4, 2.4]),
      curve((t) => { const a = Math.PI * 1.1 * t; return [20 - Math.cos(a) * 4.5, 13 - Math.sin(a) * 4.5 + 2, 2 - t * 1.2]; }),
    );
    p.paint(wave, R.ice, vgrad(8, 24, 4, 1));
    p.paint(curve((t) => [8 + t * 16, 19.5 - Math.sin(t * Math.PI) * 4, 0.5]), R.white, flat(4), { edge: false });
    for (const [x, y] of [[11, 10], [9, 13], [25, 10]]) p.paint(ell(x, y, 1, 1), R.white, flat(4));
  },
  'spell:frost_bolt'(p) {
    const C = SPELLC.frost_bolt;
    spellCard(p, C);
    const bolt = poly([[24, 7], [18, 15], [21, 15], [9, 25], [14, 17], [11, 17], [17, 8]]);
    p.glow(bolt, C[3], 0.4);
    p.paint(bolt, R.ice, (x, y) => (x + y < 30 ? 4 : 3));
    for (const [x, y] of [[9, 9], [24, 23]]) {
      p.paint(or(seg(x - 2.5, y, x + 2.5, y, 0.4), seg(x, y - 2.5, x, y + 2.5, 0.4), seg(x - 1.8, y - 1.8, x + 1.8, y + 1.8, 0.35), seg(x - 1.8, y + 1.8, x + 1.8, y - 1.8, 0.35)), R.white, flat(4), { edge: false });
    }
  },
  'spell:ember_burst'(p) {
    const C = SPELLC.ember_burst;
    spellCard(p, C);
    const flame = or(ell(16, 19, 6.5, 6), poly([[9.6, 18], [11, 8], [14, 13], [16, 5], [18.5, 12], [21, 8], [22.4, 18]]));
    p.glow(flame, C[3], 0.4);
    p.paint(flame, C, (x, y) => (y > 20 ? 2 : y > 15 ? 3 : 2));
    p.paint(or(ell(16, 20, 3.4, 3.2), poly([[13, 19], [16, 11], [19, 19]])), C, flat(4), { edge: false });
    for (const [x, y] of [[7, 11], [25, 13], [8, 24]]) p.paint(ell(x, y, 1.1, 1.1), C, flat(3), { edge: false });
  },
  'tab:online'(p) {
    for (const [x, ramp, lift] of [[21, R.cloth, -0.6], [12, R.red, 0]]) {
      p.paint(ell(x, 25, 7, 6), ramp, sphere(x - 2, 21, 8, 8, lift));
      p.paint(ell(x, 13, 4.6, 4.8), ['#5a3020', '#8a5034', '#c08060', '#e8b08a', '#ffe0c4'], sphere(x - 1.5, 11, 5, 5, lift));
    }
  },
  'tab:inv'(p) {
    p.paint(poly([[7, 27], [6, 19], [10, 13], [22, 13], [26, 19], [25, 27], [20, 29], [12, 29]]), R.leather, sphere(13, 17, 14, 13));
    p.paint(poly([[11, 13], [10, 8], [14, 10], [16, 6], [18, 10], [22, 8], [21, 13]]), R.leather, bevel(2));
    p.paint(seg(9, 13, 23, 13, 1), R.twine, flat(3));
    p.paint(ell(16, 21, 3.4, 3.4), R.gold, sphere(15, 20, 4, 4));
  },
  'tab:skills'(p) {
    const star = poly([...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5.2 : 12; return [16 + Math.cos(a) * r, 17 + Math.sin(a) * r]; }));
    p.paint(star, R.gold, sphere(13, 13, 12, 12));
    p.paint(ell(16, 17, 2, 2), R.gold, flat(4), { edge: false });
  },
  'tab:quests'(p) {
    p.paint(rect(8, 8, 16, 17), R.pale, bevel(3));
    for (const y of [12, 15, 18, 21]) p.paint(seg(11, y, y === 21 ? 17 : 21, y, 0.45), R.dwood, flat(1), { edge: false });
    p.paint(seg(6, 7, 26, 7, 2.6), R.pale, cyl(6, 7, 26, 7, 2.6));
    p.paint(seg(6, 26, 26, 26, 2.6), R.pale, cyl(6, 26, 26, 26, 2.6));
    p.paint(ell(22, 24, 2.6, 2.6), R.red, sphere(21, 23, 3, 3));
  },
  'tab:spells'(p) {
    p.paint(seg(7, 27, 19, 13, 1.4), R.dwood, cyl(7, 27, 19, 13, 1.4));
    const sp = poly([...Array(8)].map((_, i) => { const a = i * Math.PI / 4, r = i % 2 ? 2.4 : 7.5; return [22 + Math.cos(a) * r, 10 + Math.sin(a) * r]; }));
    p.glow(sp, '#bfa8ff', 0.4);
    p.paint(sp, R.essence, flat(4));
    for (const [x, y] of [[11, 10], [26, 21]]) p.paint(ell(x, y, 1.3, 1.3), R.essence, flat(4));
  },
  'tab:ranks'(p) {
    p.paint(ell(16, 10, 9, 7), R.gold, sphere(13, 7, 10, 9));
    p.paint(minus(ell(7, 10, 4, 4), ell(7, 10, 2.4, 2.4)), R.gold, flat(2));
    p.paint(minus(ell(25, 10, 4, 4), ell(25, 10, 2.4, 2.4)), R.gold, flat(2));
    p.paint(rect(14, 16, 4, 6), R.gold, bevel(2));
    p.paint(rect(10, 22, 12, 6), R.dwood, bevel(2));
    p.paint(rect(13, 24, 6, 2), R.gold, flat(4), { edge: false });
  },
};
const uiCache = new Map();
export function uiIcon(key) {
  if (uiCache.has(key)) return uiCache.get(key);
  const p = new Pic();
  if (UI_ICONS[key]) UI_ICONS[key](p);
  else p.paint(ell(16, 16, 10, 10), R.stone, sphere(13, 13, 10, 10));
  const url = p.finish();
  uiCache.set(key, url);
  return url;
}

// ---------- the Gelmire and the Howlwood: prism gel, the prismatic slime staff, the Overlord's crown, wolf things ----------
const PRISM = ['#3a1060', '#6a2aa0', '#a050d8', '#e08af0', '#fff0ff'];
const RAINBOW = ['#ff5a6a', '#ffb84a', '#f6e04a', '#6ad04a', '#4ad0ff', '#a070ff'];
const FANG = ['#6a604e', '#a89a80', '#d8ccb0', '#f2ead6', '#ffffff'];
const ALPHA_FUR = ['#464a54', '#6a707a', '#9aa0aa', '#cfd4da', '#f4f6f8'];
function prismBlob(p, cx, cy, s) {
  const m = or(ell(cx, cy + 3 * s, 9 * s, 7 * s), poly([[cx - 4 * s, cy - 1 * s], [cx, cy - 11 * s], [cx + 4 * s, cy - 1 * s]]));
  p.paint(m, PRISM, sphere(cx - 1.5 * s, cy, 10 * s, 10 * s, 0.3));
  RAINBOW.forEach((c, i) => p.paint(and(m, seg(cx - 7 * s + i * 2.4 * s, cy + 9 * s, cx - 2 * s + i * 2.4 * s, cy - 2 * s, 0.55 * s)), [c, c, c, c, c], flat(2), { edge: false }));
  p.paint(ell(cx - 4 * s, cy + 1 * s, 2 * s, 1.4 * s, -0.5), R.white, flat(4), { edge: false });
  p.dot(Math.round(cx - 0.5), Math.round(cy - 7 * s), '#ffffff');
}
Object.assign(ICONS, {
  prism_gel(p) { prismBlob(p, 16, 17, 1); spark(p, 24, 7); },
  prism_staff(p) {
    handle(p, 5, 30, 21, 11, 1.6, R.willow);
    wrap(p, 5, 30, 9, 25, 2, R.leather);
    // a claw of willow holding a ball of prism gel
    for (const a of [-0.9, 0, 0.9]) p.paint(seg(21, 11, 21 + Math.cos(a - 0.8) * 6, 11 - Math.sin(a + 0.8) * 6, 0.9), R.willow, bevel(1));
    p.paint(ell(23, 8, 5.2, 5.2), PRISM, sphere(21.5, 6.5, 6, 6, 0.3));
    RAINBOW.forEach((c, i) => p.paint(and(ell(23, 8, 5.2, 5.2), seg(19 + i * 1.6, 12, 22 + i * 1.6, 4, 0.45)), [c, c, c, c, c], flat(2), { edge: false }));
    p.dot(21, 6, '#ffffff').dot(22, 5, '#ffffff');
    spark(p, 28, 3);
  },
  overlord_crown(p) {
    const G = shiny(R.gold);
    const band = poly([[5, 14], [27, 14], [26, 25], [6, 25]]);
    for (const x of [6.5, 11.5, 16, 20.5, 25.5]) p.paint(poly([[x - 2.6, 15], [x, x === 16 ? 4 : 7], [x + 2.6, 15]]), G, (xx) => (xx + 0.5 < x ? 4 : 2));
    p.paint(band, G, (x, y, at) => metal(12, 16, 14, 6)(x, y) + (!at(x, y - 1) ? 0.8 : 0));
    // gel dripping off it, and three gems: fire, water, earth
    for (const [x, l] of [[9, 4], [15, 6], [22, 3]]) p.paint(or(seg(x, 24, x, 24 + l, 1), ell(x, 24 + l, 1.4, 1.4)), PRISM, flat(3), { edge: false });
    for (const [x, c] of [[10, '#ff4a3a'], [16, '#4ab0ff'], [22, '#6ad04a']]) { p.paint(ell(x, 19.5, 2, 2), [c, c, c, c, c], flat(2)); p.dot(x - 1, 19, '#ffffff'); }
  },
  wolf_fang(p) {
    for (const [x, y, s, a] of [[13, 16, 1, 0.25], [21, 19, 0.75, -0.2]]) {
      const tip = [x + Math.sin(a) * 13 * s, y + 12 * s], root = [x, y - 10 * s];
      p.paint(poly([[root[0] - 4 * s, root[1]], [root[0] + 4 * s, root[1]], [root[0] + 3 * s, root[1] + 9 * s], tip, [root[0] - 2.4 * s, root[1] + 9 * s]]), FANG, add(bevel(2), (xx) => (xx < x ? 1 : -0.5)));
      p.paint(rect(Math.round(root[0] - 4 * s), Math.round(root[1] - 2), Math.round(8 * s), 3), R.meat, flat(1));
    }
  },
  alpha_pelt(p) {
    const m = poly([[3, 12], [8, 5], [14, 7], [20, 3], [28, 7], [29, 17], [26, 26], [18, 29], [10, 27], [4, 22]]);
    p.paint(m, ALPHA_FUR, sphere(14, 12, 17, 15));
    p.paint(and(m, ell(9, 12, 7, 7)), ALPHA_FUR, flat(4), { edge: false });   // the white ruff
    for (const [x, y] of [[16, 14], [21, 11], [19, 20], [24, 17], [12, 22]]) p.dot(x, y, ALPHA_FUR[1]);
    p.paint(seg(18, 9, 22, 13, 0.5), R.meat, flat(2), { edge: false });   // an old scar
  },
  alpha_cloak(p) {
    const cape = poly([[11, 4.5], [21, 4.5], [24.6, 8.6], [26.8, 16], [27.8, 27], [4.2, 27], [5.2, 16], [7.4, 8.6]]);
    p.paint(cape, ALPHA_FUR, add(soft(12, 11, 16, 20, 0.4), fold(1.0, 0.85, 0.9)));
    for (let x = 5; x <= 27; x += 2.6) p.paint(poly([[x - 1.3, 26], [x + 1.3, 26], [x, 29.5]]), ALPHA_FUR, flat(1));   // shaggy hem
    p.paint(poly([[8, 2], [24, 2], [25.5, 9], [16, 11], [6.5, 9]]), ALPHA_FUR, (x, y, at) => soft(12, 4, 12, 7, 0.6)(x, y) + 1 + (!at(x, y - 1) ? 1 : 0));
    for (const x of [11, 16, 21]) p.paint(poly([[x - 1.2, 9.5], [x + 1.2, 9.5], [x, 13.5]]), FANG, flat(3));   // a string of fangs
  },
});
Object.assign(UI_ICONS, {
  'tab:beasts'(p) {   // a paw print beside a little slime
    p.paint(ell(11, 20, 6, 5), R.pelt, sphere(9, 18, 7, 6));
    for (const [x, y] of [[5, 13], [9, 10], [14, 10], [17.5, 13.5]]) p.paint(ell(x, y, 2.2, 2.6), R.pelt, sphere(x - 0.6, y - 0.8, 2.6, 2.6));
    p.paint(and(ell(23, 22, 7, 6), rect(0, 0, 32, 27)), R.gel, sphere(21, 19, 8, 7, 0.2));
    p.dot(21, 20, '#04141a').dot(25, 20, '#04141a').dot(20, 18, '#ffffff');
  },
});
