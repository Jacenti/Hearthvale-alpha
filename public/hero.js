// The player hero (sprite overhaul): a shaded, rounded figure drawn at 2 detail pixels per world
// pixel (canvas.hd = true). 32 x 48 detail pixels = 16 x 24 world pixels, facing right (the client
// mirrors it for facing left), feet at the bottom centre.
//   look  : sex, skin, hair style and colour, and tunic (see shared/looks.js)
//   frame : 0 standing, 1 and 2 mid-step
//   gear  : { head, body, legs, cape, weapon, charm } item ids; armour is shaped over the body
//   dye   : a COSMETICS dye id, recolouring the tunic and trousers (or the armour)
// The body is painted from rounded parts (ellipses and tapered capsules) lit from the upper left,
// so shading follows the form; a dark line separates overlapping parts and outlines the figure.
import { COSMETICS, dyeable } from '/shared/game.js';
import { decodeLook, SKINS, HAIR_COLOURS, TUNICS, HAIRSTYLES } from '/shared/looks.js';

export const HERO_W = 16, HERO_H = 24;   // world pixels
const DW = 32, DH = 48;                  // detail pixels

// ---------- colour helpers ----------
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
// A 6-step ramp from three colours (dark, mid, light): [line, dark, low, mid, light, shine]
export function ramp(dark, mid, light) {
  return [mix(dark, '#100808', 0.5), dark, mix(dark, mid, 0.55), mid, light, mix(light, '#ffffff', 0.5)];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LIGHT = (() => { const v = [-0.55, -0.7, 0.62], n = Math.hypot(...v); return v.map((x) => x / n); })();
const OUTLINE = '#160c12';

// ---------- the painter ----------
// Paints parts into a buffer. Each part shades itself from a pseudo-normal; where a part covers an
// earlier one, its rim is drawn in its darkest colour so the two stay apart.
export function painter(DW = 32, DH = 48, mode = {}) {
  const col = new Array(DW * DH).fill(null), part = new Int16Array(DW * DH).fill(-1);
  let n = 0;
  function put(x, y, u, v, nz, edge, R, id, o) {
    if (x < 0 || y < 0 || x >= DW || y >= DH) return;
    if (o.clip && !o.clip(x, y)) return;
    const i = y * DW + x;
    const I = u * LIGHT[0] + v * LIGHT[1] + nz * LIGHT[2];
    let t = (I + 0.3) / 1.25;
    if (o.flat) t = t * 0.5 + 0.3;
    t = Math.max(0, Math.min(1, t + (o.bright || 0)));
    let lvl = Math.floor(1 + t * 3.3 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (o.dither ?? 0.6));
    if (mode.cel) lvl = t < 0.3 ? 2 : t < 0.68 ? 3 : 4;   // flat cel shading: three clean tones
    lvl = Math.max(1, Math.min(4, lvl));
    if (o.metal && I > 0.9) lvl = 5;
    if (edge < 0.8 && part[i] >= 0 && part[i] !== id && !o.noRim) lvl = 0;
    col[i] = R[lvl]; part[i] = id;
  }
  return {
    // an ellipse
    ell(cx, cy, rx, ry, R, o = {}) {
      const id = n++;
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, d = u * u + v * v;
          if (d > 1) continue;
          put(x, y, u, v, Math.sqrt(1 - d), (1 - Math.sqrt(d)) * Math.min(rx, ry), R, id, o);
        }
      }
    },
    // a tapered capsule from (x1, y1) radius r1 to (x2, y2) radius r2
    cap(x1, y1, x2, y2, r1, r2, R, o = {}) {
      const id = n++, dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1, rm = Math.max(r1, r2);
      for (let y = Math.floor(Math.min(y1, y2) - rm - 1); y <= Math.ceil(Math.max(y1, y2) + rm + 1); y++) {
        for (let x = Math.floor(Math.min(x1, x2) - rm - 1); x <= Math.ceil(Math.max(x1, x2) + rm + 1); x++) {
          const px = x + 0.5, py = y + 0.5;
          const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L2));
          const qx = x1 + dx * t, qy = y1 + dy * t, r = r1 + (r2 - r1) * t;
          const ex = px - qx, ey = py - qy, dist = Math.hypot(ex, ey);
          if (dist > r) continue;
          const u = ex / r, v = ey / r;
          put(x, y, u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v)), r - dist, R, id, o);
        }
      }
    },
    // a filled polygon, shaded like a cylinder across each row (cloaks, robes)
    poly(pts, R, o = {}) {
      const id = n++, ys = pts.map((p) => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
        const py = y + 0.5, xs = [];
        for (let k = 0; k < pts.length; k++) {
          const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
          if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(ax + ((py - ay) / (by - ay)) * (bx - ax));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const x0 = xs[k], x1 = xs[k + 1], mid = (x0 + x1) / 2, half = Math.max(0.5, (x1 - x0) / 2);
          for (let x = Math.round(x0); x < Math.round(x1); x++) {
            const u = (x + 0.5 - mid) / half, uu = Math.max(-1, Math.min(1, u));
            put(x, y, uu * 0.8, (o.vy ?? 0.1), Math.sqrt(1 - uu * uu * 0.64), Math.min(x + 0.5 - x0, x1 - x - 0.5), R, id, o);
          }
        }
      }
    },
    px(x, y, c) { if (x >= 0 && y >= 0 && x < DW && y < DH) { col[y * DW + x] = c; part[y * DW + x] = 999; } },
    get(x, y) { return x >= 0 && y >= 0 && x < DW && y < DH ? col[y * DW + x] : null; },
    canvas() {
      const c = document.createElement('canvas'); c.width = DW; c.height = DH; c.hd = true;
      const ctx = c.getContext('2d');
      for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
        let k = col[y * DW + x];
        if (!k) {
          const near = (x > 0 && col[y * DW + x - 1]) || (x < DW - 1 && col[y * DW + x + 1]) || (y > 0 && col[(y - 1) * DW + x]) || (y < DH - 1 && col[(y + 1) * DW + x]);
          if (!near) continue;
          k = OUTLINE;
        }
        ctx.fillStyle = k; ctx.fillRect(x, y, 1, 1);
      }
      return c;
    },
  };
}

// ---------- palettes ----------
export const SKIN = ['#5a2a1e', '#9a5a3e', '#c07a56', '#e2a47a', '#f6c8a0', '#fff0dc'];

// A look number (shared/looks.js) unpacked into colours, a hair style and, for women, their own build
function lookParts(look) {
  const d = decodeLook(look);
  const sk = SKINS[d.skin] || SKINS[1], hc = HAIR_COLOURS[d.hair] || HAIR_COLOURS[0];
  return {
    ...d, fem: d.sex === 1, tc: TUNICS[d.tunic] || TUNICS[0],
    SKIN: d.skin === 1 ? SKIN : ramp(sk.c[0], sk.c[1], sk.c[2]), HAIRR: ramp(hc.c[0], hc.c[1], hc.c[2]),
    H: HAIRSTYLES[d.style] || HAIRSTYLES[0],
  };
}
// The woman's build: narrower shoulders and waist, wider hips, slimmer limbs, a little shorter, bigger eyes
function femBuild(Q) {
  return {
    ...Q, fem: true, headRx: Q.headRx * 0.95, headRy: Q.headRy * 0.97, neck: Q.neck + 0.2, sh: Q.sh * 0.8, chestRy: Q.chestRy * 0.88,
    torso: Q.torso - 0.4, waist: Q.waist * 0.76, hipW: Q.hipW * 0.95, hipX: 2.4, thigh: Q.thigh - 0.3, shin: Q.shin - 0.3,
    limb: Q.limb * 0.84, upper: Q.upper - 0.3, fore: Q.fore - 0.2, eyes: Math.max(3, Q.eyes || 2),
  };
}
const LASH = '#140a08', BLUSH = '#f0807a', IRIS = ['#2a140c', '#6a3a22'];
const lipOf = (SK) => mix(SK[2], '#d0304e', 0.5);
const TROUSERS = ramp('#2e261e', '#4a3e30', '#6a5a46');
const BOOTS = ramp('#24140a', '#3a2414', '#5a3a22');
const BELT = ramp('#2e1c0e', '#5a3a20', '#7a5230');

// Armour tiers: ramp colours (dark, mid, light), trim colour, and what kind of armour it is
const TIERS = {
  copper: { c: ['#6a3216', '#b0602a', '#f0a058'], trim: '#ffd09a', kind: 'plate' },
  frost: { c: ['#34507a', '#6e9cc4', '#c8e8ff'], trim: '#ffffff', kind: 'plate' },
  rimecrest: { c: ['#4a6a94', '#a8d0f0', '#f4fbff'], trim: '#e8b830', kind: 'plate' },
  ember: { c: ['#1e1618', '#3e3236', '#6a5a5c'], trim: '#ff8a2a', glow: '#ffd060', kind: 'plate' },
  wyrmscale: { c: ['#4a120a', '#a02a14', '#e8643a'], trim: '#ffb060', kind: 'plate', horns: true },
  hunter: { c: ['#4a2c16', '#7a5030', '#b0804e'], trim: '#d8b07a', kind: 'leather' },
  nightstalker: { c: ['#16181e', '#30343c', '#5a606a'], trim: '#8a92a0', kind: 'leather' },
  shadowscale: { c: ['#0c2624', '#1e524c', '#3e8c80'], trim: '#7ad0c0', kind: 'leather' },
  drake: { c: ['#3a140a', '#7a3020', '#c8603a'], trim: '#f0a060', kind: 'leather' },
  embercloth: { c: ['#4a0a08', '#9a2018', '#d84a2a'], trim: '#ffb84a', glow: '#ffe08a', kind: 'cloth' },
  overlord: { c: ['#3a1060', '#a050d8', '#e08af0'], trim: '#f6cc3c', glow: '#fff0ff', kind: 'plate' },   // the Overlord's crown
};
const CAPES = { duskfeather_cloak: { c: ['#20142e', '#433058', '#6a5488'], trim: '#a8d0e8' }, alpha_cloak: { c: ['#6a707a', '#9aa0aa', '#cfd4da'], trim: '#f4f6f8' } };
const CHARMS = { charm_root: '#6ad04a', charm_keen: '#6ac8ff', charm_cinder: '#ff8a3a' };
const tierOf = (id) => (id ? id.split('_')[0] : null);
function tierLook(id, dye) {
  const t = TIERS[tierOf(id)];
  if (!t) return null;
  const c = dye && dyeable(id) ? dye : t.c;   // unique drops can't be dyed
  return { ...t, R: ramp(c[0], c[1], c[2]) };
}

// ---------- hair ----------
// One hair style (HAIRSTYLES in shared/looks.js) drawn in any view. Called twice per sprite:
//   'under': before the head (and, from the front, before the body): spikes, long hair, tails behind
//   'over' : after the face: buns, the cap, fringe, side locks, crests, ties and loose strands
// g: { hx, headY, rx, ry, ey, shY, waistY, R (hair ramp), SK (skin ramp), helm, s }. With a helmet on
// (helm) only what hangs below it is drawn.
const RIBBON = ramp('#7a1030', '#d8305a', '#ff8aa8');
function paintHair(P, view, layer, H, g) {
  const { hx, headY, rx, ry, ey, shY, waistY, R, SK, helm } = g, R0 = Math.round;
  const f = view === 'up' ? -1 : 1;   // the back view is the front view mirrored
  const side = view === 'side';
  const inR = (x, y) => R.includes(P.get(x, y));
  const backEnd = H.back ? { nape: headY + ry * 0.75, shoulder: shY + 3, mid: shY + 8, waist: waistY + 1 }[H.back] : null;

  function spike(a, len, w) {
    let ang = a * f;
    if (side) ang = Math.abs(a) < 20 ? 10 : -(25 + Math.abs(a) * 0.75) - (a > 0 ? 9 : 0);   // in profile they sweep back
    const r = (ang * Math.PI) / 180, dx = Math.sin(r), dy = -Math.cos(r);
    const ox = side ? hx - 0.8 : hx, oy = headY - ry * 0.2;
    const bx = ox + dx * rx * 0.55, by = oy + dy * ry * 0.55;
    P.cap(bx, by, bx + dx * (len + rx * 0.5), by + dy * (len + ry * 0.5), w, 0.35, R, { bright: 0.05 });
  }
  // Long hair hanging behind: in profile it falls down the back of the head
  function backMass() {
    const top = headY - ry * 0.6, end = backEnd, N = 6;
    const mx = side ? hx - rx * 0.6 - 0.3 : hx;
    const w0 = side ? rx * 0.55 + 0.6 : rx + 0.8, w1 = side ? rx * 0.55 + 1.4 : rx + (H.back === 'waist' ? 2.8 : H.back === 'mid' ? 2.3 : 1.4);
    const edge = (k, sg) => [mx + sg * (w0 + ((w1 - w0) * k) / N + (H.wave ? Math.sin(k * 1.9) * 0.9 : 0)) - (side ? (k / N) * 1.2 : 0), top + ((end - top) * k) / N];
    const pts = [];
    for (let k = 0; k <= N; k++) pts.push(edge(k, -1));
    const lx = pts[N][0], rxE = edge(N, 1)[0];
    if (H.spiky) for (let j = 1; j < 6; j++) pts.push([lx + ((rxE - lx) * j) / 6, end + (j % 2 ? 1.8 : -1)]);
    else if (side) pts.push([lx + 1, end + 0.7], [rxE - 1, end + 0.7]);
    else pts.push([lx + 1.2, end + 0.8], [mx - 1.2, end + 0.4], [mx, end - 1], [mx + 1.2, end + 0.4], [rxE - 1.2, end + 0.8]);   // the ends part a little
    for (let k = N; k >= 0; k--) pts.push(edge(k, 1));
    P.poly(pts, R, { bright: view === 'down' ? -0.25 : -0.05, noRim: view === 'down' });
    if (view !== 'down') for (const sx of side ? [mx - 1, mx + 1] : [hx - 2, hx + 1, hx + 3]) for (let y = R0(headY + ry * 0.6); y < R0(end); y++) if ((y + sx) % 4 && inR(R0(sx), y)) P.px(R0(sx), y, R[2]);
  }
  // A tail's centre line, or null where this view can't see it
  function tailPath(t) {
    const L = t.len, out = [];
    if (view === 'down') {
      if (t.at === 'sides' || t.at === 'side') for (const sg of t.at === 'side' ? [1] : [-1, 1]) out.push({ under: true, tie: true, p: [[hx + sg * (rx + 0.2), headY - ry * 0.45], [hx + sg * (rx + 2.6), headY + 1], [hx + sg * (rx + 3.2), headY + L * 0.55], [hx + sg * (rx + 2.4), headY + L]] });
      if (t.at === 'top') out.push({ under: true, tie: true, p: [[hx + 0.5, headY - ry - 0.6], [hx + rx + 1.4, headY - ry + 0.8], [hx + rx + 2.6, headY + L * 0.45], [hx + rx + 1.8, headY + L]] });
      if (t.at === 'braid') out.push({ under: false, end: true, p: [[hx + rx - 0.5, headY + 1.5], [hx + rx + 0.3, shY + 1.5], [hx + rx - 0.6, headY + L]] });
    } else if (view === 'up') {
      if (t.at === 'sides' || t.at === 'side') for (const sg of t.at === 'side' ? [-1] : [-1, 1]) out.push({ under: false, tie: true, p: [[hx + sg * (rx + 0.2), headY - ry * 0.45], [hx + sg * (rx + 2.6), headY + 1], [hx + sg * (rx + 3.2), headY + L * 0.55], [hx + sg * (rx + 2.4), headY + L]] });
      if (t.at === 'top') out.push({ under: false, tie: true, p: [[hx, headY - ry * 0.4], [hx + 0.4, headY + 2], [hx + 0.9, headY + L * 0.6], [hx + 0.4, headY + L]] });
      if (t.at === 'nape') out.push({ under: false, tie: true, p: [[hx, headY + ry * 0.35], [hx + 0.3, headY + L * 0.6], [hx, headY + L]] });
    } else {
      if (t.at === 'nape') out.push({ under: true, p: [[hx - rx + 0.3, headY + 1.2], [hx - rx - 1.2, headY + L * 0.6], [hx - rx - 0.8, headY + L]] });
      if (t.at === 'top') out.push({ under: true, tie: true, p: [[hx - rx * 0.4, headY - ry * 0.85], [hx - rx - 2, headY - ry * 0.3], [hx - rx - 3, headY + L * 0.5], [hx - rx - 2.2, headY + L]] });
      if (t.at === 'sides') out.push({ under: true, p: [[hx - 2.6, headY - ry * 0.65], [hx - rx - 2.2, headY + 1], [hx - rx - 3, headY + L * 0.6], [hx - rx - 2.2, headY + L - 0.5]] });
      if (t.at === 'sides' || t.at === 'side') out.push({ under: false, tie: true, p: [[hx - 1, headY - ry * 0.5], [hx - rx - 0.6, headY + 1.5], [hx - rx - 1.4, headY + L * 0.6], [hx - rx - 0.6, headY + L]] });
      if (t.at === 'braid') out.push({ under: false, end: true, p: [[hx + 0.5, headY + 2.5], [hx + 1.8, shY + 2], [hx + 1.6, headY + L]] });
    }
    return out;
  }
  function tail(t, under) {
    for (const T of tailPath(t)) {
      if (T.under !== under) continue;
      const p = T.p, n = p.length - 1, w = (i) => t.w * (1 - 0.55 * (i / n));
      for (let i = 0; i < n; i++) P.cap(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], w(i), w(i + 1), R, { noRim: i > 0, bright: under && view === 'down' ? -0.12 : 0 });
      if (t.kind === 'drill' || t.at === 'braid') {
        // curls: dark rings with a lit edge; a braid: a zigzag of crossing strands
        for (let y = R0(p[0][1] + 2); y < R0(p[n][1]); y += 2) for (let x = 0; x < 32; x++) {
          if (!inR(x, y)) continue;
          if (t.kind === 'drill') { P.px(x, y, R[1]); if (inR(x, y - 1)) P.px(x, y - 1, R[4]); }
          else if ((x + (y >> 1)) % 2) P.px(x, y, R[1]);
        }
      }
      if (T.end) P.ell(p[n][0], p[n][1] - 0.5, 1.1, 0.9, RIBBON);
      T.root = p[0];
    }
  }
  function ties() {
    for (const t of H.tails || []) for (const T of tailPath(t)) {
      if (!T.tie || (view === 'side' && T.under)) continue;
      const [x, y] = T.p[0];
      if (t.at === 'nape' || helm) P.ell(x, y + 0.6, 1.2, 0.9, R, { bright: -0.3 });
      else P.ell(x, y, 1.3, 1.1, RIBBON);
    }
  }
  function bun(b) {
    const o = { bright: 0.05 };
    if (b === 'top') P.ell(side ? hx - 1.2 : hx, headY - ry - 0.9, 2.5, 2.2, R, o);
    if (b === 'sides') { if (side) P.ell(hx - 0.6, headY - ry + 0.2, 2.4, 2.2, R, o); else for (const sg of [-1, 1]) P.ell(hx + sg * (rx - 0.9), headY - ry + 0.3, 2.4, 2.2, R, o); }
    if (b === 'nape' && view !== 'down') P.ell(side ? hx - rx - 0.4 : hx, side ? headY + 1.6 : headY + ry * 0.45, 2.6, 2.3, R, o);
  }
  // A shaved head: stubble over the skin
  function stipple(inside) {
    for (let y = R0(headY - ry - 1); y <= R0(headY + ry); y++) for (let x = R0(hx - rx - 1); x <= R0(hx + rx + 1); x++) {
      const c = P.get(x, y);
      if (c && SK.includes(c) && inside(x + 0.5, y + 0.5)) P.px(x, y, mix(c, R[2], (x + y) % 2 ? 0.3 : 0.55));
    }
  }
  function cap() {
    if (H.cap === 'none') return;
    if (view === 'down') {
      if (H.cap === 'full') P.ell(hx, headY - ry * 0.35, rx + 0.8, ry * 0.78, R, { clip: (x, y) => y + 0.5 < headY - ry * 0.25 || Math.abs(x + 0.5 - hx) > rx - 1.1, bright: 0.05 });
      if (H.cap === 'high') P.ell(hx, headY - ry * 0.45, rx + 0.5, ry * 0.66, R, { clip: (x, y) => y + 0.5 < headY - ry * 0.35 || Math.abs(x + 0.5 - hx) > rx - 0.6, bright: 0.05 });
      if (H.cap === 'shaved') stipple((x, y) => y < headY - ry * 0.3 || (Math.abs(x - hx) > rx - 1.2 && y < headY + 1));
    } else if (view === 'up') {
      if (H.cap === 'full') P.ell(hx, headY - 0.6, rx + 0.8, ry + 0.4, R, { clip: (x, y) => y < headY + ry * 0.55 });
      if (H.cap === 'high') P.ell(hx, headY - 0.8, rx + 0.6, ry + 0.2, R, { clip: (x, y) => y < headY + ry * 0.15 });
      if (H.cap === 'shaved') stipple((x, y) => y < headY + ry * 0.5);
      if (H.cap !== 'shaved') for (let y = R0(headY - ry + 1); y < R0(headY + ry * 0.4); y += 2) if (inR(hx - 2, y)) P.px(hx - 2, y, R[2]);   // strands
    } else {
      if (H.cap === 'full') {
        P.ell(hx - 0.5, headY - ry * 0.3, rx + 0.7, ry * 0.82, R, { clip: (x, y) => y < headY - 1.3 || x < hx - 1.5, bright: 0.05 });
        P.cap(hx - rx + 0.6, headY - 1.5, hx - rx + 0.9, headY + 2.6, 1.9, 1.3, R, { bright: -0.1 });   // the back of the head
      }
      if (H.cap === 'high') P.ell(hx - 0.6, headY - ry * 0.4, rx + 0.5, ry * 0.7, R, { clip: (x, y) => y < headY - ry * 0.25 || x < hx - 1.8, bright: 0.05 });
      if (H.cap === 'shaved') stipple((x, y) => y < headY - 1 || x < hx - 1.5);
    }
  }
  function fringe() {
    const o = { bright: 0.08 };
    if (view === 'down') {
      const top = headY - ry * 0.55;
      if (H.fringe === 'swept') P.poly([[hx - rx - 0.3, top], [hx + rx + 0.3, top], [hx + rx - 0.2, headY - ry * 0.05], [hx + 0.5, ey - 1.4], [hx - rx + 0.4, ey - 0.3]], R, o);
      if (H.fringe === 'blunt') {
        P.poly([[hx - rx - 0.3, top], [hx + rx + 0.3, top], [hx + rx + 0.3, ey - 0.5], [hx - rx - 0.3, ey - 0.5]], R, o);
        for (let x = R0(hx - rx + 1); x < R0(hx + rx - 1); x += 3) if (inR(x, ey - 1)) P.px(x, ey - 1, R[1]);   // the cut ends
      }
      if (H.fringe === 'parted' || H.fringe === 'curtain') for (const sg of [-1, 1]) {
        P.poly([[hx + sg * 0.1, headY - ry * 0.62], [hx + sg * (rx + 0.6), headY - ry * 0.2], [hx + sg * (rx + 0.4), ey + (H.fringe === 'curtain' ? 2.5 : 0.6)], [hx + sg * (rx - 1.2), ey - 0.6], [hx + sg * 1.4, headY - ry * 0.25]], R, { bright: sg < 0 ? 0.1 : -0.02 });
      }
      if (H.fringe === 'spiky') {
        P.poly([[hx - rx - 0.3, top], [hx + rx + 0.3, top], [hx + rx, headY - ry * 0.2], [hx - rx, headY - ry * 0.2]], R, o);
        for (const k of [-2, -1, 0, 1, 2]) P.cap(hx + k * 1.9, headY - ry * 0.35, hx + k * 2.1 + (k === 0 ? 0.4 : 0), ey - (k % 2 ? 1.6 : 0.6), 1.5, 0.3, R, o);
      }
      if (H.fringe === 'cover') P.poly([[hx - rx - 0.3, top], [hx + rx + 0.3, top], [hx + rx + 0.1, headY - ry * 0.1], [hx + 0.6, ey - 1.2], [hx - rx + 0.6, ey + 2.8], [hx - rx - 0.6, ey + 1.6]], R, o);
    } else if (side) {
      const top = headY - ry - 0.1;
      if (H.fringe === 'swept') P.poly([[hx - 1, top], [hx + rx + 1, headY - ry * 0.45], [hx + rx + 0.7, ey - 0.6], [hx + rx - 1.2, headY - 1.2], [hx, headY - 1.4]], R, o);
      if (H.fringe === 'blunt') P.poly([[hx - 1, top], [hx + rx + 0.8, headY - ry * 0.5], [hx + rx + 0.8, ey - 0.5], [hx + 0.5, ey - 0.5], [hx, headY - 1.4]], R, o);
      if (H.fringe === 'parted' || H.fringe === 'curtain') P.poly([[hx, top], [hx + rx + 0.6, headY - ry * 0.4], [hx + rx + 0.7, ey - (H.fringe === 'curtain' ? -1.5 : 0.6)], [hx + rx - 0.8, ey - 1.2], [hx + 0.5, headY - 1.3]], R, o);
      if (H.fringe === 'spiky') {
        P.poly([[hx - 1, top], [hx + rx + 0.6, headY - ry * 0.5], [hx + rx - 0.6, headY - 1.5], [hx, headY - 1.4]], R, o);
        for (const k of [0, 1, 2]) P.cap(hx + k * 1.4, headY - ry * 0.6, hx + rx + 0.8 - k * 0.6, ey - (k === 1 ? 1.5 : 0.5), 1.5, 0.3, R, o);
      }
      if (H.fringe === 'cover') P.poly([[hx - 1, top], [hx + rx + 1, headY - ry * 0.4], [hx + rx + 1, ey + 2.6], [hx + rx - 1.4, ey + 1.5], [hx, headY - 1.2]], R, o);
    }
  }
  function locks() {
    if (view === 'down') for (const sg of [-1, 1]) P.cap(hx + sg * (rx - 0.2), headY - ry * 0.25, hx + sg * (rx + 0.4), ey + H.locks, 1.6, 1, R, { bright: sg > 0 ? -0.1 : 0.05 });
    if (side) P.cap(hx - rx * 0.5, headY - 0.5, hx - rx * 0.4, ey + H.locks, 1.6, 1, R);   // falling over the ear
  }
  function crest() {
    if (side) {
      P.cap(hx + 2.4, headY - ry - 0.6, hx - rx - 0.2, headY - ry * 0.2, 1.6, 1.4, R);
      for (let k = 0; k < 4; k++) P.cap(hx + 2 - k * 2.2, headY - ry - 0.3 + k * 0.6, hx + 1 - k * 2.6, headY - ry - 3.6 + k * 0.9, 1.3, 0.3, R, { bright: 0.05 });
    } else {
      P.cap(hx, headY - ry + 0.8, hx, headY - ry - 3.6, 1.9, 1.2, R, { bright: 0.05 });
      if (view === 'up') P.cap(hx, headY - ry - 2, hx, headY + ry * 0.4, 1.5, 1.2, R);
    }
  }
  function crown() {
    const y0 = R0(headY - ry * 0.5);
    for (let x = 0; x < 32; x++) if (inR(x, y0)) { P.px(x, y0, (x >> 1) % 2 ? R[4] : R[1]); if (inR(x, y0 + 1)) P.px(x, y0 + 1, (x >> 1) % 2 ? R[1] : R[4]); }
  }
  function ahoge() {
    const b = side ? hx - 0.5 : hx, d = side ? 1 : f;
    P.cap(b + 0.4 * d, headY - ry + 0.3, b + d, headY - ry - 3.2, 0.9, 0.5, R, { bright: 0.1 });
    P.cap(b + d, headY - ry - 3.2, b + 2.8 * d, headY - ry - 2.6, 0.5, 0.35, R, { bright: 0.1, noRim: true });
  }

  if (layer === 'under') {
    if (!helm) for (const [a, len, w] of H.spikes || []) spike(a, len, w);
    if (backEnd && (side || (view === 'down' && H.back !== 'nape'))) backMass();
    for (const t of H.tails || []) tail(t, true);
    if (!helm && side && (H.buns || []).includes('sides')) P.ell(hx - 2.6, headY - ry - 0.3, 2.2, 2, R, { bright: -0.15 });   // the far bun
    return;
  }
  if (!helm) for (const b of H.buns || []) bun(b);
  if (view === 'up' && backEnd) backMass();
  if (!helm) {
    cap();
    fringe();
    if (H.locks) locks();
    if (H.crest) crest();
    if (H.crown) crown();
    // anime shine: a lit band across the crown
    if (H.anime && view !== 'up' && H.cap !== 'shaved') { const y = R0(headY - ry * 0.72); for (let x = R0(hx - rx + 2); x <= R0(hx + rx - 2); x++) if (inR(x, y) && (x + y) % 3) P.px(x, y, R[5]); }
  }
  for (const t of H.tails || []) tail(t, false);
  ties();
  if (H.ahoge && !helm) ahoge();
}

// ---------- the hero ----------
// Body builds, in detail pixels. DH is the height (twice the world height); the rest are the
// proportions: head size, neck, shoulder half-width, chest depth, torso length, waist, hip spacing,
// thigh and shin length, limb thickness and arm segment lengths.
export const BUILDS = {
  heroic: { DH: 56, headRx: 4.6, headRy: 5.2, neck: 2.6, sh: 8.4, chestRy: 4.6, torso: 11, waist: 4.6, hipW: 2.7, thigh: 8.4, shin: 8, limb: 1, upper: 6.5, fore: 5.8 },
  brawny: { DH: 54, headRx: 4.8, headRy: 5.3, neck: 2.2, sh: 9.6, chestRy: 5.2, torso: 11, waist: 5.4, hipW: 3, thigh: 7.6, shin: 7.4, limb: 1.25, upper: 6.2, fore: 5.6 },
  lean: { DH: 58, headRx: 4.4, headRy: 5, neck: 2.8, sh: 7.4, chestRy: 4.2, torso: 11.5, waist: 4.2, hipW: 2.5, thigh: 9.2, shin: 8.8, limb: 0.85, upper: 7, fore: 6.2 },
};
export let HERO_BUILD = 'k1';   // the Knight: front-facing, cel shaded, with a cape (chosen 2026-12-16)

const cache = new Map();
// dir: 'down' (front view), 'up' (back view), or 'left' / 'right' (the side view, drawn facing right;
// the client mirrors it for 'left', see viewOf in shared/facing.js). Only front-facing builds turn.
export function heroSprite(look, frame, gear = {}, dye = null, build = HERO_BUILD, dir = 'down') {
  const C = CONCEPTS[build || HERO_BUILD];
  build = build || HERO_BUILD;
  const view = !(C && C.view === 'front') ? 'old' : dir === 'up' ? 'up' : dir === 'left' || dir === 'right' ? 'side' : 'down';
  const key = `${build}|${view}|${look}|${frame}|${gear.head || ''}|${gear.body || ''}|${gear.legs || ''}|${gear.cape || ''}|${gear.charm || ''}|${dye || ''}`;
  if (!cache.has(key)) {
    const img = view === 'old' ? makeHero(BUILDS[build] || C || BUILDS.heroic, look, frame, gear, dye)
      : view === 'up' ? makeBack(C, look, frame, gear, dye)
      : view === 'side' ? makeHero(C, look, frame, gear, dye)
      : makeFront(C, look, frame, gear, dye);
    img.view = view;
    cache.set(key, img);
  }
  return cache.get(key);
}

function makeHero(Q, look, frame, gear, dye) {
  const LK = lookParts(look);
  if (LK.fem) Q = femBuild(Q);
  const DH = Q.DH, P = painter(32, DH, { cel: Q.cel }), cx = 16, L = Q.limb;
  const tc = LK.tc, SKIN = LK.SKIN, H = LK.H;
  const dc = dye && COSMETICS[dye]?.kind === 'dye' ? COSMETICS[dye].col : null;   // [dark, mid, hi]
  let TUNIC = ramp(tc[0], tc[1], tc[2]), PANTS = TROUSERS;
  if (dc) { TUNIC = ramp(dc[0], dc[1], dc[2]); PANTS = ramp(mix(dc[0], '#000000', 0.3), dc[0], dc[1]); }
  const HAIRR = LK.HAIRR;
  const head = tierLook(gear.head, dc), body = tierLook(gear.body, dc), legs = tierLook(gear.legs, dc);
  const cape = CAPES[gear.cape] || (Q.cape ? { c: [mix(tc[0], '#100808', 0.4), tc[0], tc[1]], trim: tc[2] } : null);
  const plate = (g) => !!g && g.kind === 'plate';
  const R0 = Math.round;

  // Walking: legs and arms swing in opposite directions; the upper body bobs
  const s = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const bob = frame ? -0.5 : 0;
  const footY = DH - 2.6, ankleY = DH - 4.8, kneeY = ankleY - Q.shin, hipY = kneeY - Q.thigh;
  const waistY = hipY - 2.6 + bob, shY = waistY - Q.torso, chestY = shY + Q.chestRy * 0.95;
  const headY = shY - Q.neck - Q.headRy + 1.4, hx = cx + 1;
  // The front-facing builds turn into a true profile here: the chest seen edge-on (narrower), the far arm
  // hidden behind the body except as it swings, the near arm hanging over the middle of the body.
  const prof = Q.view === 'front', SH = prof ? Q.sh * 0.62 : Q.sh;

  // 1. A cloak behind everything, swaying as they walk
  if (cape) {
    const CR = ramp(cape.c[0], cape.c[1], cape.c[2]), sw = s * 1.3;
    P.poly([[cx - Q.sh * 0.7, shY + 1], [cx + 1.5, shY + 1], [cx - 1, waistY], [cx - 2 + sw, footY + 0.5], [cx - Q.sh - 3 + sw, footY], [cx - Q.sh * 0.9, waistY]], CR, { noRim: true });
    for (let x = R0(cx - Q.sh - 2 + sw); x < R0(cx - 2 + sw); x += 2) P.px(x, R0(footY), cape.trim);
  }

  // Arms: shoulder, elbow, wrist; swing with the step
  const arm = (side, bright) => {
    const sx = prof ? cx + side * 0.6 : cx + side * Q.sh * 0.8, sy = shY + 2.2;
    const sw = (side < 0 ? s : -s) * (prof ? 1.6 : 1);
    const ex = sx + (prof ? 0 : side * 0.5) + sw * 0.9, ey = sy + Q.upper;
    const wx = ex + sw * 1.4 + side * 0.2, wy = ey + Q.fore;
    const sleeve = body ? body.R : TUNIC;
    P.cap(sx, sy, ex, ey, 2.7 * L, 2.2 * L, sleeve, { bright, metal: plate(body) });
    const fore = body && body.kind !== 'leather' ? body.R : SKIN;
    P.cap(ex, ey, wx, wy, 2.2 * L, 1.8 * L, fore, { bright, metal: plate(body) });
    if (body && body.kind === 'leather') { P.cap(ex + sw * 0.4, ey + Q.fore * 0.35, wx, wy - 0.6, 2.1 * L, 1.9 * L, body.R, { bright }); }
    if (body && body.kind === 'cloth') for (let x = R0(wx - 2); x <= R0(wx + 2); x++) if (P.get(x, R0(wy - 0.5))) P.px(x, R0(wy - 0.5), body.trim);
    P.ell(wx + side * 0.1, wy + 1.4, 1.8 * L, 2 * L, SKIN, { bright });   // hand
    return { x: wx + side * 0.1, y: wy + 1.4 };
  };

  // 2. The back arm, behind the body
  arm(-1, -0.14);

  // 3. Legs: the back one first
  const LEGR = legs && legs.kind !== 'cloth' ? legs.R : PANTS;
  const leg = (hx0, step, bright) => {
    const kx = hx0 + step * 1.3, ax = hx0 + step * 2.8 - 0.2;
    P.cap(hx0, hipY, kx, kneeY, 3.1 * L, 2.5 * L, LEGR, { bright, metal: plate(legs) });
    P.cap(kx, kneeY, ax, ankleY, 2.5 * L, 1.9 * L, LEGR, { bright, metal: plate(legs) });
    if (plate(legs)) P.ell(kx + 0.5, kneeY, 2 * L, 1.8, legs.R, { metal: true, bright });   // knee cop
    P.cap(kx + (ax - kx) * 0.5, kneeY + Q.shin * 0.5, ax, ankleY + 0.6, 2.5 * L, 2.2 * L, BOOTS, { bright });   // boot shaft
    P.ell(ax + 1.5, footY, 3.3 * L, 1.9, BOOTS, { bright });   // foot
  };
  leg(cx - Q.hipW + 0.4, -s, -0.16);
  leg(cx + Q.hipW + 0.4, s, 0);

  // A long coat: tails from the waist to the knees, swinging as they walk
  if (Q.coat && !(body && body.kind !== 'leather') && !(legs && legs.kind === 'cloth')) {
    const CR = body ? body.R : ramp(mix(tc[0], '#1a1010', 0.35), tc[0], tc[1]);
    P.poly([[cx - Q.waist - 1, waistY], [cx + Q.waist + 1.5, waistY], [cx + Q.waist + 2.5 - s, kneeY + 2], [cx + 1, kneeY + 1], [cx - Q.waist - 4 - s * 0.8, kneeY + 3]], CR, { noRim: true });
  }
  // A robe falls over the legs to the ankles
  if (legs && legs.kind === 'cloth') {
    P.poly([[cx - Q.waist - 1, waistY + 1], [cx + Q.waist + 1, waistY + 1], [cx + Q.waist + 4 + s * 0.6, ankleY - 0.4], [cx - Q.waist - 4 + s * 0.6, ankleY - 0.4]], legs.R, { noRim: true });
    for (let x = 4; x <= 28; x++) if (P.get(x, R0(ankleY - 1))) P.px(x, R0(ankleY - 1), legs.trim);   // glowing hem
  }

  // 4. Hips and torso: a broad chest tapering to a narrow waist (for her: curved hips and a bust)
  if (Q.fem) P.ell(cx - 0.8, hipY - 0.6 + bob, Q.waist + Q.hipX, 3.3, legs && legs.kind !== 'cloth' ? LEGR : PANTS);
  else P.ell(cx, hipY - 0.8 + bob, Q.waist + 0.9, 2.8, legs && legs.kind !== 'cloth' ? LEGR : PANTS);
  const torsoR = body ? body.R : TUNIC;
  P.cap(cx, chestY + 1.5, cx + 0.2, waistY + 0.6, SH * 0.7, prof ? Math.min(Q.waist, SH * 0.75) : Q.waist, torsoR, { metal: plate(body) });
  P.ell(cx, chestY, SH, Q.chestRy, torsoR, { metal: plate(body) });
  if (Q.fem) {
    P.ell(cx + SH * (prof ? 0.75 : 0.55), chestY + 1.4, 2.5, 2.2, torsoR, { metal: plate(body) });   // bust
    if (!plate(body) && !(legs && legs.kind === 'cloth')) {   // the tunic flares into a short skirt
      const SR = body ? body.R : TUNIC;
      P.poly([[cx - Q.waist - 0.8, waistY + 1], [cx + Q.waist + 0.8, waistY + 1], [cx + Q.waist + 2.6 - s * 0.4, hipY + 3.6], [cx - Q.waist - 3.6 - s * 0.4, hipY + 3.6]], SR, { noRim: true });
      for (let x = 2; x < 30; x++) if (SR.includes(P.get(x, R0(hipY + 3)))) P.px(x, R0(hipY + 3), SR[4]);
    }
  }
  // Muscle and cloth definition: a shadow under the chest and down the middle
  const pecY = R0(chestY + Q.chestRy * 0.62);
  if (!Q.fem && (!body || body.kind !== 'cloth')) for (let x = R0(cx - SH * 0.55); x <= R0(cx + SH * 0.75); x++) if (P.get(x, pecY) && x !== R0(cx + 1)) P.px(x, pecY, torsoR[2]);
  // Belt and buckle
  for (let x = 2; x < 30; x++) for (const y of [R0(waistY), R0(waistY + 1)]) if (P.get(x, y) && Math.abs(x - cx) <= Q.waist + 1) P.px(x, y, y === R0(waistY) ? BELT[3] : BELT[2]);
  P.px(cx + 2, R0(waistY), '#ffd84a'); P.px(cx + 2, R0(waistY + 1), '#c8a02a');
  // Armour details
  if (body && body.kind === 'plate') {
    for (let y = R0(shY + 1); y <= R0(chestY + 2); y++) if (P.get(cx + 1, y)) P.px(cx + 1, y, body.R[1]);   // centre ridge
    // Overlapping lames over the belly, each with a lit top edge
    for (let y = R0(chestY + Q.chestRy * 0.75); y < R0(waistY - 0.5); y += 2) for (let x = 2; x < 30; x++) {
      if (!P.get(x, y) || !body.R.includes(P.get(x, y))) continue;
      P.px(x, y, body.R[1]); if (P.get(x, y + 1) && body.R.includes(P.get(x, y + 1)) && x > cx - 2) P.px(x, y + 1, body.R[4]);
    }
    // Faulds: a plated skirt from the belt over the hips
    const fb = waistY + 1.6, fe = hipY + 3.6 + bob;
    P.poly([[cx - Q.waist - 1.4, fb], [cx + Q.waist + 1.4, fb], [cx + Q.waist + 2.4, fe], [cx - Q.waist - 2.4, fe]], body.R, { metal: true });
    for (let y = R0(fb) + 2; y < R0(fe); y += 2) for (let x = 2; x < 30; x++) if (P.get(x, y) && body.R.includes(P.get(x, y))) P.px(x, y, body.R[1]);
    for (let y = R0(fb); y <= R0(fe); y++) if (P.get(cx + 1, y)) P.px(cx + 1, y, body.R[0]);
    if (body.glow) { P.px(cx - 1, R0(chestY), body.trim); P.px(cx + 3, R0(chestY), body.trim); P.px(cx + 1, R0(chestY + 3), body.glow); }
  } else if (body && body.kind === 'leather') {
    for (let y = R0(shY + 1); y <= R0(waistY - 2); y += 2) P.px(cx + 2, y, body.trim);                         // laces
    for (let x = R0(cx - Q.waist); x <= R0(cx + Q.waist); x += 2) if (P.get(x, R0(waistY - 1))) P.px(x, R0(waistY - 1), body.R[1]);
  } else if (body && body.kind === 'cloth') {
    for (let y = R0(shY); y <= R0(waistY); y++) if (P.get(cx + 2, y)) P.px(cx + 2, y, body.trim);
  } else {
    for (let y = R0(shY); y <= R0(shY + 3); y++) P.px(cx + 2, y, TUNIC[1]);                                     // collar opening
  }
  if (gear.charm && CHARMS[gear.charm]) { P.px(cx + 2, R0(shY + 2), '#f0e0a0'); P.px(cx + 2, R0(shY + 3), CHARMS[gear.charm]); P.px(cx + 3, R0(shY + 3), '#ffffff'); }

  // 5. The back shoulder (a pauldron in plate)
  if (prof) { /* the far shoulder is hidden behind the near one */ }
  else if (plate(body)) P.ell(cx - Q.sh * 0.78, shY + 1.4, 3.8 * L, 3.2, body.R, { metal: true, bright: -0.1 });
  else P.ell(cx - Q.sh * 0.78, shY + 1.8, 3 * L, 2.8, torsoR, { bright: -0.1 });

  // 6. Neck and head (long hair and tails behind it first)
  const ey = R0(headY + 0.6);
  const hairG = { hx, headY, rx: Q.headRx, ry: Q.headRy, ey, shY, waistY, R: HAIRR, SK: SKIN, helm: !!head };
  if (!(head && head.kind !== 'plate')) paintHair(P, 'side', 'under', H, hairG);
  P.cap(cx + 0.6, shY - Q.neck + 0.4, cx + 0.4, shY + 1.2, 2.1 * L, 2.5 * L, SKIN, { bright: -0.18 });
  if (plate(body)) P.ell(cx + 0.6, shY + 0.4, 3.6, 2, body.R, { metal: true });            // gorget
  else if (body && body.kind === 'leather') P.ell(cx + 0.4, shY + 0.8, Q.sh * 0.62, 2.1, body.R, { bright: 0.05 });   // collar
  P.ell(hx, headY, Q.headRx, Q.headRy, SKIN);
  P.ell(hx - Q.headRx * 0.55, headY + 1, 1.1, 1.5, SKIN, { bright: -0.22 });   // ear
  const e1 = R0(hx + Q.headRx * 0.15), e2 = R0(hx + Q.headRx * 0.75), edge = R0(hx + Q.headRx);
  // A true profile: one eye near the front of the face, a one-pixel nose right on the face's edge,
  // and the mouth inside the head, so nothing juts out past the cheek and chin.
  const faceX = (y) => { for (let x = R0(hx + Q.headRx) + 1; x > hx; x--) if (P.get(x, y)) return x; return -1; };
  const ex = faceX(ey) - 1;
  if (!(head && head.kind !== 'plate')) {
    P.px(ex, ey, '#2a1610'); P.px(ex, ey + 1, '#140a08'); P.px(ex - 1, ey + 1, '#fff6ea');
    const nx = faceX(ey + 2);
    if (nx > 0) P.px(nx + 1, ey + 2, SKIN[3]);                                                     // nose
    const mx = faceX(ey + 3);
    if (mx > R0(hx + Q.headRx * 0.4)) P.px(mx - 1, ey + 3, Q.fem ? lipOf(SKIN) : SKIN[1]);                                // mouth
    if (Q.fem) { P.px(ex, ey - 1, LASH); P.px(ex + 1, ey - 1, LASH); P.px(ex - 1, ey + 2, BLUSH); }   // lashes, blush
  }
  if (!(head && head.kind !== 'plate')) paintHair(P, 'side', 'over', H, hairG);

  if (!head) {
    if (!Q.fem) { P.px(ex - 1, ey - 1, HAIRR[1]); P.px(ex, ey - 1, HAIRR[1]); }   // brow
  } else if (head.kind === 'plate') {
    // A helmet over the crown and cheeks, open at the face, with a nose guard
    P.ell(hx - 0.3, headY - 0.6, Q.headRx + 1, Q.headRy + 0.7, head.R, { metal: true, clip: (x, y) => !(x >= e1 - 1 && y >= ey - 1 && y <= ey + 6) });
    for (let y = ey - 1; y <= ey + 2; y++) P.px(edge, y, head.R[2]);
    for (let x = 2; x < 30; x++) if (P.get(x, ey - 2) && head.R.includes(P.get(x, ey - 2))) P.px(x, ey - 2, head.R[1]);   // brow band
    if (tierOf(gear.head) === 'rimecrest') for (let x = R0(hx - Q.headRx); x <= R0(hx + Q.headRx - 1); x++) { const y = R0(headY - Q.headRy - 1.2 + Math.abs(x - hx) * 0.25); P.px(x, y, head.trim); P.px(x, y - 1, mix(head.trim, '#ffffff', 0.4)); }
    else { P.px(R0(hx - 0.3), R0(headY - Q.headRy - 1.2), head.R[4]); P.px(R0(hx + 0.7), R0(headY - Q.headRy - 1.2), head.R[3]); }
    if (head.horns) { const HR = ramp('#5a4a3a', '#c8b08a', '#fff0c8'); P.cap(hx - 3.5, headY - 3.6, hx - 6, headY - 8, 1.3, 0.5, HR); P.cap(hx + 2.4, headY - 4.2, hx + 4.4, headY - 8.4, 1.2, 0.5, HR); }
    if (head.glow) P.px(R0(hx - Q.headRx + 1), R0(headY), head.glow);
  } else {
    // A hood over the head, its cowl falling behind the neck, the face in shadow
    const fx = hx + Q.headRx * 0.62, fy = headY + 1.4;
    P.ell(hx - 0.5, headY + 0.1, Q.headRx + 1.5, Q.headRy + 1.2, head.R, { clip: (x, y) => !((x + 0.5 - fx) ** 2 / 9 + (y + 0.5 - fy) ** 2 / 14 < 1) });
    P.cap(hx - Q.headRx + 0.4, headY - 0.5, hx - Q.headRx - 2, headY + 5.5, 2.2, 1.1, head.R, { bright: -0.12 });
    for (let y = R0(headY - 3); y <= R0(headY + 6); y++) for (let x = e1 - 1; x <= edge + 1; x++) {
      const c = P.get(x, y);
      if (c && !head.R.includes(c)) P.px(x, y, mix(c, '#140a0a', 0.62));
    }
    P.px(e1, ey, '#f0e6c0'); P.px(e2, ey, '#f0e6c0');
    if (head.glow) P.px(R0(hx - 1), R0(headY + Q.headRy + 1), head.trim);
  }

  // A scarf wound at the throat, its tail streaming back
  if (Q.scarf && !(head && head.kind !== 'plate')) {
    const SC = ramp('#5a1410', '#b02a1e', '#f06a3a');
    P.cap(cx - 2.5, shY + 0.2, cx + 3.2, shY + 0.6, 2.2, 2, SC);
    P.cap(cx - 2.8, shY + 0.8, cx - 8 - s, shY + 4.5 + Math.abs(s), 1.8, 1.1, SC, { bright: -0.1 });
  }
  // 7. The front shoulder and arm, over the body
  const fsx = prof ? cx + 0.6 : cx + Q.sh * 0.78;
  if (plate(body)) P.ell(fsx, shY + 1.4, 3.9 * L, 3.3, body.R, { metal: true });
  else P.ell(prof ? fsx : cx + Q.sh * 0.76, shY + 1.8, 3 * L, 2.8, torsoR);
  const fh = arm(1, 0);

  const c = P.canvas();
  c.hand = { x: fh.x / 2 - 8, y: fh.y / 2 - DH / 2 };   // front hand, world px from the feet (facing right)
  c.top = DH / 2;                                         // height in world px
  return c;
}

// Her torso seen from the front (bust and skirt) or from behind (skirt only)
function femFront(P, Q, o, back = false) {
  const { cx, chestY, waistY, hipY, s, torsoR, body, legs, TUNIC, plate } = o, R0 = Math.round;
  if (!back) {
    const by = chestY + 1.8;
    for (const sg of [-1, 1]) P.ell(cx - 0.5 + sg * 2.3, by, 2.5, 2.3, torsoR, { metal: plate(body), bright: sg < 0 ? 0.08 : -0.06 });
    for (let x = R0(cx - 5); x <= R0(cx + 4); x++) { const y = R0(by + 2.3); if (torsoR.includes(P.get(x, y))) P.px(x, y, torsoR[1]); }   // the shadow under the bust
    if (!body) for (let k = 0; k < 3; k++) for (let x = cx - 2 + k; x <= cx + 1 - k; x++) P.px(x, R0(o.shY) + k, o.SKIN[3]);   // a V neckline
  }
  if (!plate(body) && !(legs && legs.kind === 'cloth')) {
    const SR = body ? body.R : TUNIC, y = R0(hipY + 3);
    P.poly([[cx - Q.waist - 0.6, waistY + 1], [cx + Q.waist + 0.6, waistY + 1], [cx + Q.waist + Q.hipX + 1.8 - s * 0.3, hipY + 3.6], [cx - Q.waist - Q.hipX - 1.8 - s * 0.3, hipY + 3.6]], SR, { noRim: true });
    for (let x = 2; x < 30; x++) if (SR.includes(P.get(x, y))) P.px(x, y, SR[4]);   // a lit hem
  }
}

// ---------- front view ----------
// A hero facing the viewer (the client still mirrors it to face left or right). Used by the
// front-facing concepts; same gear, colours and painter as the side view.
function makeFront(Q, look, frame, gear, dye) {
  const LK = lookParts(look);
  if (LK.fem) Q = femBuild(Q);
  const DH = Q.DH, P = painter(32, DH, { cel: Q.cel }), cx = 16, L = Q.limb, R0 = Math.round;
  const tc = LK.tc, SKIN = LK.SKIN, H = LK.H;
  const dc = dye && COSMETICS[dye]?.kind === 'dye' ? COSMETICS[dye].col : null;
  let TUNIC = ramp(tc[0], tc[1], tc[2]), PANTS = TROUSERS;
  if (dc) { TUNIC = ramp(dc[0], dc[1], dc[2]); PANTS = ramp(mix(dc[0], '#000000', 0.3), dc[0], dc[1]); }
  const HAIRR = LK.HAIRR;
  const head = tierLook(gear.head, dc), body = tierLook(gear.body, dc), legs = tierLook(gear.legs, dc);
  const cape = CAPES[gear.cape] || (Q.cape ? { c: [mix(tc[0], '#100808', 0.4), tc[0], tc[1]], trim: tc[2] } : null);
  const plate = (g) => !!g && g.kind === 'plate';
  const s = frame === 1 ? 1 : frame === 2 ? -1 : 0, bob = frame ? -0.5 : 0;
  const footY = DH - 2.4, ankleY = DH - 4.4, kneeY = ankleY - Q.shin, hipY = kneeY - Q.thigh;
  const waistY = hipY - 2.4 + bob, shY = waistY - Q.torso, chestY = shY + Q.chestRy * 0.95;
  const headY = shY - Q.neck - Q.headRy + 1.4;

  // Cape behind, showing past the arms and below the coat
  if (cape) {
    const CR = ramp(cape.c[0], cape.c[1], cape.c[2]);
    const ce = Q.shortCape ? hipY + 2 : footY - 1;
    P.poly([[cx - Q.sh - 0.5, shY + 1], [cx + Q.sh + 0.5, shY + 1], [cx + Q.sh + (Q.shortCape ? 2 : 3) - s, ce], [cx - Q.sh - (Q.shortCape ? 2 : 3) - s, ce]], CR, { noRim: true, bright: -0.2 });
  }
  // Legs: one lifts as it steps
  const LEGR = legs && legs.kind !== 'cloth' ? legs.R : PANTS;
  const leg = (side, lift) => {
    const hx = cx + side * Q.hipW, ax = hx + side * 0.4, ay = ankleY - lift, ky = kneeY - lift * 0.6;
    P.cap(hx, hipY, hx + side * 0.2, ky, 3 * L, 2.6 * L, LEGR, { metal: plate(legs), bright: side < 0 ? 0.05 : -0.08 });
    P.cap(hx + side * 0.2, ky, ax, ay, 2.5 * L, 2 * L, LEGR, { metal: plate(legs) });
    if (plate(legs)) P.ell(hx + side * 0.2, ky, 2.1 * L, 1.8, legs.R, { metal: true });
    P.cap(hx + side * 0.25, ky + Q.shin * 0.45, ax, ay + 0.5, 2.6 * L, 2.4 * L, BOOTS);
    P.ell(ax, footY - lift, 2.8 * L, 2, BOOTS);
  };
  leg(-1, s > 0 ? 1.2 : 0); leg(1, s < 0 ? 1.2 : 0);
  if (legs && legs.kind === 'cloth') {
    P.poly([[cx - Q.waist - 1, waistY + 1], [cx + Q.waist + 1, waistY + 1], [cx + Q.waist + 3.5, ankleY - 0.5], [cx - Q.waist - 3.5, ankleY - 0.5]], legs.R, { noRim: true });
    for (let x = 2; x < 30; x++) if (P.get(x, R0(ankleY - 1))) P.px(x, R0(ankleY - 1), legs.trim);
  }
  // Long hair, spikes and tails hang behind the body
  const ey = R0(headY + Q.headRy * 0.12);
  const hairG = { hx: cx, headY, rx: Q.headRx, ry: Q.headRy, ey, shY, waistY, R: HAIRR, SK: SKIN, helm: !!head };
  if (!(head && head.kind !== 'plate')) paintHair(P, 'down', 'under', H, hairG);
  // Torso (for her: curved hips, a bust and a flared tunic)
  P.ell(cx, hipY - 0.8 + bob, Q.waist + 1 + (Q.hipX || 0), Q.fem ? 3.2 : 2.6, legs && legs.kind !== 'cloth' ? LEGR : PANTS);
  const torsoR = body ? body.R : TUNIC;
  P.cap(cx, chestY + 1.5, cx, waistY + 0.5, Q.sh * 0.72, Q.waist, torsoR, { metal: plate(body) });
  P.ell(cx, chestY, Q.sh, Q.chestRy, torsoR, { metal: plate(body) });
  if (Q.fem) femFront(P, Q, { cx, chestY, waistY, hipY, s, torsoR, body, legs, TUNIC, plate, shY, SKIN });
  for (let x = 2; x < 30; x++) for (const y of [R0(waistY), R0(waistY + 1)]) if (P.get(x, y) && Math.abs(x + 0.5 - cx) <= Q.waist + 1) P.px(x, y, y === R0(waistY) ? BELT[3] : BELT[2]);
  P.px(cx - 1, R0(waistY), '#ffd84a'); P.px(cx, R0(waistY), '#ffd84a'); P.px(cx - 1, R0(waistY + 1), '#c8a02a'); P.px(cx, R0(waistY + 1), '#c8a02a');
  if (plate(body)) {
    for (let y = R0(shY + 1); y <= R0(chestY + 2); y++) if (P.get(cx, y)) P.px(cx, y, body.R[1]);
    for (let y = R0(chestY + Q.chestRy * 0.75); y < R0(waistY - 0.5); y += 2) for (let x = 2; x < 30; x++) if (P.get(x, y) && body.R.includes(P.get(x, y))) P.px(x, y, body.R[1]);
    const fb = waistY + 1.6, fe = hipY + 3.4 + bob;
    P.poly([[cx - Q.waist - 1.4, fb], [cx + Q.waist + 1.4, fb], [cx + Q.waist + 2.4, fe], [cx - Q.waist - 2.4, fe]], body.R, { metal: true });
    for (let y = R0(fb) + 2; y < R0(fe); y += 2) for (let x = 2; x < 30; x++) if (P.get(x, y) && body.R.includes(P.get(x, y))) P.px(x, y, body.R[1]);
    if (body.glow) { P.px(cx - 3, R0(chestY), body.trim); P.px(cx + 2, R0(chestY), body.trim); P.px(cx, R0(chestY + 3), body.glow); }
  } else if (body && body.kind === 'leather') {
    for (let y = R0(shY + 1); y <= R0(waistY - 2); y += 2) { P.px(cx - 1, y, body.trim); P.px(cx, y + 1, body.trim); }
  } else if (body && body.kind === 'cloth') {
    for (let y = R0(shY); y <= R0(waistY); y++) { P.px(cx - 1, y, body.trim); }
  } else {
    if (!Q.fem) { P.px(cx - 1, R0(shY + 1), TUNIC[1]); P.px(cx, R0(shY + 1), TUNIC[1]); P.px(cx - 1, R0(shY + 2), TUNIC[1]); }   // collar
    const pecY = R0(chestY + Q.chestRy * 0.6);
    if (!Q.fem) for (let x = R0(cx - Q.sh * 0.6); x < R0(cx + Q.sh * 0.6); x++) if (P.get(x, pecY) && x !== cx - 1 && x !== cx) P.px(x, pecY, TUNIC[2]);
  }
  if (gear.charm && CHARMS[gear.charm]) { P.px(cx - 1, R0(shY + 2), CHARMS[gear.charm]); P.px(cx, R0(shY + 2), '#ffffff'); }
  // An open coat: tails from the belt to the knees on both sides
  if (Q.coat && !(body && body.kind !== 'leather') && !(legs && legs.kind === 'cloth')) {
    const CR = body ? body.R : ramp(mix(tc[0], '#1a1010', 0.4), mix(tc[0], tc[1], 0.4), tc[1]);
    P.poly([[cx - Q.waist - 1, waistY + 1.6], [cx - 0.8, waistY + 1.6], [cx - 1.4 - s * 0.4, kneeY + 1.5], [cx - Q.waist - 3.2 - s * 0.4, kneeY + 2.5]], CR, { noRim: true });
    P.poly([[cx + 0.8, waistY + 1.6], [cx + Q.waist + 1, waistY + 1.6], [cx + Q.waist + 3.2 + s * 0.4, kneeY + 2.5], [cx + 1.4 + s * 0.4, kneeY + 1.5]], CR, { noRim: true, bright: -0.1 });
  }
  // Arms swing opposite the legs
  const arm = (side, swing) => {
    const sx = cx + side * (Q.sh - 0.6), sy = shY + 2;
    const ex = sx + side * 1.1, ey = sy + Q.upper - swing * 0.6, wx = ex + side * 0.2, wy = ey + Q.fore - swing * 1.2;
    if (plate(body)) P.ell(sx, sy - 0.4, 3.6 * L, 3.1, body.R, { metal: true });
    else if (Q.pads && !body) P.ell(sx, sy - 0.4, 3.4 * L, 2.8, ramp('#3a2414', '#6a4628', '#9a6a3e'));
    else P.ell(sx, sy, 2.8 * L, 2.6, torsoR);
    P.cap(sx, sy, ex, ey, 2.5 * L, 2.1 * L, body ? body.R : TUNIC, { metal: plate(body) });
    P.cap(ex, ey, wx, wy, 2.1 * L, 1.8 * L, body && body.kind !== 'leather' ? body.R : SKIN, { metal: plate(body) });
    if (body && body.kind === 'leather') P.cap(ex, ey + 1.5, wx, wy - 0.4, 2 * L, 1.9 * L, body.R);
    P.ell(wx, wy + 1.4, 1.8 * L, 2 * L, SKIN);
    return { x: wx, y: wy + 1.4 };
  };
  const fh = arm(-1, s); arm(1, -s);   // the weapon hand is the hero's right: screen left from the front
  // Neck and head
  if (plate(body)) P.ell(cx, shY + 0.3, 3.6, 1.8, body.R, { metal: true });
  else if (Q.scarf && !(head && head.kind !== 'plate')) { const SC = ramp('#5a1410', '#b02a1e', '#f06a3a'); P.cap(cx - 3.5, shY + 0.4, cx + 3.5, shY + 0.4, 2.2, 2.2, SC); P.cap(cx + 2, shY + 1, cx + 3.5 + s, shY + 6, 1.6, 1.1, SC); }
  else P.cap(cx, shY - Q.neck + 0.4, cx, shY + 1, 2.2 * L, 2.4 * L, SKIN, { bright: -0.15 });
  const hx = cx;
  P.ell(hx, headY, Q.headRx, Q.headRy, SKIN);
  P.ell(hx - Q.headRx + 0.3, headY + 1, 1.1, 1.5, SKIN, { bright: -0.1 }); P.ell(hx + Q.headRx - 0.3, headY + 1, 1.1, 1.5, SKIN, { bright: -0.25 });
  const eo = Math.max(2, R0(Q.headRx * 0.42)), eh = Q.eyes || 2;
  const face = !(head && head.kind !== 'plate');
  if (face) {
    if (Q.fem) for (const [ex, sg] of [[hx - eo - 1, -1], [hx + eo, 1]]) {
      // her eyes: a dark upper lid with a flick at the corner, a brown iris, a shine
      const ox = sg < 0 ? ex : ex + 1, ix = sg < 0 ? ex + 1 : ex;
      P.px(ex, ey, LASH); P.px(ex + 1, ey, LASH); P.px(ox + sg, ey - 1, LASH);
      P.px(ox, ey + 1, '#fff6ea'); P.px(ix, ey + 1, IRIS[1]); P.px(ox, ey + 2, IRIS[0]); P.px(ix, ey + 2, IRIS[0]);
    }
    else for (const ex of [hx - eo - 1, hx + eo]) {
      for (let k = 0; k < eh; k++) P.px(ex, ey + k, k === 0 && eh > 2 ? '#3a2418' : '#140a08');
      if (eh > 2) { P.px(ex, ey, '#ffffff'); P.px(ex + 1, ey + 1, '#2a1610'); for (let k = 1; k < eh; k++) P.px(ex + 1, ey + k, '#140a08'); P.px(ex, ey, '#fff6ea'); }
      else P.px(ex, ey, '#3a2418');
    }
    if (Q.blush) { P.px(hx - eo - 2, ey + eh + 1, '#f08a7a'); P.px(hx + eo + 1, ey + eh + 1, '#f08a7a'); }
    if (Q.fem) {
      P.px(hx - eo - 2, ey + eh, BLUSH); P.px(hx + eo + 2, ey + eh, BLUSH);       // blush
      P.px(hx, ey + eh, SKIN[2]);                                              // nose
      P.px(hx - 1, ey + eh + 2, lipOf(SKIN)); P.px(hx, ey + eh + 2, lipOf(SKIN));   // lips
    } else {
      P.px(hx, ey + eh + 1, SKIN[2]);                                            // nose
      P.px(hx - 1, ey + eh + 3, SKIN[1]); P.px(hx, ey + eh + 3, SKIN[1]);       // mouth
    }
  }
  if (face) paintHair(P, 'down', 'over', H, hairG);
  if (!head) {
    if (face && !Q.fem && H.fringe !== 'blunt') { P.px(hx - eo - 1, ey - 1, HAIRR[1]); P.px(hx + eo, ey - 1, HAIRR[1]); }
    if (Q.headband) { const by = R0(headY - Q.headRy * 0.32); for (let x = 0; x < 32; x++) if (P.get(x, by) && Math.abs(x + 0.5 - hx) <= Q.headRx + 0.8) { P.px(x, by, '#c8302a'); P.px(x, by + 1, '#8a1a18'); } P.cap(hx - Q.headRx, by + 0.5, hx - Q.headRx - 2.5 - s, by + 4, 1, 0.6, ramp('#5a1410', '#b02a1e', '#f06a3a')); }
  } else if (head.kind === 'plate') {
    P.ell(hx, headY - 0.5, Q.headRx + 1, Q.headRy + 0.8, head.R, { metal: true, clip: (x, y) => !(y >= ey - 1 && y <= ey + eh + 4 && Math.abs(x + 0.5 - hx) <= eo + 2) });
    for (let y = ey - 1; y <= ey + eh + 2; y++) { P.px(hx - 1, y, head.R[2]); P.px(hx, y, head.R[3]); }   // nasal
    if (tierOf(gear.head) === 'rimecrest') for (let y = R0(headY - Q.headRy - 3); y < R0(headY - Q.headRy + 2); y++) { P.px(hx - 1, y, head.trim); P.px(hx, y, mix(head.trim, '#ffffff', 0.4)); }
    if (head.horns) { const HR = ramp('#5a4a3a', '#c8b08a', '#fff0c8'); P.cap(hx - Q.headRx, headY - 3, hx - Q.headRx - 2.5, headY - 8, 1.3, 0.5, HR); P.cap(hx + Q.headRx, headY - 3, hx + Q.headRx + 2.5, headY - 8, 1.3, 0.5, HR); }
  } else {
    P.ell(hx, headY - 0.3, Q.headRx + 1.6, Q.headRy + 1.4, head.R, { clip: (x, y) => !((x + 0.5 - hx) ** 2 / (Q.headRx * 0.75) ** 2 + (y + 0.5 - headY - 1.2) ** 2 / (Q.headRy * 0.75) ** 2 < 1) });
    P.px(R0(hx), R0(headY - Q.headRy - 1.6), head.R[4]);
    for (let y = R0(headY - Q.headRy); y <= R0(headY + Q.headRy); y++) for (let x = R0(hx - Q.headRx); x <= R0(hx + Q.headRx); x++) { const c = P.get(x, y); if (c && !head.R.includes(c)) P.px(x, y, mix(c, '#140a0a', 0.6)); }
    P.px(hx - eo - 1, ey, '#f0e6c0'); P.px(hx + eo, ey, '#f0e6c0');
  }
  const c = P.canvas();
  c.hand = { x: fh.x / 2 - 8, y: fh.y / 2 - DH / 2 };
  c.top = DH / 2;
  return c;
}

// ---------- back view ----------
// The hero walking away from the viewer: the back of the head and the cape hanging over the back,
// arms at the sides. Same gear, colours and proportions as the front view.
function makeBack(Q, look, frame, gear, dye) {
  const LK = lookParts(look);
  if (LK.fem) Q = femBuild(Q);
  const DH = Q.DH, P = painter(32, DH, { cel: Q.cel }), cx = 16, L = Q.limb, R0 = Math.round;
  const tc = LK.tc, SKIN = LK.SKIN, H = LK.H;
  const dc = dye && COSMETICS[dye]?.kind === 'dye' ? COSMETICS[dye].col : null;
  let TUNIC = ramp(tc[0], tc[1], tc[2]), PANTS = TROUSERS;
  if (dc) { TUNIC = ramp(dc[0], dc[1], dc[2]); PANTS = ramp(mix(dc[0], '#000000', 0.3), dc[0], dc[1]); }
  const HAIRR = LK.HAIRR;
  const head = tierLook(gear.head, dc), body = tierLook(gear.body, dc), legs = tierLook(gear.legs, dc);
  const cape = CAPES[gear.cape] || (Q.cape ? { c: [mix(tc[0], '#100808', 0.4), tc[0], tc[1]], trim: tc[2] } : null);
  const plate = (g) => !!g && g.kind === 'plate';
  const s = frame === 1 ? 1 : frame === 2 ? -1 : 0, bob = frame ? -0.5 : 0;
  const footY = DH - 2.4, ankleY = DH - 4.4, kneeY = ankleY - Q.shin, hipY = kneeY - Q.thigh;
  const waistY = hipY - 2.4 + bob, shY = waistY - Q.torso, chestY = shY + Q.chestRy * 0.95;
  const headY = shY - Q.neck - Q.headRy + 1.4, hx = cx;

  // Legs: seen from behind, the heel of the lifted foot shows
  const LEGR = legs && legs.kind !== 'cloth' ? legs.R : PANTS;
  const leg = (side, lift) => {
    const lx = cx + side * Q.hipW, ax = lx + side * 0.4, ay = ankleY - lift, ky = kneeY - lift * 0.6;
    P.cap(lx, hipY, lx + side * 0.2, ky, 3 * L, 2.6 * L, LEGR, { metal: plate(legs), bright: side < 0 ? 0.05 : -0.08 });
    P.cap(lx + side * 0.2, ky, ax, ay, 2.5 * L, 2 * L, LEGR, { metal: plate(legs) });
    if (plate(legs)) for (let x = R0(lx - 1.5); x <= R0(lx + 1.5); x++) if (P.get(x, R0(ky))) P.px(x, R0(ky), legs.R[1]);   // the back of the knee
    P.cap(lx + side * 0.25, ky + Q.shin * 0.45, ax, ay + 0.5, 2.6 * L, 2.4 * L, BOOTS);
    P.ell(ax, footY - lift - 0.3, 2.6 * L, 1.8, BOOTS, { bright: -0.1 });   // the heel
  };
  leg(-1, s > 0 ? 1.2 : 0); leg(1, s < 0 ? 1.2 : 0);
  if (legs && legs.kind === 'cloth') {
    P.poly([[cx - Q.waist - 1, waistY + 1], [cx + Q.waist + 1, waistY + 1], [cx + Q.waist + 3.5, ankleY - 0.5], [cx - Q.waist - 3.5, ankleY - 0.5]], legs.R, { noRim: true });
    for (let x = 2; x < 30; x++) if (P.get(x, R0(ankleY - 1))) P.px(x, R0(ankleY - 1), legs.trim);
  }
  // Seat and back
  P.ell(cx, hipY - 0.8 + bob, Q.waist + 1 + (Q.hipX || 0), Q.fem ? 3.2 : 2.6, legs && legs.kind !== 'cloth' ? LEGR : PANTS);
  const torsoR = body ? body.R : TUNIC;
  P.cap(cx, chestY + 1.5, cx, waistY + 0.5, Q.sh * 0.72, Q.waist, torsoR, { metal: plate(body) });
  P.ell(cx, chestY, Q.sh, Q.chestRy, torsoR, { metal: plate(body) });
  if (Q.fem) femFront(P, Q, { cx, chestY, waistY, hipY, s, torsoR, body, legs, TUNIC, plate }, true);
  for (let x = 2; x < 30; x++) for (const y of [R0(waistY), R0(waistY + 1)]) if (P.get(x, y) && Math.abs(x + 0.5 - cx) <= Q.waist + 1) P.px(x, y, y === R0(waistY) ? BELT[3] : BELT[2]);
  if (plate(body)) {
    for (let y = R0(shY + 1); y <= R0(waistY - 1); y++) if (P.get(cx, y)) P.px(cx, y, body.R[1]);   // the backplate's spine
    for (let y = R0(chestY + Q.chestRy * 0.75); y < R0(waistY - 0.5); y += 2) for (let x = 2; x < 30; x++) if (P.get(x, y) && body.R.includes(P.get(x, y))) P.px(x, y, body.R[1]);
    const fb = waistY + 1.6, fe = hipY + 3.4 + bob;
    P.poly([[cx - Q.waist - 1.4, fb], [cx + Q.waist + 1.4, fb], [cx + Q.waist + 2.4, fe], [cx - Q.waist - 2.4, fe]], body.R, { metal: true });
    for (let y = R0(fb) + 2; y < R0(fe); y += 2) for (let x = 2; x < 30; x++) if (P.get(x, y) && body.R.includes(P.get(x, y))) P.px(x, y, body.R[1]);
    if (body.glow) P.px(cx, R0(chestY + 2), body.glow);
  } else if (body && body.kind === 'leather') {
    for (let x = R0(cx - Q.sh * 0.6); x <= R0(cx + Q.sh * 0.6); x += 2) if (P.get(x, R0(chestY - 1))) P.px(x, R0(chestY - 1), body.trim);   // a stitched yoke
  } else if (body && body.kind === 'cloth') {
    for (let y = R0(shY + 1); y <= R0(waistY); y++) if (P.get(cx, y)) P.px(cx, y, body.trim);
  } else {
    for (let y = R0(shY + 2); y <= R0(waistY - 1); y++) if (P.get(cx, y)) P.px(cx, y, TUNIC[2]);   // the back seam
  }
  // The cape hangs over the back, swaying as they walk
  if (cape) {
    const CR = ramp(cape.c[0], cape.c[1], cape.c[2]);
    const ce = Q.shortCape ? hipY + 2 : footY - 1.5;
    P.poly([[cx - Q.sh + 1.2, shY + 0.4], [cx + Q.sh - 1.2, shY + 0.4], [cx + Q.sh + (Q.shortCape ? 1 : 2) + s * 0.6, ce], [cx - Q.sh - (Q.shortCape ? 1 : 2) + s * 0.6, ce]], CR, { noRim: false });
    for (let y = R0(shY + 4); y < R0(ce) - 1; y++) for (const fx of [cx - 3, cx + 2]) if (P.get(fx, y)) P.px(fx, y, CR[2]);   // folds
    for (let x = 0; x < 32; x++) if (P.get(x, R0(ce)) && CR.includes(P.get(x, R0(ce)))) P.px(x, R0(ce), x % 2 ? cape.trim : CR[2]);   // hem
  }
  // Arms at the sides, swinging opposite the legs
  const arm = (side, swing) => {
    const sx = cx + side * (Q.sh - 0.6), sy = shY + 2;
    const ex = sx + side * 1.1, ey = sy + Q.upper - swing * 0.6, wx = ex + side * 0.2, wy = ey + Q.fore - swing * 1.2;
    if (plate(body)) P.ell(sx, sy - 0.4, 3.6 * L, 3.1, body.R, { metal: true });
    else if (Q.pads && !body) P.ell(sx, sy - 0.4, 3.4 * L, 2.8, ramp('#3a2414', '#6a4628', '#9a6a3e'));
    else P.ell(sx, sy, 2.8 * L, 2.6, torsoR);
    P.cap(sx, sy, ex, ey, 2.5 * L, 2.1 * L, body ? body.R : TUNIC, { metal: plate(body) });
    P.cap(ex, ey, wx, wy, 2.1 * L, 1.8 * L, body && body.kind !== 'leather' ? body.R : SKIN, { metal: plate(body) });
    if (body && body.kind === 'leather') P.cap(ex, ey + 1.5, wx, wy - 0.4, 2 * L, 1.9 * L, body.R);
    P.ell(wx, wy + 1.4, 1.8 * L, 2 * L, SKIN, { bright: -0.1 });
    return { x: wx, y: wy + 1.4 };
  };
  arm(-1, -s); const fh = arm(1, s);   // the weapon hand is the hero's right: screen right from behind
  // Neck and the back of the head
  if (plate(body)) P.ell(cx, shY + 0.3, 3.6, 1.8, body.R, { metal: true });
  else if (Q.scarf && !(head && head.kind !== 'plate')) { const SC = ramp('#5a1410', '#b02a1e', '#f06a3a'); P.cap(cx - 3.5, shY + 0.4, cx + 3.5, shY + 0.4, 2.2, 2.2, SC); P.cap(cx - 1, shY + 1, cx - 2 - s, shY + 7, 1.6, 1.1, SC); }
  else P.cap(cx, shY - Q.neck + 0.4, cx, shY + 1, 2.2 * L, 2.4 * L, SKIN, { bright: -0.2 });
  const hairG = { hx, headY, rx: Q.headRx, ry: Q.headRy, ey: R0(headY + Q.headRy * 0.12), shY, waistY, R: HAIRR, SK: SKIN, helm: !!head };
  const hairOn = !(head && head.kind !== 'plate');
  if (hairOn) paintHair(P, 'up', 'under', H, hairG);
  P.ell(hx, headY, Q.headRx, Q.headRy, SKIN, { bright: -0.1 });
  P.ell(hx - Q.headRx + 0.3, headY + 1, 1.1, 1.5, SKIN, { bright: -0.1 }); P.ell(hx + Q.headRx - 0.3, headY + 1, 1.1, 1.5, SKIN, { bright: -0.25 });
  if (hairOn) paintHair(P, 'up', 'over', H, hairG);   // hair over the back of the head (a helmet then covers its top)
  if (!head) {
    if (Q.headband) { const by = R0(headY - Q.headRy * 0.32); for (let x = 0; x < 32; x++) if (P.get(x, by) && Math.abs(x + 0.5 - hx) <= Q.headRx + 0.8) { P.px(x, by, '#c8302a'); P.px(x, by + 1, '#8a1a18'); } P.cap(hx - 0.5, by + 1, hx - 1.5 - s, by + 6, 1, 0.6, ramp('#5a1410', '#b02a1e', '#f06a3a')); }
  } else if (head.kind === 'plate') {
    P.ell(hx, headY - 0.5, Q.headRx + 1, Q.headRy + 0.8, head.R, { metal: true });
    for (let x = 2; x < 30; x++) { const y = R0(headY + Q.headRy * 0.35); if (P.get(x, y) && head.R.includes(P.get(x, y))) P.px(x, y, head.R[1]); }   // the neck guard's edge
    if (tierOf(gear.head) === 'rimecrest') for (let y = R0(headY - Q.headRy - 3); y < R0(headY + Q.headRy * 0.2); y++) { P.px(hx - 1, y, head.trim); P.px(hx, y, mix(head.trim, '#ffffff', 0.4)); }
    else for (let y = R0(headY - Q.headRy); y < R0(headY + Q.headRy * 0.2); y++) if (P.get(hx, y)) P.px(hx, y, head.R[4]);   // a ridge
    if (head.horns) { const HR = ramp('#5a4a3a', '#c8b08a', '#fff0c8'); P.cap(hx - Q.headRx, headY - 3, hx - Q.headRx - 2.5, headY - 8, 1.3, 0.5, HR); P.cap(hx + Q.headRx, headY - 3, hx + Q.headRx + 2.5, headY - 8, 1.3, 0.5, HR); }
    if (head.glow) P.px(R0(hx), R0(headY + 1), head.glow);
  } else {
    // a hood, its point falling down the back
    P.ell(hx, headY - 0.3, Q.headRx + 1.6, Q.headRy + 1.4, head.R);
    P.cap(hx, headY + 2, hx, shY + 3, 2.4, 1.2, head.R, { bright: -0.1 });
    P.px(R0(hx), R0(headY - Q.headRy - 1.6), head.R[4]);
    if (head.glow) P.px(R0(hx), R0(shY + 3), head.trim);
  }
  const c = P.canvas();
  c.hand = { x: fh.x / 2 - 8, y: fh.y / 2 - DH / 2 };
  c.top = DH / 2;
  return c;
}

// ---------- concepts ----------
// Different heroes to choose between (see /preview-hero.html). view: 'side' (three-quarter, facing
// right) or 'front' (facing the viewer).
export const CONCEPTS = {
  k1: { view: 'front', cel: true, DH: 56, headRx: 5, headRy: 5.4, neck: 2, sh: 8.2, chestRy: 4.6, torso: 11, waist: 4.8, hipW: 2.8, thigh: 8, shin: 8, limb: 1, upper: 6.4, fore: 5.6, cape: true },
  k2: { view: 'front', cel: true, DH: 56, headRx: 5, headRy: 5.3, neck: 1.6, sh: 9.6, chestRy: 5.2, torso: 11, waist: 5.4, hipW: 3, thigh: 7.6, shin: 7.6, limb: 1.2, upper: 6.2, fore: 5.6, cape: true, shortCape: true, pads: true },
  k3: { view: 'front', cel: true, DH: 58, headRx: 4.6, headRy: 5.1, neck: 2.4, sh: 7.4, chestRy: 4.2, torso: 11.5, waist: 4.2, hipW: 2.5, thigh: 9, shin: 8.8, limb: 0.9, upper: 7, fore: 6, scarf: true },
  k4: { view: 'front', cel: true, DH: 56, headRx: 4.9, headRy: 5.3, neck: 2, sh: 8, chestRy: 4.4, torso: 11, waist: 4.6, hipW: 2.7, thigh: 8.2, shin: 8, limb: 1, upper: 6.4, fore: 5.6, coat: true, pads: true },
  k5: { view: 'front', cel: true, DH: 52, headRx: 6, headRy: 6.1, neck: 1.4, sh: 7.6, chestRy: 4.2, torso: 9.5, waist: 4.6, hipW: 2.6, thigh: 6.8, shin: 6.4, limb: 1, upper: 5.6, fore: 4.8, eyes: 3, cape: true, headband: true },
  knight: { view: 'front', cel: true, DH: 56, headRx: 5, headRy: 5.4, neck: 2, sh: 8.2, chestRy: 4.6, torso: 11, waist: 4.8, hipW: 2.8, thigh: 8, shin: 8, limb: 1, upper: 6.4, fore: 5.6, cape: true },
  chibi: { view: 'front', cel: true, DH: 44, headRx: 7.2, headRy: 7, neck: 0.8, sh: 6.4, chestRy: 3.6, torso: 7.5, waist: 4.4, hipW: 2.4, thigh: 4.6, shin: 4.4, limb: 1.05, upper: 4.2, fore: 3.6, eyes: 3, blush: true },
  wanderer: { view: 'side', cel: true, DH: 56, headRx: 4.6, headRy: 5.2, neck: 2.4, sh: 8, chestRy: 4.4, torso: 11, waist: 4.4, hipW: 2.6, thigh: 8.4, shin: 8.2, limb: 1, upper: 6.5, fore: 5.8, coat: true, scarf: true },
  heroic: { view: 'side', ...BUILDS.heroic },
};
export function conceptSprite(name, look, frame, gear = {}, dye = null) {
  const Q = CONCEPTS[name];
  const key = 'concept|' + name + '|' + look + '|' + frame + '|' + JSON.stringify(gear) + '|' + (dye || '');
  if (!cache.has(key)) cache.set(key, Q.view === 'front' ? makeFront(Q, look, frame, gear, dye) : makeHero(Q, look, frame, gear, dye));
  return cache.get(key);
}
