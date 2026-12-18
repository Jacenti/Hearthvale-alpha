// 32-bit pixel art, drawn in code: ground, trees, buildings, the well, signs and characters.
import { TILE, W, H, T, lakeDist } from '/shared/map.js';
import { COSMETICS, MONSTERS } from '/shared/game.js';
import { SLIME_ELEMENTS, SLIME_TIERS } from '/shared/creatures.js';   // the Gelmire slimes: one painter for all of them
// The sprite overhaul: new art lives in its own files and replaces the old makers below when it
// exports one with the same name. A canvas with .hd = true is drawn at 2 detail pixels per world
// pixel (the client draws it at half its size); anchors (ax, ay) and x, y stay in world pixels.
import * as HOUSES from '/art-houses.js';   // buildings and town furniture
import * as NODES from '/art-nodes.js';     // trees, rocks, glowcaps, fishing spots
import * as FOLK from '/art-folk.js';       // townsfolk and Elder Maren
import { makeDeco } from '/art-deco.js';    // decorations that flesh out each area
export const drawSpot = NODES.drawSpot;      // (ctx, spot, sx, sy, now): draws a fishing spot

// ---------- helpers ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function rnd(a) { a = Math.sin(a * 12.9898) * 43758.5453; return a - Math.floor(a); }
function h2(i, j) { return rnd(i * 127.1 + j * 311.7); }
export function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j) + (h2(i + 1, j) - h2(i, j)) * sx;
  const b = h2(i, j + 1) + (h2(i + 1, j + 1) - h2(i, j + 1)) * sx;
  return a + (b - a) * sy;
}
function fbm(x, y) { return vn(x / 26, y / 26) * 0.55 + vn(x / 11, y / 11) * 0.3 + vn(x / 4, y / 4) * 0.15; }
function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function pickI(n, v, x, y) {
  v = v * n + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5);
  return Math.max(0, Math.min(n - 1, Math.floor(v)));
}
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function px(ctx, x, y, col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); }

// A shaded, dithered ball lit from the top left: the base of most 32-bit shapes here.
export function ball(ctx, cx, cy, rx, ry, pal, amb = 0) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d);
      const l = (nx * -0.55 + ny * -0.65 + nz * 0.55 + 0.35 + amb) / 1.45;
      px(ctx, x, y, pal[pickI(pal.length, l, x, y)]);
    }
  }
}
function shadow(ctx, cx, cy, rx, ry, a = 0.32) {
  ctx.fillStyle = `rgba(10,20,10,${a})`;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

// ---------- palettes ----------
const PAL = {
  grass: ['#2f6a26', '#3a7a2c', '#468a32', '#549a3a', '#64aa44'].map(hex),
  path: ['#8e7448', '#a88a58', '#b89a64', '#c4a874'].map(hex),
  sand: ['#bca46c', '#c8b27a', '#d4be86', '#dcc892'].map(hex),
  water: ['#5aa0d8', '#3a80c0', '#2a64a4', '#1f5090'].map(hex),
  cobble: ['#77726a', '#857f75', '#928b80', '#a1998d'].map(hex),
  mortar: hex('#57524a'),
  plank: ['#6a4424', '#7a5030', '#8a5a36'].map(hex),
  forge: ['#5a4c40', '#685848', '#766452', '#84705c'].map(hex),
  plankGap: hex('#3a2414'),
  dirt: ['#6a5640', '#78624a', '#866e54', '#947a5e'].map(hex),
  snow: ['#b8c8dc', '#cad8e8', '#dce6f2', '#eef4fa'].map(hex),
  ash: ['#3a302c', '#4a3c36', '#5a4a40', '#6a5848'].map(hex),
  lava: ['#5a1006', '#9a2a0a', '#d8500e', '#f88a1e', '#ffd060'].map(hex),
  cliff: ['#161214', '#201a1a', '#2a2222', '#362c2a', '#463a36', '#584a44'].map(hex),
  wall: ['#2a201c', '#3a2e28', '#4a3c34', '#5c4c42', '#706052', '#8a7866'].map(hex),
  deep: ['#181c26', '#1e2430', '#262c3a', '#2e3646', '#384152'].map(hex),
};
const PAL_HEX = {
  wall: ['#2a201c', '#3a2e28', '#4a3c34', '#5c4c42', '#706052', '#8a7866'],
};
const COPPER = ['#4a200e', '#7a3c18', '#a85a26', '#d07a36', '#f0a058', '#ffd09a'];
const ESSENCE = ['#3a3a6a', '#6a6aa8', '#9ca4e0', '#c8d0ff', '#f0f4ff'];
const LEAF = ['#16301a', '#1f4422', '#2b5b2a', '#3b7631', '#529339', '#73b046', '#a0d064'];
const LEAF_DARK = ['#10261a', '#173a22', '#21502a', '#2e6631', '#3f7f39', '#5a9a46'];
const ROCK = ['#2c2c36', '#44444f', '#5e5e6a', '#7c7c88', '#a0a0aa', '#cacad2'];
const GOLD = ['#6a4a08', '#8a6010', '#b8901a', '#d8aa2a', '#ffd84a', '#fff4b0'];

// ---------- ground ----------
export function buildGround(map) {
  const cw = W * TILE, ch = H * TILE;
  const c = canvas(cw, ch), ctx = c.getContext('2d');
  const img = ctx.createImageData(cw, ch), D = img.data;
  const tileAt = (tx, ty) => map.g[Math.max(0, Math.min(H - 1, ty)) * W + Math.max(0, Math.min(W - 1, tx))];
  const exact = (t) => t === T.PLAZA || t === T.DOCK;

  for (let py = 0; py < ch; py++) {
    for (let pxl = 0; pxl < cw; pxl++) {
      const tx = pxl >> 4, ty = py >> 4;
      let t = tileAt(tx, ty);
      // Natural ground gets ragged edges; paving and planks keep straight ones.
      if (!exact(t)) {
        const jx = (vn(pxl / 6, py / 6) - 0.5) * 8, jy = (vn(pxl / 6 + 50, py / 6) - 0.5) * 8;
        const t2 = tileAt(Math.floor((pxl + jx) / TILE), Math.floor((py + jy) / TILE));
        if (!exact(t2)) t = t2;
      }
      const r = rnd(pxl * 7.31 + py * 131.7);
      let col;
      if (t === T.GRASS || t === T.FLOWER) {
        col = PAL.grass[pickI(5, fbm(pxl * 1.4, py * 1.4) * 0.8 + r * 0.2, pxl, py)];
        if (r > 0.975) col = hex('#78b852');
        if (t === T.FLOWER && r < 0.05) col = hex(['#f4e06a', '#f4f0e8', '#e8789a', '#9ac0f0'][Math.floor(r * 80) % 4]);
      } else if (t === T.PATH) {
        col = PAL.path[pickI(4, r * 0.55 + fbm(pxl * 2, py * 2) * 0.45, pxl, py)];
        if (r > 0.986) col = hex('#6e6050');
        else if (r < 0.008) col = hex('#e0d4b4');
      } else if (t === T.SAND) {
        col = PAL.sand[pickI(4, r * 0.6 + fbm(pxl * 2, py * 2) * 0.4, pxl, py)];
      } else if (t === T.WATER) {
        // Depth shading: the sea in Port Saltmere says how deep it is; elsewhere it's the lake.
        const d = map.depth ? 1 - map.depth(pxl / TILE, py / TILE) : lakeDist(pxl / TILE, py / TILE);
        col = PAL.water[pickI(4, Math.min(1, (1 - d) * 1.6), pxl, py)];
        if (r < 0.03) col = hex('#6ab0e4');
      } else if (t === T.PLAZA) {
        const row = Math.floor(py / 5), off = (row % 2) * 4;
        const bx = (pxl + off) % 8, by = py % 5;
        if (bx === 7 || by === 4) col = PAL.mortar;
        else {
          const id = Math.floor((pxl + off) / 8) + row * 997;
          let v = rnd(id) * 0.7 + 0.15;
          if (by === 0 || bx === 0) v += 0.25;
          if (by === 3 || bx === 6) v -= 0.2;
          col = PAL.cobble[pickI(4, v, pxl, py)];
        }
      } else if (t === T.FORGE) {
        // Sooty flagstones with the odd glowing ember
        const row = Math.floor(py / 6), off = (row % 2) * 4;
        const edge = (pxl + off) % 9 === 8 || py % 6 === 5;
        if (edge) col = hex('#26201c');
        else col = PAL.forge[pickI(4, rnd(Math.floor((pxl + off) / 9) * 7 + row * 131) * 0.7 + r * 0.3, pxl, py)];
        if (r > 0.994) col = hex('#ff8a3a');
        else if (r > 0.95) col = hex('#1c1816');
      } else if (t === T.SNOW) {
        col = PAL.snow[pickI(4, fbm(pxl * 1.6, py * 1.6) * 0.75 + r * 0.25 + 0.1, pxl, py)];
        if (r > 0.992) col = hex('#ffffff');           // sparkle
        else if (r < 0.006) col = hex('#98aac0');
      } else if (t === T.ASH) {
        col = PAL.ash[pickI(4, r * 0.5 + fbm(pxl * 1.8, py * 1.8) * 0.5, pxl, py)];
        if (r > 0.993) col = hex('#ff7a2a');           // a live ember
        else if (r < 0.015) col = hex('#24201e');
      } else if (t === T.LAVA) {
        // Molten rock: bright veins between dark cooling crust, and a black lip at the edges
        const v = fbm(pxl * 2.4, py * 2.4);
        const vein = Math.abs(vn(pxl / 5, py / 5) - 0.5) < 0.08;
        col = PAL.lava[pickI(5, vein ? 0.95 : v * 0.9 + r * 0.15, pxl, py)];
        if (!vein && v < 0.38) col = hex(r < 0.5 ? '#2a1410' : '#3a1a12');
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(Math.floor((pxl + dx * 2) / TILE), Math.floor((py + dy * 2) / TILE)) !== T.LAVA);
        if (near) col = hex('#1c1210');
      } else if (t === T.DIRT) {
        col = PAL.dirt[pickI(4, r * 0.5 + fbm(pxl * 1.8, py * 1.8) * 0.5, pxl, py)];
        if (r > 0.985) col = hex('#8a7864');           // pebbles
        else if (r < 0.012) col = hex('#3a2e26');
      } else if (t === T.CLIFF) {
        // Rock seen from above, with a sheer face wherever open ground lies just below,
        // and a pale lip along any edge that drops toward the viewer.
        const below = tileAt(tx, ty + 1) !== T.CLIFF, above = tileAt(tx, ty - 1) !== T.CLIFF;
        const fy = py % TILE;
        if (below) {
          // a whole tile of sheer wall: rough vertical cracks, lit at the top, dark at the foot
          const crack = vn(pxl / 1.5, py / 9) < 0.22;
          let v = 0.75 - fy * 0.035 + (vn(pxl / 3, py / 4) - 0.5) * 0.35;
          if (fy < 2) v = 0.98;
          else if (fy > 13) v = 0.05;
          col = crack ? PAL.wall[0] : PAL.wall[pickI(6, v, pxl, py)];
        } else {
          let v = fbm(pxl * 2.2, py * 2.2) * 0.7 + r * 0.3 - 0.12;
          if (above && fy < 2) v += 0.35;
          col = PAL.cliff[pickI(6, v, pxl, py)];
          if (r > 0.992) col = hex('#7a6a5c');
        }
      } else if (t === T.DEEP) {
        // Stage 8: cave stone of the Deeps, dark blue-grey slabs with faint teal specks of glowing lichen
        const slab = vn(pxl / 7, py / 6) < 0.2;
        col = PAL.deep[pickI(5, fbm(pxl * 1.7, py * 1.7) * 0.7 + r * 0.3 - 0.05, pxl, py)];
        if (slab) col = PAL.deep[0];
        if (r > 0.993) col = hex('#4ac8b4');
        else if (r > 0.99) col = hex('#2a6a66');
        else if (r < 0.01) col = hex('#10121a');
      } else if (t === T.DOCK) {
        const ly = py % 4, lx = pxl % TILE;
        if (ly === 3 || lx === 0 || lx === 15) col = PAL.plankGap;
        else col = PAL.plank[Math.floor(rnd(Math.floor(py / 4) * 13 + tx) * 3)];
        if (ly === 1 && (lx === 2 || lx === 13)) col = hex('#2a1a10');
      }
      const k = (py * cw + pxl) * 4;
      D[k] = col[0]; D[k + 1] = col[1]; D[k + 2] = col[2]; D[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Spots on the lake where light glints, picked once.
export function waterGlints(map, count = 260) {
  const out = [];
  for (let i = 0; out.length < count && i < count * 40; i++) {
    const x = Math.floor(rnd(i * 3.1 + 7) * W * TILE), y = Math.floor(rnd(i * 5.7 + 3) * H * TILE);
    if (map.g[(y >> 4) * W + (x >> 4)] === T.WATER && lakeDist(x / TILE, y / TILE) < 0.85) out.push([x, y, rnd(i) * 100]);
  }
  return out;
}

// ---------- trees ----------
const WILLOW = ['#1a3010', '#28481a', '#3e6624', '#5a8630', '#7aa63c', '#a2c858', '#c8e47c'];
const OAK = ['#14261a', '#1c3a1e', '#285026', '#36682c', '#4a8236', '#62a040', '#88c058'];

// type: tree (round and bright), oak (big, dark and broad) or willow (drooping strands by the lake)
const PINE = ['#0e2218', '#14301e', '#1c4026', '#26522e', '#346638', '#4a7c44'];
// A snowy pine: stacked tiers of dark needles, each dusted with snow on top.
function makePine(v) {
  const c = canvas(44, 56), ctx = c.getContext('2d');
  const cx = 22, by = 50;
  shadow(ctx, cx + 4, by - 1, 10, 3);
  for (let y = by - 7; y < by; y++) for (let x = -2; x <= 2; x++) px(ctx, cx + x, y, x < 0 ? '#6a4628' : x > 0 ? '#3a2412' : '#55381e');
  const tiers = 4 + (v % 2);
  for (let i = 0; i < tiers; i++) {
    const base = by - 6 - i * 9, half = 13 - i * 2.4, hgt = 13;
    for (let yy = 0; yy < hgt; yy++) {
      const w = Math.round(half * (yy + 1) / hgt);
      for (let x = -w; x <= w; x++) {
        const l = 0.75 - (x + w) / (2 * w + 1) * 0.6 + (rnd(x * 7 + yy * 13 + i + v) - 0.5) * 0.25;
        let col = PINE[pickI(6, l, cx + x, base - hgt + yy)];
        if (yy < hgt * 0.5 && x < w * 0.4 && rnd(x * 3 + yy * 11 + i * 5 + v) > 0.55) col = yy < 2 ? '#f4f8ff' : '#d4e2f0';
        px(ctx, cx + x, base - hgt + yy, col);
      }
    }
  }
  return { img: c, ax: cx, ay: by };
}

// Ashwood: a charred, leafless tree of the Ashen Reach, its bark split with glowing seams
function makeAshwood(v) {
  const c = canvas(44, 52), ctx = c.getContext('2d');
  const cx = 22, by = 46;
  shadow(ctx, cx + 3, by - 1, 9, 3);
  const BARK = ['#141010', '#221a18', '#302624', '#40332e'];
  const limb = (x0, y0, x1, y1, w) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      const ww = Math.max(0, Math.round(w * (1 - i / (n + 1) * 0.7)));
      for (let k = -ww; k <= ww; k++) px(ctx, x + k, y, BARK[k < 0 ? 3 : k > 0 ? 1 : 2]);
    }
  };
  const lean = (v % 2 ? 1 : -1);
  limb(cx, by, cx + lean * 2, by - 22, 2.4);
  limb(cx + lean, by - 14, cx - 9, by - 27 - v, 1.2);
  limb(cx + lean * 2, by - 18, cx + 10, by - 31 + v, 1.2);
  limb(cx + lean * 2, by - 22, cx + lean * 3, by - 35, 1);
  limb(cx - 5, by - 20, cx - 12, by - 22, 0.6);
  limb(cx + 6, by - 24, cx + 13, by - 25, 0.6);
  // Glowing cracks in the trunk, and a few sparks drifting off the branch tips
  for (let i = 0; i < 6; i++) px(ctx, cx + (i % 2) + lean * Math.floor(i / 3), by - 4 - i * 3, i % 3 ? '#ff7a2a' : '#ffd080');
  for (const [x, y] of [[cx - 9, by - 29 - v], [cx + 10, by - 33 + v], [cx + lean * 3, by - 37]]) { px(ctx, x, y, '#ff9a3a'); px(ctx, x + 1, y - 2, '#c84a1a'); }
  return { img: c, ax: cx, ay: by };
}

function makeTree(v, type = 'tree') {
  if (type === 'pine') return makePine(v);
  if (type === 'ashwood') return makeAshwood(v);
  const c = canvas(44, 52), ctx = c.getContext('2d');
  const cx = 22, by = 46;
  const sz = type === 'oak' ? 13 + (v % 2) : 11 + (v % 3);
  const leaf = type === 'oak' ? OAK : type === 'willow' ? WILLOW : v === 3 ? LEAF_DARK : LEAF;
  shadow(ctx, cx + 4, by - 1, sz * 0.95, 3.5);
  const tw = type === 'oak' ? 4 : 3;
  for (let y = by - 12; y < by; y++) {
    for (let x = -tw; x <= tw; x++) {
      const t = (x + tw) / (2 * tw);
      let col = t < 0.3 ? '#7a5232' : t < 0.7 ? '#5a3a20' : '#3a2412';
      if (rnd(x * 3 + y * 7 + v) > 0.85) col = '#2e1c0e';
      px(ctx, cx + x, y, col);
    }
  }
  px(ctx, cx - 4, by - 1, '#3a2412'); px(ctx, cx + 4, by - 1, '#3a2412');
  const cy = by - 12 - sz * 0.75;
  if (type === 'willow') {
    // A rounded crown with long strands hanging almost to the ground
    ball(ctx, cx, cy - 2, sz * 0.95, sz * 0.72, leaf, 0.05);
    for (let x = -sz; x <= sz; x += 2) {
      const len = 8 + Math.floor(rnd(v * 13 + x) * 10) + (Math.abs(x) < sz * 0.6 ? 4 : 0);
      const top = Math.round(cy - 2 + Math.sqrt(Math.max(0, 1 - (x / sz) ** 2)) * sz * 0.45);
      for (let i = 0; i < len; i++) {
        const sway = Math.round(Math.sin((i + x) * 0.5) * 0.6);
        const shade = x > sz * 0.3 ? 2 : i > len - 3 ? 3 : 4;
        px(ctx, cx + x + sway, top + i, leaf[shade]);
      }
    }
  } else {
    const spread = type === 'oak' ? 1.15 : 1;
    for (const [dx, dy, r] of [[-0.55, 0.25, 0.6], [0.55, 0.25, 0.6], [0, 0.35, 0.65], [-0.35, -0.25, 0.6], [0.35, -0.25, 0.6], [0, -0.5, 0.55]]) {
      ball(ctx, cx + dx * sz * spread, cy + dy * sz, r * sz, r * sz * 0.9, leaf, dy * -0.15);
    }
  }
  const glint = type === 'oak' ? '#88c058' : type === 'willow' ? '#d8f090' : v === 3 ? '#7ab050' : '#b8e070';
  for (let i = 0; i < 14; i++) {
    const a = rnd(v * 31 + i) * 6.28, d = rnd(v * 17 + i + 0.5) * sz * 0.8;
    px(ctx, Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.8 - 3), glint);
  }
  return { img: c, ax: cx, ay: by };
}

// What is left after a tree is felled
function makeStump(type) {
  const c = canvas(22, 16), ctx = c.getContext('2d');
  const cx = 11, by = 13, r = type === 'oak' ? 5 : 4;
  shadow(ctx, cx + 1, by, r + 3, 2.2);
  for (let y = by - 5; y <= by; y++) for (let x = -r; x <= r; x++) {
    const t = (x + r) / (2 * r);
    px(ctx, cx + x, y, t < 0.3 ? '#7a5232' : t < 0.7 ? '#5a3a20' : '#3a2412');
  }
  ctx.fillStyle = '#c8a070'; ctx.beginPath(); ctx.ellipse(cx + 0.5, by - 5.5, r + 0.5, 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9a7048'; ctx.beginPath(); ctx.ellipse(cx + 0.5, by - 5.5, r - 1.5, 1.1, 0, 0, Math.PI * 2); ctx.fill();
  px(ctx, cx, by - 6, '#c8a070');
  // A few chips on the grass
  for (const [x, y] of [[cx - r - 3, by - 1], [cx + r + 2, by], [cx + r + 4, by - 2]]) px(ctx, x, y, '#d8b888');
  return { img: c, ax: cx, ay: by };
}

// ---------- buildings ----------
const ROOFS = {
  bank: GOLD.slice(0, 5),
  smithy: ['#20202a', '#2c2c38', '#3a3a48', '#4e4e60', '#666678'],
  cook: ['#4a1414', '#6a1e1e', '#8a2c2a', '#a63a34', '#c8564a'],
  house0: ['#4a1414', '#6a1e1e', '#8a2c2a', '#a63a34', '#c8564a'],
  house1: ['#14203a', '#1e2e52', '#2a4a8a', '#3a62b0', '#5a82d0'],
};

function makeBuilding(o) {
  const w = o.w * TILE, fh = o.h * TILE, extra = 14;
  const c = canvas(w + 18, fh + extra + 6), ctx = c.getContext('2d');
  const ox = 4, base = fh + extra; // footprint bottom in canvas coords
  const wallH = Math.min(30, Math.round(fh * 0.55));
  const wallTop = base - wallH;
  const roofKey = o.style === 'house' ? (o.x % 2 ? 'house1' : 'house0') : o.style;
  const roof = ROOFS[roofKey];

  shadow(ctx, ox + w / 2 + 5, base, w / 2 + 4, 5, 0.35);

  // Stone walls with brick courses; the right end is in shade.
  for (let y = 0; y < wallH; y++) {
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / 6), off = (row % 2) * 6;
      const mortar = y % 6 === 5 || (x + off) % 12 === 11;
      const shade = x > w - 12;
      let col;
      if (mortar) col = shade ? '#4a4640' : '#5e5a52';
      else {
        const v = rnd(Math.floor((x + off) / 12) * 7 + row * 131 + o.x);
        col = shade ? ['#726c64', '#7c776e', '#86807a'][Math.floor(v * 3)] : ['#8e887e', '#9a948a', '#a8a296'][Math.floor(v * 3)];
      }
      px(ctx, ox + x, wallTop + y, col);
    }
  }
  // Ground line
  ctx.fillStyle = '#3e3a34'; ctx.fillRect(ox, base - 1, w, 1);

  // Roof: shingle rows, lighter at the ridge, with an overhang.
  const roofTop = 2, roofBot = wallTop + 2;
  for (let y = roofTop; y < roofBot; y++) {
    const t = (y - roofTop) / (roofBot - roofTop);
    const inset = Math.max(0, Math.round((1 - t) * 4) - 2);
    const row = Math.floor((y - roofTop) / 4), off = (row % 2) * 4;
    for (let x = -2 + inset; x < w + 2 - inset; x++) {
      const edge = (y - roofTop) % 4 === 3;
      const seam = (x + off) % 8 === 0;
      let v = 0.95 - t * 0.7 + (rnd(Math.floor((x + off) / 8) * 3 + row * 17) - 0.5) * 0.2;
      if (edge || seam) v -= 0.35;
      if (x > w - 14) v -= 0.15;
      px(ctx, ox + x, y, roof[pickI(roof.length, v, x, y)]);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(ox - 2, roofBot, w + 4, 1);
  ctx.fillStyle = roof[roof.length - 1]; ctx.fillRect(ox - 1, roofTop, w + 2, 1);

  // Door
  if (o.door != null) {
    const dx = ox + o.door * TILE + 3, dw = 10, dh = Math.min(17, wallH - 4);
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(dx - 1, base - dh - 1, dw + 2, dh + 1);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      px(ctx, dx + x, base - dh + y, x % 3 === 0 ? '#4e3018' : '#6a4424');
    }
    px(ctx, dx + dw - 3, base - Math.round(dh / 2), '#ffd84a');
  }

  // Lit windows on homes and the cookhouse
  if (o.style === 'house' || o.style === 'cook') {
    const winY = wallTop + 6;
    for (const wx of o.style === 'house' ? [6, w - 18] : [8, w - 20]) {
      if (o.door != null && Math.abs(wx + 6 - (o.door * TILE + 8)) < 14) continue;
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
        const frame = x === 0 || y === 0 || x === 9 || y === 9 || x === 5 || y === 5;
        px(ctx, ox + wx + x, winY + y, frame ? '#4a3020' : (y < 5 && x < 5 ? '#ffe8a0' : '#f0b860'));
      }
    }
  }

  if (o.style === 'bank') drawBankFront(ctx, o, ox, w, wallTop, base);
  if (o.style === 'smithy') drawSmithyFront(ctx, ox, w, wallTop, base);
  if (o.style === 'cook') {
    const cxp = ox + 8;
    ctx.fillStyle = '#7a3a2a'; ctx.fillRect(cxp, roofTop - 1, 7, 12);
    ctx.fillStyle = '#9a4a34'; ctx.fillRect(cxp, roofTop - 1, 7, 2);
    // Barrel by the wall
    ball(ctx, ox + w - 6, base - 5, 4, 5, ['#3a2412', '#5a3a20', '#7a5232', '#9a7048']);
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(ox + w - 10, base - 7, 8, 1); ctx.fillRect(ox + w - 10, base - 3, 8, 1);
  }

  return {
    img: c,
    // Where to draw, in world pixels, and which point sorts it against characters.
    x: o.x * TILE - ox,
    y: (o.y + o.h) * TILE - base,
    sortY: (o.y + o.h) * TILE,
  };
}

// ---------- bank ----------
// 4 x 5 pixel letters for the sign
const GLYPHS = {
  B: ['1110', '1001', '1110', '1001', '1110'],
  A: ['0110', '1001', '1111', '1001', '1001'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  K: ['1001', '1010', '1100', '1010', '1001'],
};
function pixelText(ctx, text, x, y, col) {
  ctx.fillStyle = col;
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    g.forEach((row, j) => [...row].forEach((b, k) => { if (b === '1') ctx.fillRect(x + i * 5 + k, y + j, 1, 1); }));
  });
}
const MARBLE = ['#8a8678', '#b4b0a2', '#d6d2c4', '#eeeade'];

function marblePillar(ctx, x, top, base) {
  const shade = [0, 2, 3, 2, 1];
  for (let y = top + 3; y < base - 2; y++) for (let i = 0; i < 5; i++) px(ctx, x + i, y, MARBLE[shade[i]]);
  for (const yy of [top, top + 1, base - 2, base - 1]) for (let i = -1; i < 6; i++) px(ctx, x + i, yy, MARBLE[yy === top || yy === base - 2 ? 3 : 1]);
  for (let i = 0; i < 5; i++) px(ctx, x + i, top + 2, MARBLE[1]);
}

// A bank attendant seen from the chest up, wearing a green eyeshade and a bow tie.
const TELLER_HAIR = ['#2a1a14', '#8a5a2a', '#c8c8c8', '#6a3a1a'];
function drawTeller(ctx, cx, hy, seed) {
  const hair = TELLER_HAIR[seed % TELLER_HAIR.length];
  ctx.fillStyle = '#1a1214'; ctx.fillRect(cx - 7, hy + 5, 14, 5);           // outline under suit
  ctx.fillStyle = '#26263a'; ctx.fillRect(cx - 6, hy + 5, 12, 5);           // suit jacket
  ctx.fillStyle = '#7a2a2a'; ctx.fillRect(cx - 3, hy + 5, 6, 5);            // waistcoat
  ctx.fillStyle = '#f0ece0'; ctx.fillRect(cx - 1, hy + 5, 2, 5);            // shirt front
  ctx.fillStyle = '#d83a3a'; ctx.fillRect(cx - 2, hy + 5, 4, 1);            // bow tie
  ctx.fillStyle = '#c88a64'; ctx.fillRect(cx - 1, hy + 3, 2, 2);            // neck
  ctx.fillStyle = '#1a1214'; ctx.fillRect(cx - 4, hy - 5, 8, 9);            // head outline
  ctx.fillStyle = hair; ctx.fillRect(cx - 3, hy - 5, 6, 3);
  ctx.fillStyle = '#f2c49a'; ctx.fillRect(cx - 3, hy - 2, 6, 5);            // face
  ctx.fillStyle = '#c88a64'; ctx.fillRect(cx + 2, hy - 2, 1, 5);
  ctx.fillStyle = '#201018'; ctx.fillRect(cx - 2, hy, 1, 1); ctx.fillRect(cx + 1, hy, 1, 1);
  ctx.fillStyle = '#a0503a'; ctx.fillRect(cx - 1, hy + 2, 2, 1);
  ctx.fillStyle = '#2a8a4a'; ctx.fillRect(cx - 5, hy - 3, 10, 2);           // eyeshade
  ctx.fillStyle = '#6ad08a'; ctx.fillRect(cx - 5, hy - 3, 10, 1);
}

function tellerWindow(ctx, x0, base, seed) {
  const top = base - 26, ledge = base - 9;
  // Stone surround with an arched top
  ctx.fillStyle = '#4a4640'; ctx.fillRect(x0, top, 16, ledge - top + 1);
  for (let y = top + 1; y < ledge; y++) {
    for (let x = x0 + 2; x < x0 + 14; x++) {
      const ay = top + 5 - y, ax = x + 0.5 - (x0 + 8);
      if (y < top + 5 && (ax * ax) / 36 + (ay * ay) / 16 > 1) continue;
      // Panelled back wall lit by a lamp
      let col = (x - x0) % 4 === 1 ? '#3a2414' : '#5a3a22';
      if (y < top + 8) col = (x - x0) % 4 === 1 ? '#5a3a1c' : '#8a5a2a';
      px(ctx, x, y, col);
    }
  }
  drawTeller(ctx, x0 + 8, base - 16, seed);
  // Brass rail across the arch, above the attendant's head
  for (let x = x0 + 3; x < x0 + 13; x++) px(ctx, x, top + 3, '#d8aa2a');
  px(ctx, x0 + 8, top + 1, '#ffd84a'); px(ctx, x0 + 8, top + 2, '#b8901a');
  // Marble counter, a little bell, and panelling below
  for (let x = x0 - 1; x < x0 + 17; x++) { px(ctx, x, ledge, MARBLE[3]); px(ctx, x, ledge + 1, MARBLE[1]); px(ctx, x, ledge + 2, '#3e3a34'); }
  ctx.fillStyle = '#d8aa2a'; ctx.fillRect(x0 + 11, ledge - 2, 3, 2);
  ctx.fillStyle = '#fff4b0'; ctx.fillRect(x0 + 12, ledge - 3, 1, 1);
  for (let y = ledge + 3; y < base - 1; y++) for (let x = x0 + 1; x < x0 + 15; x++) {
    const edge = x === x0 + 1 || x === x0 + 14 || y === ledge + 3 || y === base - 2;
    px(ctx, x, y, edge ? '#3a2414' : '#6a4424');
  }
}

function drawBankFront(ctx, o, ox, w, wallTop, base) {
  // Gold sign reading BANK
  const pw = 34, sx = Math.round(ox + w / 2 - pw / 2), sy = wallTop - 13;
  ctx.fillStyle = '#4a2e10'; ctx.fillRect(sx - 1, sy - 1, pw + 2, 12);
  for (let y = 0; y < 10; y++) for (let x = 0; x < pw; x++) px(ctx, sx + x, sy + y, GOLD[y < 2 ? 5 : y < 5 ? 4 : y < 8 ? 3 : 2]);
  pixelText(ctx, 'BANK', sx + 8, sy + 3, '#4a2e10');
  ball(ctx, sx + 4, sy + 5, 2, 2, GOLD.slice(1));
  ball(ctx, sx + pw - 5, sy + 5, 2, 2, GOLD.slice(1));

  // Grand arched double door between two marble pillars, with steps
  const dcx = ox + 4 * TILE, dw = 22, dtop = base - 24;
  for (let y = dtop; y < base - 2; y++) for (let x = dcx - dw / 2; x < dcx + dw / 2; x++) {
    const ax = x + 0.5 - dcx, ay = dtop + 7 - y;
    if (y < dtop + 7 && (ax * ax) / 121 + (ay * ay) / 49 > 1) continue;
    const frame = Math.abs(ax) > dw / 2 - 2 || y < dtop + 1;
    let col = frame ? '#3a2412' : ((x - dcx + 20) % 4 === 0 ? '#4e3018' : '#7a4a26');
    if (Math.abs(ax) < 1) col = '#2a1a10';
    px(ctx, x, y, col);
  }
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(dcx - 3, base - 13, 1, 2); ctx.fillRect(dcx + 2, base - 13, 1, 2);
  marblePillar(ctx, dcx - dw / 2 - 7, wallTop - 1, base);
  marblePillar(ctx, dcx + dw / 2 + 2, wallTop - 1, base);
  for (let x = dcx - dw / 2 - 3; x < dcx + dw / 2 + 3; x++) { px(ctx, x, base - 2, MARBLE[2]); px(ctx, x, base - 1, MARBLE[1]); }

  for (const t of o.tellers || []) tellerWindow(ctx, ox + t * TILE, base, t);
}

// ---------- smithy ----------
function drawSmithyFront(ctx, ox, w, wallTop, base) {
  // Open-fronted workshop: dark interior, tool rack, workbench and a warm glow from the yard
  const x0 = ox + 5, x1 = ox + w - 5, y0 = wallTop + 3;
  for (let y = y0; y < base - 1; y++) for (let x = x0; x < x1; x++) {
    let col = (x - x0) % 6 === 0 ? '#1a120c' : '#2a1d14';
    if (y > base - 9) col = (x - x0) % 6 === 0 ? '#3a1c10' : '#5a2c16';
    px(ctx, x, y, col);
  }
  ctx.fillStyle = '#6a4424'; ctx.fillRect(x0 + 2, y0 + 3, x1 - x0 - 4, 1);
  // Hanging tools: sword, axe, hammer, tongs, repeated along the rack
  const tools = ['sword', 'axe', 'hammer', 'tongs'];
  for (let i = 0, x = x0 + 5; x < x1 - 4; i++, x += 9) {
    const t = tools[i % 4];
    ctx.fillStyle = '#8a8a9e';
    if (t === 'sword') { ctx.fillRect(x, y0 + 4, 1, 9); ctx.fillStyle = '#c0c0d0'; ctx.fillRect(x, y0 + 4, 1, 6); ctx.fillStyle = '#b8901a'; ctx.fillRect(x - 1, y0 + 10, 3, 1); }
    if (t === 'axe') { ctx.fillStyle = '#7a5030'; ctx.fillRect(x, y0 + 4, 1, 9); ctx.fillStyle = '#9a9aae'; ctx.fillRect(x + 1, y0 + 5, 3, 3); }
    if (t === 'hammer') { ctx.fillStyle = '#7a5030'; ctx.fillRect(x, y0 + 6, 1, 7); ctx.fillStyle = '#6a6a7a'; ctx.fillRect(x - 2, y0 + 4, 5, 2); }
    if (t === 'tongs') { ctx.fillStyle = '#4a4a56'; ctx.fillRect(x - 1, y0 + 4, 1, 9); ctx.fillRect(x + 1, y0 + 4, 1, 9); ctx.fillRect(x, y0 + 4, 1, 1); }
  }
  // Workbench
  ctx.fillStyle = '#7a5030'; ctx.fillRect(x0 + 2, base - 8, x1 - x0 - 4, 2);
  ctx.fillStyle = '#4e3018'; ctx.fillRect(x0 + 3, base - 6, 2, 5); ctx.fillRect(x1 - 5, base - 6, 2, 5);
  // Corner posts
  for (const px0 of [ox, ox + w - 5]) for (let y = wallTop; y < base; y++) {
    for (let i = 0; i < 5; i++) px(ctx, px0 + i, y, i === 0 ? '#3a2412' : i < 3 ? '#7a5030' : '#5a3a20');
  }
  // Hanging sign: an anvil on a board
  const sx = ox + w - 4, sy = wallTop + 2;
  ctx.fillStyle = '#3a2412'; ctx.fillRect(sx, sy - 2, 8, 1); ctx.fillRect(sx + 6, sy - 1, 1, 2);
  ctx.fillStyle = '#9a7048'; ctx.fillRect(sx + 2, sy + 1, 10, 8);
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(sx + 2, sy + 8, 10, 1);
  ctx.fillStyle = '#22222a'; ctx.fillRect(sx + 3, sy + 3, 8, 2); ctx.fillRect(sx + 6, sy + 5, 3, 1); ctx.fillRect(sx + 4, sy + 6, 7, 1);
}

// ---------- forge yard ----------
const FIREBRICK = ['#3a1a12', '#5a2a1e', '#74382a', '#8e4a34', '#a45e40'];
const IRON = ['#121218', '#24242e', '#3a3a48', '#58586a', '#8a8a9e', '#c0c0d0'];
const CLAY = ['#2a1a12', '#4a2e20', '#6a4430', '#8a5e42', '#a87a58'];

function fireColor(v) {
  if (v > 0.85) return '#fff4b0';
  if (v > 0.65) return '#ffd04a';
  if (v > 0.45) return '#ff9a2a';
  if (v > 0.25) return '#e0561a';
  if (v > 0.1) return '#8a2a0e';
  return '#3a0e06';
}

// A tall firebrick furnace with a roaring mouth, and a crucible of molten metal beside it.
function makeFurnace(o) {
  const c = canvas(58, 64), ctx = c.getContext('2d');
  const base = 60;
  shadow(ctx, 28, base - 1, 26, 5, 0.4);
  // Body, tapering toward the top
  for (let y = 18; y < base; y++) {
    const inset = y < 26 ? (26 - y) >> 1 : 0;
    for (let x = 4 + inset; x < 36 - inset; x++) {
      const row = Math.floor((y - 18) / 4), off = (row % 2) * 3;
      const mortar = (y - 18) % 4 === 3 || (x + off) % 6 === 5;
      const shadeR = x > 29 - inset;
      let v = rnd(Math.floor((x + off) / 6) * 7 + row * 31) * 0.5 + 0.45;
      if (shadeR) v -= 0.35;
      if (x < 7 + inset) v += 0.15;
      px(ctx, x, y, mortar ? (shadeR ? '#200e0a' : '#2e1610') : FIREBRICK[pickI(5, v, x, y)]);
    }
  }
  // Chimney stack with a sooty lip
  for (let y = 2; y < 20; y++) for (let x = 13; x < 27; x++) {
    const row = Math.floor(y / 4), off = (row % 2) * 3;
    const mortar = y % 4 === 3 || (x + off) % 6 === 5;
    px(ctx, x, y, mortar ? '#2a1410' : FIREBRICK[pickI(5, rnd(x * 3 + row * 17) * 0.4 + 0.3 - (x > 23 ? 0.25 : 0), x, y)]);
  }
  ctx.fillStyle = '#18100e'; ctx.fillRect(12, 1, 16, 3);
  ctx.fillStyle = '#3a2a24'; ctx.fillRect(12, 1, 16, 1);
  // Arched mouth: a stone surround, then the fire pixels the animation lights up
  const mouth = [];
  const mcx = 20, mtop = 34;
  for (let y = mtop - 2; y < base - 1; y++) for (let x = mcx - 11; x <= mcx + 11; x++) {
    const ax = x + 0.5 - mcx, ay = mtop + 8 - y;
    const outer = y >= mtop + 8 ? Math.abs(ax) <= 11 : (ax * ax) / 121 + (ay * ay) / 100 <= 1;
    const inner = y >= mtop + 8 ? Math.abs(ax) <= 8 : (ax * ax) / 64 + (ay * ay) / 64 <= 1;
    if (!outer) continue;
    if (inner) { mouth.push([x, y]); px(ctx, x, y, '#2a0a04'); }
    else px(ctx, x, y, (Math.floor(Math.atan2(ay, ax) * 3) % 2) ? '#7c7c88' : '#5e5e6a');
  }
  // Coal and ember bed along the bottom of the mouth
  for (let x = mcx - 8; x <= mcx + 8; x++) { px(ctx, x, base - 2, '#1a1010'); if (rnd(x) > 0.5) px(ctx, x, base - 3, '#2a1a14'); }
  // Crucible on an iron tripod
  ctx.fillStyle = IRON[1];
  for (let i = 0; i < 12; i++) { ctx.fillRect(40 + Math.round(i * 0.25), base - 2 - i, 1, 1); ctx.fillRect(54 - Math.round(i * 0.25), base - 2 - i, 1, 1); }
  ctx.fillRect(47, base - 12, 1, 10);
  ball(ctx, 47, 45, 7, 6, CLAY);
  ctx.fillStyle = '#1a0e0a'; ctx.beginPath(); ctx.ellipse(47, 40, 6.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  const molten = [];
  for (let y = 39; y <= 41; y++) for (let x = 42; x <= 52; x++) {
    if (((x + 0.5 - 47) / 5.2) ** 2 + ((y + 0.5 - 40) / 1.6) ** 2 <= 1) molten.push([x, y]);
  }
  // Coal bucket
  ball(ctx, 3, base - 5, 3, 3, IRON.slice(1, 5));
  ctx.fillStyle = '#101010'; ctx.fillRect(1, base - 8, 5, 1);

  const dx = o.x * TILE - 4, dy = (o.y + o.h) * TILE - base;
  return {
    img: c, x: dx, y: dy, sortY: (o.y + o.h) * TILE,
    anim(g, sx, sy, now) {
      const t = now / 1000;
      for (const [x, y] of mouth) {
        const depth = (y - mtop) / (base - mtop);
        const flick = vn(x * 0.5 + t * 3, y * 0.4 - t * 6);
        g.fillStyle = fireColor(depth * 0.75 + flick * 0.45 - Math.abs(x - mcx) / 30);
        g.fillRect(sx + x, sy + y, 1, 1);
      }
      for (const [x, y] of molten) {
        const v = 0.55 + vn(x * 0.7 + t * 1.5, y + t) * 0.45;
        g.fillStyle = fireColor(v);
        g.fillRect(sx + x, sy + y, 1, 1);
      }
      // A slow bubble on the molten surface
      const bp = (t * 0.7) % 1;
      if (bp < 0.3) { g.fillStyle = '#fff4b0'; g.fillRect(sx + 45 + Math.round(bp * 10), sy + 40, 1, 1); }
    },
    light: { x: dx + mcx, y: dy + base - 8, r: 70 },
    light2: { x: dx + 47, y: dy + 40, r: 30 },
    chimney: { x: dx + 20, y: dy + 1 },
  };
}

// A big steel anvil on a stone block, with a glowing hot bar on it and a hammer leaning beside.
const STEEL = ['#1a1c26', '#2e3240', '#4a5064', '#6e7690', '#9aa4c0', '#d4dcf0', '#ffffff'];
function makeAnvil(o) {
  const c = canvas(46, 40), ctx = c.getContext('2d');
  const base = 37;
  shadow(ctx, 23, base - 1, 20, 4.5, 0.45);
  // Dressed stone block it stands on
  for (let y = 25; y < base; y++) for (let x = 9; x < 37; x++) {
    let v = 0.55 - (x > 31 ? 0.25 : 0) + (y === 25 ? 0.3 : 0) + (rnd(x * 3 + y * 11) - 0.5) * 0.15;
    if ((y - 25) % 6 === 5 || (x + ((y - 25) / 6 | 0) * 5) % 10 === 9) v -= 0.3;
    px(ctx, x, y, ROCK[pickI(6, v, x, y)]);
  }
  // Steel anvil: foot, waist, face, long horn and square heel. Dark outline so it reads at a glance.
  const shape = (x0, x1, y0, y1, v) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const shade = x > x1 - 4 ? -0.3 : x < x0 + 2 ? 0.12 : 0;
      px(ctx, x, y, STEEL[pickI(7, v + shade - (y - y0) * 0.04, x, y)]);
    }
  };
  ctx.fillStyle = '#0a0a10';
  ctx.fillRect(9, 20, 28, 6); ctx.fillRect(15, 14, 16, 7); ctx.fillRect(5, 8, 36, 7); ctx.fillRect(0, 9, 6, 4);
  shape(10, 35, 21, 24, 0.4);       // foot
  shape(16, 29, 15, 20, 0.35);      // waist
  shape(6, 39, 9, 13, 0.62);        // body under the face
  for (let i = 0; i < 6; i++) shape(i, 5, 10 - (i > 2 ? 1 : 0), 11 + (i > 3 ? 1 : 0), 0.6); // horn tapering to a point
  for (let x = 1; x <= 39; x++) { px(ctx, x, 9, STEEL[6]); px(ctx, x, 10, STEEL[5]); } // polished face catching the light
  ctx.fillStyle = '#0a0a10'; ctx.fillRect(33, 10, 2, 2); // hardy hole
  // Hammer leaning on the block
  ctx.fillStyle = '#8a5a30';
  for (let i = 0; i < 14; i++) { ctx.fillRect(38 + Math.round(i * 0.3), base - 2 - i, 2, 1); }
  shape(39, 45, 19, 22, 0.55);
  const bar = [];
  for (let y = 6; y <= 8; y++) for (let x = 15; x <= 28; x++) bar.push([x, y]);

  const dx = o.x * TILE + 16 - 23, dy = (o.y + o.h) * TILE - 1 - base;
  return {
    img: c, x: dx, y: dy, sortY: (o.y + o.h) * TILE - 1,
    anim(g, sx, sy, now) {
      const t = now / 1000;
      const glow = 0.62 + Math.sin(t * 2.2) * 0.15;
      for (const [x, y] of bar) {
        g.fillStyle = fireColor(glow + (y === 6 ? 0.2 : y === 8 ? -0.15 : 0) - Math.abs(x - 21.5) / 30);
        g.fillRect(sx + x, sy + y, 1, 1);
      }
      // Every couple of seconds, a shower of sparks as if just struck
      const cycle = t % 2.4;
      if (cycle < 0.5) {
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + (rnd(i * 7 + Math.floor(t / 2.4)) - 0.5) * 2.4;
          const sp = 18 + rnd(i * 3 + Math.floor(t / 2.4)) * 22;
          const k = cycle / 0.5;
          const x = 21 + Math.cos(a) * sp * k, y = 6 + Math.sin(a) * sp * k + k * k * 14;
          g.fillStyle = k < 0.5 ? '#fff4b0' : '#ff9a2a';
          g.fillRect(Math.round(sx + x), Math.round(sy + y), 1, 1);
        }
      }
    },
    light: { x: dx + 21, y: dy + 7, r: 34 },
  };
}

// An outdoor stone cooking range: fire in an arched mouth, an iron top with a bubbling pot.
function makeRange(o) {
  const c = canvas(40, 36), ctx = c.getContext('2d');
  const base = 33;
  shadow(ctx, 20, base - 1, 19, 4, 0.4);
  // Stone body
  for (let y = 14; y < base; y++) for (let x = 3; x < 37; x++) {
    const row = Math.floor((y - 14) / 5), off = (row % 2) * 4;
    const mortar = (y - 14) % 5 === 4 || (x + off) % 8 === 7;
    let v = rnd(Math.floor((x + off) / 8) * 5 + row * 13) * 0.35 + 0.5 - (x > 31 ? 0.3 : 0) + (x < 5 ? 0.15 : 0);
    px(ctx, x, y, mortar ? '#2c2c36' : ROCK[pickI(6, v, x, y)]);
  }
  // Iron cooktop
  ctx.fillStyle = IRON[1]; ctx.fillRect(1, 11, 38, 4);
  ctx.fillStyle = IRON[4]; ctx.fillRect(1, 11, 38, 1);
  ctx.fillStyle = IRON[3]; ctx.fillRect(2, 12, 36, 1);
  // Fire mouth
  const mouth = [];
  const mcx = 13;
  for (let y = 19; y < base - 1; y++) for (let x = mcx - 7; x <= mcx + 7; x++) {
    const ax = x + 0.5 - mcx, ay = 24 - y;
    const outer = y >= 24 ? Math.abs(ax) <= 7 : (ax * ax) / 49 + (ay * ay) / 30 <= 1;
    const inner = y >= 24 ? Math.abs(ax) <= 5 : (ax * ax) / 25 + (ay * ay) / 20 <= 1;
    if (!outer) continue;
    if (inner) { mouth.push([x, y]); px(ctx, x, y, '#2a0a04'); } else px(ctx, x, y, '#1a1a22');
  }
  // Oven door on the right
  ctx.fillStyle = IRON[1]; ctx.fillRect(24, 19, 10, 10);
  ctx.fillStyle = IRON[3]; ctx.fillRect(25, 20, 8, 8);
  ctx.fillStyle = IRON[4]; ctx.fillRect(25, 20, 8, 1);
  ctx.fillStyle = GOLD[3]; ctx.fillRect(31, 23, 1, 2);
  // Pot on the cooktop
  ball(ctx, 27, 7, 6, 4.5, IRON.slice(1, 6));
  ctx.fillStyle = '#101014'; ctx.fillRect(21, 3, 13, 2);
  ctx.fillStyle = IRON[4]; ctx.fillRect(21, 3, 13, 1);
  // Small frying pan
  ctx.fillStyle = IRON[1]; ctx.beginPath(); ctx.ellipse(10, 10, 5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(0, 9, 5, 1);
  px(ctx, 9, 9, '#e8c878'); px(ctx, 11, 9, '#e8c878');

  const dx = o.x * TILE + 16 - 20, dy = (o.y + o.h) * TILE - 1 - base;
  return {
    img: c, x: dx, y: dy, sortY: (o.y + o.h) * TILE - 1,
    anim(g, sx, sy, now) {
      const t = now / 1000;
      for (const [x, y] of mouth) {
        const depth = (y - 19) / (base - 19);
        g.fillStyle = fireColor(depth * 0.8 + vn(x * 0.6 + t * 3, y * 0.5 - t * 6) * 0.4 - Math.abs(x - mcx) / 20);
        g.fillRect(sx + x, sy + y, 1, 1);
      }
      // Bubbles in the pot
      if ((t * 1.3) % 1 < 0.4) { g.fillStyle = '#e0e8f0'; g.fillRect(sx + 24 + Math.floor((t * 3) % 6), sy + 3, 1, 1); }
    },
    light: { x: dx + mcx, y: dy + 26, r: 30 },
    chimney: { x: dx + 27, y: dy + 2 },
  };
}

// Elder Maren: white hair, a violet robe and a staff topped with a green stone.
function makeElder(o) {
  const c = canvas(20, 26), ctx = c.getContext('2d');
  const P = {
    x: '#1a1018', h: '#c8c8d4', H: '#f2f2f8', s: '#f0c8a0', S: '#c08a68', e: '#201018',
    t: '#7a4aa8', T: '#4e2e7a', u: '#a070d0', a: '#d8aa2a', y: '#fff4b0', l: '#6a3e94', L: '#4e2e7a', o: '#3a2414',
  };
  shadow(ctx, 9, 23, 6, 2.2);
  HERO.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      // Robe: fill the gap between the legs so it reads as one long garment
      px(ctx, i + 2, j + 4, P[ch]);
    });
  });
  for (let y = 18; y <= 20; y++) for (let x = 7; x <= 10; x++) px(ctx, x, y, y === 20 ? '#3a2414' : P.l);
  // Beard
  for (const [x, y] of [[6, 11], [7, 11], [8, 11], [9, 11], [10, 11], [7, 12], [8, 12], [9, 12], [8, 13]]) px(ctx, x, y, '#e8e8f0');
  // Staff
  ctx.fillStyle = '#6a4424'; ctx.fillRect(17, 6, 1, 18);
  ctx.fillStyle = '#8a5a30'; ctx.fillRect(16, 6, 1, 18);
  ball(ctx, 16.5, 4, 2.2, 2.2, ['#0e4a2a', '#1a7a44', '#3ac070', '#a0f0c0']);
  const dx = o.x * TILE + 8 - 9, dy = o.y * TILE + 14 - 23;
  return {
    img: c, x: dx, y: dy, sortY: o.y * TILE + 14,
    anim(g, sx, sy, now) {
      // The staff stone pulses softly
      if (Math.sin(now / 400) > 0.6) { g.fillStyle = '#d8ffe8'; g.fillRect(sx + 16, sy + 3, 1, 1); }
    },
  };
}

function makeWell() {
  const c = canvas(40, 40), ctx = c.getContext('2d');
  shadow(ctx, 22, 33, 15, 4);
  ball(ctx, 20, 28, 14, 7, ROCK);
  ball(ctx, 20, 27, 10, 4.5, ['#0e1a2a', '#14283e', '#1f3a58']);
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(7, 8, 2, 20); ctx.fillRect(31, 8, 2, 20);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(8, 8, 1, 20); ctx.fillRect(32, 8, 1, 20);
  for (let y = 0; y < 7; y++) for (let x = -2; x < 44 - 2; x++) {
    const w = 18 + y * 2.5;
    if (Math.abs(x - 20) > w / 2) continue;
    px(ctx, x, 2 + y, ROOFS.house0[pickI(5, 0.9 - y / 8 - (x > 26 ? 0.15 : 0), x, y)]);
  }
  ctx.fillStyle = '#7a5232'; ctx.fillRect(9, 14, 22, 2);
  ctx.fillStyle = '#c8b27a'; ctx.fillRect(19, 16, 1, 6);
  ball(ctx, 19.5, 23, 2.5, 2, ['#3a2412', '#5a3a20', '#7a5232']);
  return { img: c, ax: 20, ay: 33 };
}

// An ore rock. Full rocks show their ore; emptied ones are bare stone.
const BOULDER_STONE = ['#1e1a1a', '#342c2a', '#4a403c', '#625650', '#7c706a', '#9a8e86'];
const BOULDER_DEEP = ['#12141c', '#1c2030', '#2a3042', '#3a4256', '#4c566c', '#64708a'];
let BOULDER = BOULDER_STONE;
function makeRock(type, v, empty) {
  BOULDER = type === 'deepcrystal' ? BOULDER_DEEP : BOULDER_STONE;   // the Deeps' rock is darker and bluer
  const c = canvas(26, 22), ctx = c.getContext('2d');
  shadow(ctx, 13, 19, 11, 3, 0.45);
  const s = 0.92 + v * 0.06;
  ball(ctx, 13, 12, 10.5 * s, 8 * s, BOULDER, 0.05);
  ball(ctx, 7 + v, 15, 5.5, 4, BOULDER.slice(0, 5), 0.05);
  ball(ctx, 19 - v, 15.5, 4.5, 3.5, BOULDER.slice(0, 5), 0.05);
  // cracks
  ctx.fillStyle = BOULDER[0];
  for (const [x, y] of [[11, 8], [12, 9], [12, 10], [13, 11], [17, 13], [18, 14], [8, 15]]) ctx.fillRect(x, y, 1, 1);
  if (!empty && type === 'copper') {
    // fat veins of ore, bright on top
    for (const [x, y, w, h] of [[7, 7, 4, 3], [15, 8, 4, 3], [11, 13, 3, 3], [4, 14, 3, 2], [19, 14, 3, 2], [13, 5, 2, 2]]) {
      ctx.fillStyle = COPPER[1]; ctx.fillRect(x, y + 1, w, h);
      ctx.fillStyle = COPPER[3]; ctx.fillRect(x, y, w, h - 1);
      ctx.fillStyle = COPPER[5]; ctx.fillRect(x, y, Math.max(1, w - 2), 1);
    }
    ctx.fillStyle = '#4ab08a'; ctx.fillRect(16, 10, 1, 1); ctx.fillRect(8, 9, 1, 1);   // specks of green
  } else if (!empty && type === 'frost') {
    // pale blue frost-iron crystals pushing out of a snow-capped rock
    const ICE = ['#1e3a5a', '#3a6a98', '#6aa0d0', '#a8d8f8', '#e8f8ff'];
    for (const [x, y, w, h] of [[6, 6, 3, 5], [12, 4, 3, 7], [17, 7, 3, 4], [9, 12, 2, 3]]) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(ctx, x + i, y + j, ICE[Math.min(4, (i === 0 ? 3 : i === w - 1 ? 1 : 2) + (j === 0 ? 1 : 0))]);
      px(ctx, x + 1, y - 1, ICE[4]);
    }
    for (let x = 5; x < 22; x++) if (rnd(x * 3.1) > 0.35) px(ctx, x, 4 + Math.round(Math.abs(x - 13) / 3), '#f4f8ff');
  } else if (!empty && type === 'ember') {
    // ember ore: cracks in the boulder glowing red-hot, with bright orange nuggets
    const EMB = ['#5a1006', '#a02a0a', '#e8641a', '#ffa840', '#fff0b0'];
    for (const [x, y] of [[8, 9], [9, 10], [10, 10], [11, 11], [15, 7], [16, 8], [16, 9], [17, 10], [12, 14], [13, 15], [6, 15], [19, 14]]) px(ctx, x, y, EMB[2]);
    for (const [x, y, w, h] of [[7, 7, 3, 2], [14, 5, 3, 2], [17, 11, 2, 2], [10, 13, 3, 2], [5, 13, 2, 2]]) {
      ctx.fillStyle = EMB[1]; ctx.fillRect(x, y + 1, w, h);
      ctx.fillStyle = EMB[3]; ctx.fillRect(x, y, w, h - 1);
      px(ctx, x, y, EMB[4]);
    }
  } else if (!empty && type === 'deepcrystal') {
    // violet and cyan crystal spikes breaking out of the dark boulder, leaning outward
    const VIO = ['#2a1648', '#4a2a7a', '#7a4ab8', '#b088e8', '#f0e0ff'], CY = ['#0e3a4a', '#1a6a80', '#2aa8c0', '#7ae4f4', '#e8ffff'];
    for (const [x, base, h, lean, P] of [[6, 13, 8, -1, VIO], [10, 12, 12, 0, CY], [14, 11, 10, 1, VIO], [18, 13, 7, 1, CY], [8, 17, 4, -1, CY]]) {
      for (let k = 0; k < h; k++) {
        const w = Math.max(1, Math.round(3 * (1 - k / h) + 0.5)), xx = x + Math.round(lean * k / 4);
        for (let i = 0; i < w; i++) px(ctx, xx + i, base - k, P[Math.min(4, i === 0 ? 3 : i === w - 1 ? 1 : 2)]);
      }
      px(ctx, x + Math.round(lean * (h - 1) / 4), base - h, P[4]);
    }
    for (const [x, y] of [[5, 16], [20, 16], [12, 15]]) px(ctx, x, y, '#4ac8d8');
  } else if (!empty && type === 'essence') {
    // pale crystals breaking out of the top
    for (const [x, h, w] of [[8, 8, 2], [12, 11, 3], [16, 7, 2], [5, 5, 2]]) {
      for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
        const top = 11 - y;
        px(ctx, x + i, top, ESSENCE[Math.min(4, 1 + i + (y > h - 3 ? 2 : 0))]);
      }
      px(ctx, x, 11 - h + 1, ESSENCE[4]);
    }
  }
  return { img: c, ax: 13, ay: 19 };
}

function makeBench(o) {
  const c = canvas(28, 26), ctx = c.getContext('2d');
  const base = 23;
  shadow(ctx, 14, base, 13, 3, 0.4);
  // legs
  ctx.fillStyle = '#3a2412';
  for (const x of [3, 23]) ctx.fillRect(x, 13, 2, base - 13);
  ctx.fillStyle = '#2a1a0c'; ctx.fillRect(4, 18, 20, 1);
  // top, plank by plank
  for (let y = 9; y < 14; y++) for (let x = 1; x < 27; x++) {
    const plank = Math.floor((x - 1) / 9);
    px(ctx, x, y, y === 9 ? '#c09060' : y === 13 ? '#4a2e14' : (x - 1) % 9 === 8 ? '#5a3a20' : ['#8a5a30', '#7a5028', '#946236'][plank]);
  }
  // a log waiting to be worked
  for (let x = 4; x < 13; x++) for (let y = 5; y < 9; y++) px(ctx, x, y, y === 5 ? '#6a4420' : y === 8 ? '#241608' : '#4a2e14');
  ctx.fillStyle = '#c09060'; ctx.fillRect(13, 5, 2, 4); px(ctx, 13, 6, '#7a5432');
  // a finished handle and a hand saw
  ctx.fillStyle = '#b08050'; ctx.fillRect(16, 7, 8, 1); ctx.fillStyle = '#7a5232'; ctx.fillRect(16, 8, 8, 1);
  ctx.fillStyle = '#a0a0aa'; ctx.fillRect(17, 3, 7, 2); ctx.fillStyle = '#5e5e6a'; ctx.fillRect(17, 5, 7, 1);
  ctx.fillStyle = '#7a3c18'; ctx.fillRect(24, 3, 2, 3);
  // shavings
  for (const [x, y] of [[6, 21], [9, 22], [20, 21], [15, 22]]) px(ctx, x, y, '#d8b07a');
  return { img: c, x: o.x * TILE + 8 - 14, y: o.y * TILE + 15 - base, sortY: o.y * TILE + 15 };
}

// Townsfolk: drawn like players, standing still, each with their own look.
function makeFolk(o) {
  const img = oldHeroSprite(o.look, 0, {});
  const c = canvas(18, 24), ctx = c.getContext('2d');
  shadow(ctx, 9, 21, 6, 2.2);
  ctx.drawImage(img, 2, 1);
  if (o.dress) dressFolk(ctx, o.dress);   // stage 7: hats and finery
  return { img: c, x: o.x * TILE + 8 - 9, y: o.y * TILE + 14 - 21, sortY: o.y * TILE + 14 };
}

// A market stall: a table under a striped awning, goods on top (bare once robbed).
function makeStall(o, bare) {
  const c = canvas(30, 34), ctx = c.getContext('2d');
  const stripe = o.type === 'bakery' ? ['#c8403a', '#f4e8d8'] : ['#2a6ab0', '#e8f0f8'];
  shadow(ctx, 15, 31, 14, 3);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(3, 8, 2, 24); ctx.fillRect(25, 8, 2, 24);
  // table
  for (let y = 20; y < 30; y++) for (let x = 1; x < 29; x++) px(ctx, x, y, y === 20 ? '#c09060' : y < 23 ? '#8a5a30' : y === 29 ? '#3a2412' : (x % 7 === 0 ? '#5a3a20' : '#6a4424'));
  // awning with a scalloped edge
  for (let y = 2; y < 10; y++) for (let x = 0; x < 30; x++) {
    if (y === 9 && x % 5 === 0) continue;
    px(ctx, x, y, stripe[Math.floor(x / 5) % 2] === stripe[0] ? (y < 4 ? '#e8645a' : stripe[0]) : (y < 4 ? '#ffffff' : stripe[1]));
  }
  if (o.type !== 'bakery') for (let x = 0; x < 30; x++) if (Math.floor(x / 5) % 2 === 0) for (let y = 2; y < 10; y++) px(ctx, x, y, y < 4 ? '#4a8ad0' : stripe[0]);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(0, 10, 30, 1);
  if (!bare) {
    if (o.type === 'bakery') {
      for (const [x, y] of [[4, 17], [11, 16], [18, 17], [8, 19], [15, 19], [22, 19]]) {
        ball(ctx, x + 3, y, 3.5, 2.2, ['#6a3a14', '#a0622a', '#d09048', '#f0c078']);
        px(ctx, x + 2, y - 1, '#fff0c0');
      }
    } else {
      for (const [x, y] of [[3, 18], [12, 17], [19, 18], [8, 19.5]]) {
        ball(ctx, x + 4, y, 4.5, 1.6, ['#2c4630', '#46663e', '#6e8a4e', '#a6b874']);
        px(ctx, x, Math.round(y) - 1, '#46663e'); px(ctx, x, Math.round(y) + 1, '#46663e'); px(ctx, x + 7, Math.round(y) - 1, '#101018');
      }
      for (let x = 2; x < 28; x += 3) px(ctx, x, 21, '#e8f4ff');   // crushed ice
    }
  }
  return { img: c, x: o.x * TILE + 8 - 15, y: o.y * TILE + 15 - 31, sortY: o.y * TILE + 15 };
}

// A small rowing boat pulled up on the island's shore.
function makeBoat(o) {
  const c = canvas(30, 16), ctx = c.getContext('2d');
  shadow(ctx, 15, 13, 13, 2.5, 0.25);
  for (let y = 4; y < 13; y++) for (let x = 1; x < 29; x++) {
    const t = (y - 4) / 9, half = 13.5 - t * t * 8;
    if (Math.abs(x - 14.5) > half) continue;
    px(ctx, x, y, y === 4 ? '#c09060' : y === 5 ? '#4a2e14' : y < 8 ? '#8a5a30' : y === 8 ? '#5a3a20' : '#6a4424');
  }
  ctx.fillStyle = '#3a2412'; ctx.fillRect(9, 5, 2, 3); ctx.fillRect(18, 5, 2, 3);   // seats
  ctx.fillStyle = '#b08050'; for (let i = 0; i < 12; i++) ctx.fillRect(4 + i, 1 + Math.round(i / 3), 1, 1);   // an oar
  return { img: c, x: o.x * TILE + 8 - 15, y: o.y * TILE + 14 - 13, sortY: o.y * TILE + 14 };
}

// The cinder door: a low iron door set in the black rock, cracks glowing like coals.
function makeDoor(o) {
  const c = canvas(24, 36), ctx = c.getContext('2d');
  for (let y = 0; y < 36; y++) for (let x = 0; x < 24; x++) {
    const dx = (x - 12) / 12, dy = (y - 36) / 36;
    if (dx * dx + dy * dy > 1) continue;
    px(ctx, x, y, PAL_HEX.wall[pickI(4, 0.15 + vn(x / 3, y / 3) * 0.4, x, y)]);
  }
  for (let y = 10; y < 36; y++) for (let x = 5; x < 19; x++) {
    const dx = (x + 0.5 - 12) / 7, dy = (y - 36) / 26;
    if (dx * dx + dy * dy > 1) continue;
    px(ctx, x, y, x === 5 || x === 18 ? '#1a1010' : (y % 6 === 0 ? '#2a1c18' : '#3a2620'));
  }
  // glowing seams and a handle
  for (const [x, y] of [[9, 16], [10, 17], [10, 18], [11, 19], [14, 22], [15, 23], [14, 24], [8, 27], [9, 28], [16, 30], [12, 13]]) {
    px(ctx, x, y, '#ff8a2a'); px(ctx, x, y - 1, '#ffd080');
  }
  ctx.fillStyle = '#c8a070'; ctx.fillRect(15, 25, 2, 2);
  return { img: c, x: o.x * TILE + 8 - 12, y: (o.y + 1) * TILE - 36, sortY: (o.y + 1) * TILE - 1,
    light: { x: o.x * TILE + 8, y: o.y * TILE + 4, r: 20 } };
}

// Stage 7: the Emberwall's great gate, two leaves of black iron bars set in the wall, hot light behind.
// Each half is drawn on its own tile; together they make one arch.
function makeGate(o) {
  const c = canvas(16, 30), ctx = c.getContext('2d');
  const left = o.half === 0;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 16; x++) {
    // the arch: a half-ellipse across both tiles
    const gx = left ? x : x + 16, dx = (gx - 16) / 15, dy = (y - 30) / 26;
    if (dx * dx + dy * dy > 1) continue;
    px(ctx, x, y, dy * dy + dx * dx > 0.8 ? '#1a1010' : y > 20 ? '#7a2a0e' : y > 12 ? '#4a1a0c' : '#2a120a');
  }
  // the bars, with a cross-brace and rivets
  for (let x = left ? 2 : 1; x < 16; x += 3) for (let y = 6; y < 30; y++) {
    const gx = left ? x : x + 16, dx = (gx - 16) / 15, dy = (y - 30) / 26;
    if (dx * dx + dy * dy <= 0.92) px(ctx, x, y, x % 2 ? '#3a3438' : '#5a5258');
  }
  for (const yy of [14, 22]) for (let x = 0; x < 16; x++) {
    const gx = left ? x : x + 16, dx = (gx - 16) / 15, dy = (yy - 30) / 26;
    if (dx * dx + dy * dy <= 0.92) { px(ctx, x, yy, '#4a4448'); if (x % 4 === 1) px(ctx, x, yy, '#8a7e80'); }
  }
  if (left) { ctx.fillStyle = '#c8a070'; ctx.fillRect(14, 18, 2, 2); }
  return { img: c, x: o.x * TILE, y: (o.y + 1) * TILE - 30, sortY: (o.y + 1) * TILE - 1,
    light: left ? { x: (o.x + 1) * TILE, y: o.y * TILE + 8, r: 26 } : null };
}
// A fallen stretch of old wall in the Ashen Reach ruins
function makeRuin(o) {
  const c = canvas(16, 22), ctx = c.getContext('2d');
  const h = [14, 9, 18, 11][o.v % 4];
  shadow(ctx, 9, 20, 8, 2.5);
  for (let y = 22 - h; y < 21; y++) for (let x = 1; x < 15; x++) {
    const row = Math.floor((y - (22 - h)) / 4), bx = (x + (row % 2) * 3) % 6;
    const top = y < 22 - h + 2 + ((x * 5 + o.v) % 3);
    if (top && y < 22 - h + 2) continue;   // a broken, uneven top
    px(ctx, x, y, bx === 0 || (y - (22 - h)) % 4 === 3 ? '#2a2422' : x < 4 ? '#7a6e66' : x > 11 ? '#4a403a' : '#625850');
  }
  for (const [x, y] of [[3, 21], [13, 21], [15, 20]]) px(ctx, x, y, '#5a5048');   // rubble
  return { img: c, x: o.x * TILE, y: (o.y + 1) * TILE - 22, sortY: (o.y + 1) * TILE - 2 };
}
// A locked chest left in the ruins: dark wood, iron bands and a heavy lock
function makeChest(o) {
  const c = canvas(18, 16), ctx = c.getContext('2d');
  shadow(ctx, 9, 14, 8, 2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(2, 6, 14, 8);
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(2, 3, 14, 4);
  ctx.fillStyle = '#7a5232'; ctx.fillRect(3, 3, 12, 1);
  ctx.fillStyle = '#2a2a30'; ctx.fillRect(4, 3, 2, 11); ctx.fillRect(12, 3, 2, 11); ctx.fillRect(2, 7, 14, 1);
  ctx.fillStyle = '#8a8a96'; ctx.fillRect(8, 7, 2, 3);
  px(ctx, 8, 9, '#1a1a20');
  return { img: c, x: o.x * TILE + 8 - 9, y: o.y * TILE + 14 - 14, sortY: o.y * TILE + 14 };
}

// The mouth of the deeper tunnels: a dark arch in the rock with a timber frame.
// Rune colours: dark to bright, used for altars and rune icons.
const RUNE_COLS = {
  verdant: ['#1a4a1a', '#2e7a2a', '#5ab040', '#a8e878'], leaf_rune: ['#1a4a1a', '#2e7a2a', '#5ab040', '#a8e878'],
  stone: ['#4a3420', '#7a5a34', '#b08850', '#e8c88a'], earth_rune: ['#4a3420', '#7a5a34', '#b08850', '#e8c88a'],
  frost: ['#1a3a6a', '#3a6ab0', '#78b0e8', '#d0ecff'], frost_rune: ['#1a3a6a', '#3a6ab0', '#78b0e8', '#d0ecff'],
  tide: ['#0e3a5a', '#1a6a9a', '#3aa0d8', '#a8e4ff'], ember: ['#5a1a08', '#a03a10', '#f07a20', '#ffd080'],
  summon: ['#0e4a44', '#1a7a6a', '#3ac0a8', '#b0fff0'],
};
// An altar: a squat standing stone with a glowing rune carved in its face.
function makeAltar(o) {
  const c = canvas(24, 32), ctx = c.getContext('2d');
  const cx = 12, by = 28, col = RUNE_COLS[o.type] || RUNE_COLS.stone;
  shadow(ctx, cx + 2, by, 10, 3);
  for (let y = by - 4; y <= by; y++) for (let x = -9; x <= 9; x++) px(ctx, cx + x, y, ROCK[x < -5 ? 4 : x > 5 ? 1 : 2]);
  for (let y = by - 22; y < by - 4; y++) for (let x = -6; x <= 6; x++) {
    if (y === by - 22 && Math.abs(x) > 4) continue;
    const v = (x < -3 ? 4 : x > 3 ? 1 : 3) + (rnd(x * 5 + y * 3) > 0.85 ? -1 : 0);
    px(ctx, cx + x, y, ROCK[Math.max(0, v)]);
  }
  // The rune: a diamond with a cross, bright in the middle
  for (const [x, y, k] of [[0, -18, 3], [-1, -17, 2], [1, -17, 2], [-2, -16, 2], [2, -16, 2], [0, -16, 3], [-1, -15, 2], [1, -15, 2],
    [0, -14, 3], [0, -13, 2], [0, -12, 1], [-1, -11, 1], [1, -11, 1]]) px(ctx, cx + x, by + y, col[k]);
  return { img: c, x: o.x * TILE + 8 - cx, y: o.y * TILE + 14 - by, sortY: o.y * TILE + 14,
    light: { x: o.x * TILE + 8, y: o.y * TILE - 2, r: 22, col: col[2] } };
}

function makeCave(o) {
  const w = o.w * TILE, h = o.h * TILE + 6;
  const c = canvas(w + 8, h), ctx = c.getContext('2d');
  // rock around the opening
  for (let y = 0; y < h; y++) for (let x = 0; x < w + 8; x++) {
    const dx = (x - (w + 8) / 2) / ((w + 8) / 2), dy = (y - h) / h;
    if (dx * dx + dy * dy > 1) continue;
    px(ctx, x, y, PAL_HEX.wall[pickI(6, 0.25 + vn(x / 3, y / 3) * 0.5, x, y)]);
  }
  // the dark opening
  const cx = (w + 8) / 2;
  for (let y = 8; y < h; y++) for (let x = 0; x < w + 8; x++) {
    const dx = (x - cx) / 10, dy = (y - h) / (h - 8);
    if (dx * dx + dy * dy < 1) px(ctx, x, y, y < 14 ? '#0e0a0c' : '#060406');
  }
  // timber frame
  ctx.fillStyle = '#4a2e14';
  ctx.fillRect(cx - 12, 10, 3, h - 10); ctx.fillRect(cx + 9, 10, 3, h - 10);
  ctx.fillRect(cx - 13, 8, 26, 3);
  ctx.fillStyle = '#7a5028';
  ctx.fillRect(cx - 12, 10, 1, h - 10); ctx.fillRect(cx + 9, 10, 1, h - 10); ctx.fillRect(cx - 13, 8, 26, 1);
  // rails running in
  ctx.fillStyle = '#5e5e6a';
  ctx.fillRect(cx - 5, h - 8, 1, 8); ctx.fillRect(cx + 4, h - 8, 1, 8);
  return { img: c, x: o.x * TILE - 4, y: (o.y + o.h) * TILE - h, sortY: (o.y + o.h) * TILE - 1 };
}

function makeLantern(o) {
  const c = canvas(10, 24), ctx = c.getContext('2d');
  shadow(ctx, 5, 22, 3, 1);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(4, 6, 2, 16);
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(4, 6, 1, 16);
  ctx.fillStyle = '#24242e'; ctx.fillRect(2, 1, 6, 1); ctx.fillRect(2, 7, 6, 1);
  ctx.fillStyle = '#ffcf6a'; ctx.fillRect(3, 2, 4, 5);
  ctx.fillStyle = '#fff4c0'; ctx.fillRect(4, 3, 2, 3);
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 5, y: y - 22, sortY: y, light: { x, y: y - 18, r: 22 } };
}

// A pyre of the old gods: a ring of stones round a stack of logs, burning gold (Aunra) or pale blue (Vell)
const PYRE_FIRE = { aunra: ['#8a2a08', '#e86a1a', '#ffb43a', '#fff0b0'], vell: ['#1a4a6a', '#3a9ad0', '#8ae0ff', '#f0ffff'] };
function makePyre(o) {
  const c = canvas(28, 34), ctx = c.getContext('2d');
  const cx = 14, by = 30, F = PYRE_FIRE[o.type] || PYRE_FIRE.aunra;
  shadow(ctx, cx, by, 12, 3);
  for (let a = 0; a < 12; a++) {                                         // stone ring
    const x = cx + Math.round(Math.cos(a / 12 * Math.PI * 2) * 11), y = by - 3 + Math.round(Math.sin(a / 12 * Math.PI * 2) * 3);
    ball(ctx, x, y, 2, 1.6, ROCK, 0.1);
  }
  for (const [x0, y0, x1, y1] of [[5, 26, 23, 22], [5, 22, 23, 26], [7, 20, 21, 20]]) {   // crossed logs
    const n = 20;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      px(ctx, x, y, '#5a3a1e'); px(ctx, x, y + 1, '#3a2412');
    }
  }
  for (let y = 4; y < 22; y++) {                                         // the flame
    const w = Math.max(0, (22 - y) * 0.45 * Math.sin((y - 3) / 19 * Math.PI) + 1.5);
    for (let x = -w; x <= w; x++) {
      const r = Math.abs(x) / (w + 0.01);
      const k = r < 0.3 && y > 10 ? 3 : r < 0.6 ? 2 : r < 0.85 ? 1 : 0;
      if (rnd(x * 13 + y * 7 + o.x) < 0.12 && k < 2) continue;
      px(ctx, Math.round(cx + x + Math.sin(y * 0.7) * 1.2), y, F[k]);
    }
  }
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - cx, y: y - by, sortY: y, light: { x, y: y - 14, r: 34, col: F[2] }, chimney: { x: x, y: y - 26 } };
}
// A straw archery target on a little wooden stand
function makeTarget(o) {
  const c = canvas(16, 24), ctx = c.getContext('2d');
  shadow(ctx, 8, 22, 5, 1.5);
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(3, 12, 2, 10); ctx.fillRect(11, 12, 2, 10);
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
    const d = Math.hypot(x - 7, y - 7);
    if (d > 7) continue;
    px(ctx, x + 1, y + 1, d < 1.6 ? '#d83a2a' : d < 3.2 ? '#f4ecd0' : d < 4.8 ? '#d83a2a' : d < 6.2 ? '#e8c870' : '#b08a3a');
  }
  ctx.fillStyle = '#e8e0c8'; ctx.fillRect(10, 4, 4, 1); ctx.fillRect(5, 10, 3, 1);   // arrows stuck in it
  px(ctx, 14, 3, '#ffffff'); px(ctx, 4, 9, '#ffffff');
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 8, y: y - 22, sortY: y };
}

// Stage 7: the Port Saltmere market board: a wide notice board on two posts, pinned with notes
function makeMarketBoard(o) {
  const c = canvas(28, 30), ctx = c.getContext('2d');
  shadow(ctx, 14, 27, 11, 2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(3, 8, 3, 20); ctx.fillRect(22, 8, 3, 20);   // posts
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(3, 8, 1, 20); ctx.fillRect(22, 8, 1, 20);
  ctx.fillStyle = '#2e1c0e'; ctx.fillRect(0, 2, 28, 3);                                  // little roof
  ctx.fillStyle = '#6a4224'; ctx.fillRect(1, 1, 26, 2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(1, 5, 26, 15);                                 // frame
  for (let y = 0; y < 13; y++) for (let x = 0; x < 24; x++) px(ctx, 2 + x, 6 + y, (x + y * 3) % 7 === 0 ? '#8a6a44' : '#a07c50');
  // Pinned notes: parchment with scribbled lines and a coloured pin
  const notes = [[3, 7, 6, 6, '#d83a2a'], [11, 8, 6, 7, '#3a7ad8'], [19, 7, 6, 5, '#e8c040'], [5, 14, 5, 4, '#4aa84a'], [16, 13, 7, 5, '#c050c0']];
  for (const [nx, ny, nw, nh, pin] of notes) {
    ctx.fillStyle = '#efe4c4'; ctx.fillRect(nx, ny, nw, nh);
    ctx.fillStyle = '#cdbf98'; ctx.fillRect(nx, ny + nh - 1, nw, 1);
    ctx.fillStyle = '#6a5a40';
    for (let ly = ny + 2; ly < ny + nh - 1; ly += 2) ctx.fillRect(nx + 1, ly, nw - 2, 1);
    px(ctx, nx + (nw >> 1), ny, pin);
  }
  // A coin hung from the corner, so it reads as a place to trade
  ctx.fillStyle = '#c89a20'; ctx.fillRect(23, 18, 4, 4);
  ctx.fillStyle = '#f4d860'; ctx.fillRect(24, 18, 2, 3);
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 14, y: y - 27, sortY: y };
}

// Stage 8: a cluster of pale teal glowcaps on the cave floor. picked: only small buttons are left.
const GLOWCAP = ['#1a4a4a', '#2a7a74', '#4ab0a4', '#8ae0d0', '#e0fff6'];
function makeGlowcap(v, picked) {
  const c = canvas(22, 20), ctx = c.getContext('2d');
  shadow(ctx, 11, 17, 8, 2, 0.35);
  const caps = [[[7, 10, 4], [14, 12, 3.2], [11, 15, 2.2]], [[10, 9, 4.2], [16, 13, 2.6], [5, 14, 2.6], [12, 16, 1.8]], [[8, 12, 3.4], [14, 9, 3.6]]][v % 3];
  for (const [x, y, r] of caps) {
    if (picked) {   // a cut stalk and a tiny new button
      ctx.fillStyle = '#8e8c78'; ctx.fillRect(x, 16, 1, 1);
      ball(ctx, x + 0.5, 15.5, 1.2, 0.9, GLOWCAP.slice(1, 4), 0.1);
      continue;
    }
    ctx.fillStyle = '#b4b29a'; ctx.fillRect(Math.round(x), Math.round(y), 1, 17 - Math.round(y));   // stalk
    ctx.fillStyle = '#d4d2bc'; ctx.fillRect(Math.round(x) - 1, 16, 3, 1);
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#8ae0d0';                                                // a soft halo
    ctx.beginPath(); ctx.ellipse(x + 0.5, y, r + 1.5, r * 0.7 + 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    for (let j = -Math.ceil(r * 0.7); j <= 0; j++) for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) {   // a domed cap
      const d = (i / r) ** 2 + (j / (r * 0.7)) ** 2;
      if (d > 1) continue;
      px(ctx, Math.round(x) + i, Math.round(y) + j, GLOWCAP[pickI(5, 1 - d * 0.5 - i / (r * 4) + (j === 0 ? -0.35 : 0), i, j)]);
    }
    px(ctx, Math.round(x - r / 2), Math.round(y - r * 0.4), GLOWCAP[4]);
  }
  return { img: c, ax: 11, ay: 17 };
}

// Stage 8: the Hearth Board in the town square: a warm, homely notice board under a little shingled
// gable, with a hearth flame on top, and parchment jobs tied on with twine.
function makeHearthBoard(o) {
  const c = canvas(30, 36), ctx = c.getContext('2d');
  shadow(ctx, 15, 33, 12, 2.5);
  // stone footing and two stout posts
  ball(ctx, 6, 32, 3.5, 2, ROCK.slice(1, 5)); ball(ctx, 24, 32, 3.5, 2, ROCK.slice(1, 5));
  ctx.fillStyle = '#4a2c16'; ctx.fillRect(4, 12, 4, 20); ctx.fillRect(22, 12, 4, 20);
  ctx.fillStyle = '#7a5232'; ctx.fillRect(4, 12, 1, 20); ctx.fillRect(22, 12, 1, 20);
  // a red shingled gable
  for (let y = 0; y < 6; y++) for (let x = 0; x < 30; x++) {
    const half = 4 + y * 2.6;
    if (Math.abs(x - 14.5) > half) continue;
    px(ctx, x, 6 + y, y === 5 ? '#4a1810' : ((x + (y % 2) * 2) % 4 === 0 ? '#6a2418' : x < 15 ? '#a8402a' : '#8a3020'));
  }
  // the hearth emblem: a little brick hearth holding a flame, at the peak
  ctx.fillStyle = '#6a2a1a'; ctx.fillRect(12, 4, 7, 4);
  ctx.fillStyle = '#8e4a34'; ctx.fillRect(12, 4, 7, 1); px(ctx, 14, 6, '#4a1a10'); px(ctx, 17, 6, '#4a1a10');
  ctx.fillStyle = '#1a0a06'; ctx.fillRect(14, 5, 3, 3);
  for (const [x, y, col] of [[15, 0, '#ffd060'], [14, 1, '#ff9a2a'], [15, 1, '#fff0a0'], [16, 1, '#ff9a2a'], [14, 2, '#ff7a1a'], [15, 2, '#ffd060'], [16, 2, '#ff7a1a'], [15, 3, '#ffd060'], [14, 3, '#e8641a'], [16, 3, '#e8641a']]) px(ctx, x, y, col);
  // a warm, honey-wood board in a dark frame
  ctx.fillStyle = '#3a2412'; ctx.fillRect(2, 12, 26, 16);
  for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) px(ctx, 3 + x, 13 + y, y % 5 === 4 ? '#a06c38' : (x + y) % 9 === 0 ? '#b8844a' : '#c8945a');
  // job notes, tied on with twine, each with a little stamp
  for (const [nx, ny, nw, nh, mark] of [[4, 14, 7, 7, '#c8402a'], [12, 15, 6, 8, '#3a8a3a'], [19, 14, 7, 6, '#d8aa2a'], [20, 21, 5, 5, '#c8402a'], [5, 22, 6, 4, '#3a6ab0']]) {
    ctx.fillStyle = '#f4ead0'; ctx.fillRect(nx, ny, nw, nh);
    ctx.fillStyle = '#d4c49c'; ctx.fillRect(nx, ny + nh - 1, nw, 1); ctx.fillRect(nx + nw - 1, ny, 1, nh);
    ctx.fillStyle = '#7a6a50';
    for (let ly = ny + 2; ly < ny + nh - 2; ly += 2) ctx.fillRect(nx + 1, ly, nw - 3, 1);
    px(ctx, nx + nw - 2, ny + nh - 2, mark);
    px(ctx, nx + 1, ny, '#b09a68'); px(ctx, nx + nw - 2, ny, '#b09a68');   // twine
  }
  // a garland of tiny lit lamps along the bottom of the frame
  for (let x = 4; x < 27; x += 4) { px(ctx, x, 28, '#ffd060'); px(ctx, x + 1, 29, '#3a2412'); }
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 15, y: y - 33, sortY: y, light: { x, y: y - 30, r: 26 } };
}

// The looking glass: a tall oval mirror on a carved wooden stand, catching the sky
function makeMirror(o) {
  const c = canvas(22, 36), ctx = c.getContext('2d');
  shadow(ctx, 11, 33, 8, 2.2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(4, 30, 14, 3); ctx.fillStyle = '#6a4626'; ctx.fillRect(4, 30, 14, 1);   // the foot
  ctx.fillStyle = '#4a2c16'; ctx.fillRect(3, 10, 2, 21); ctx.fillRect(17, 10, 2, 21);                        // the posts
  ctx.fillStyle = '#8a5a30'; ctx.fillRect(3, 10, 1, 21); ctx.fillRect(17, 10, 1, 21);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 22; x++) {
    const d = ((x + 0.5 - 11) / 7) ** 2 + ((y + 0.5 - 15) / 12) ** 2;
    if (d > 1) continue;
    if (d > 0.72) { px(ctx, x, y + 1, d > 0.86 ? '#5a3418' : x < 11 ? '#e8b850' : '#b08030'); continue; }   // a gilt frame
    const t = (y + 1) / 26;
    px(ctx, x, y + 1, (x - y * 0.6 + 40) % 9 < 1.4 ? '#f4fcff' : t < 0.5 ? '#9ad0ec' : '#6aa8d0');   // glass, with a glint
  }
  for (const [x, y, col] of [[11, 0, '#ffe080'], [10, 1, '#e8b850'], [12, 1, '#e8b850']]) px(ctx, x, y, col);   // a crest at the top
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 11, y: y - 33, sortY: y, light: { x, y: y - 18, r: 16 } };
}

function makeSign() {
  const c = canvas(24, 30), ctx = c.getContext('2d');
  shadow(ctx, 13, 27, 7, 2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(11, 10, 3, 17);
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(11, 10, 1, 17);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(2, 4, 20, 10);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 18; x++) px(ctx, 3 + x, 5 + y, y === 0 ? '#c8a070' : (y % 3 === 2 ? '#7a5232' : '#9a7048'));
  ctx.fillStyle = '#3a2412'; ctx.fillRect(6, 8, 12, 1); ctx.fillRect(6, 10, 9, 1);
  return { img: c, ax: 12, ay: 27 };
}

// Every static thing that stands up from the ground, ready to sort with characters.
export function buildScene(map) {
  const treeCache = new Map(), stumps = {}, rocks = new Map();
  const rockImg = (type, v, empty) => {
    const k = type + v + empty;
    if (!rocks.has(k)) rocks.set(k, (NODES.makeRock || makeRock)(type, v, empty));
    return rocks.get(k);
  };
  const zone = map.zone;
  const treeImg = (v, type) => {
    const k = type + v;
    if (!treeCache.has(k)) treeCache.set(k, (NODES.makeTree || makeTree)(v, type));
    return treeCache.get(k);
  };
  const well = (HOUSES.makeWell || makeWell)(), sign = (HOUSES.makeSign || makeSign)();
  const out = [];
  const chimneys = [];
  const signs = [];
  const lights = [];
  const spots = [];
  for (const o of map.objs) {
    if (o.kind === 'furnace' || o.kind === 'anvil' || o.kind === 'range' || o.kind === 'person') {
      const s = o.kind === 'furnace' ? makeFurnace(o) : o.kind === 'anvil' ? makeAnvil(o) : o.kind === 'range' ? makeRange(o) : (FOLK.makeElder || makeElder)(o);
      out.push(s);
      if (s.light) lights.push(s.light);
      if (s.light2) lights.push(s.light2);
      if (s.chimney) chimneys.push(s.chimney);
    } else if (o.kind === 'tree') {
      const s = treeImg(o.v, o.type);
      const sk = o.type + (o.v | 0), st = stumps[sk] || (stumps[sk] = (NODES.makeStump || makeStump)(o.type, o.v));
      out.push({
        img: s.img, x: o.x * TILE + 8 - s.ax, y: o.y * TILE + 14 - s.ay, sortY: o.y * TILE + 14,
        key: `${zone}:${o.x},${o.y}`,
        stump: { img: st.img, x: o.x * TILE + 8 - st.ax, y: o.y * TILE + 14 - st.ay },
      });
    } else if (o.kind === 'rock') {
      const s = rockImg(o.type, o.v, false), e = rockImg(o.type, o.v, true);
      const x = o.x * TILE + 8 - s.ax, y = o.y * TILE + 14 - s.ay;
      out.push({ img: s.img, x, y, sortY: o.y * TILE + 14, key: `${zone}:${o.x},${o.y}`, stump: { img: e.img, x, y } });
    } else if (o.kind === 'bench') {
      out.push((HOUSES.makeBench || makeBench)(o));
    } else if (o.kind === 'altar' || o.kind === 'obelisk') {
      const s = makeAltar(o.kind === 'obelisk' ? { ...o, type: 'summon' } : o);
      out.push(s);
    } else if (o.kind === 'folk') {
      out.push((FOLK.makeFolk || makeFolk)(o));
    } else if (o.kind === 'stall') {
      const mk = HOUSES.makeStall || makeStall, full = mk(o, false), bare = mk(o, true);
      out.push({ ...full, key: `${zone}:${o.x},${o.y}`, stump: { img: bare.img, x: bare.x, y: bare.y } });
    } else if (o.kind === 'boat') {
      out.push(makeBoat(o));
    } else if (o.kind === 'door') {
      if (!o.back) { const s = (HOUSES.makeDoor || makeDoor)(o); out.push(s); if (s.light) lights.push(s.light); }
    } else if (o.kind === 'cave') {
      out.push(makeCave(o));
    } else if (o.kind === 'gate') {
      const s = makeGate(o); out.push(s); if (s.light) lights.push(s.light);
    } else if (o.kind === 'ruin') {
      out.push(makeRuin(o));
    } else if (o.kind === 'chest') {
      // Emptied chests (the server marks them down until they lock again) show their lid thrown open
      const s = makeChest(o), e = makeOpenChest(o);
      out.push({ ...s, key: `${zone}:${o.x},${o.y}`, stump: { img: e.img, x: e.x, y: e.y } });
    } else if (o.kind === 'pyre') {
      const s = makePyre(o);
      out.push(s);
      lights.push(s.light);
      chimneys.push(s.chimney);
    } else if (o.kind === 'target') {
      out.push(makeTarget(o));
    } else if (o.kind === 'fence') {
      out.push(makeFence(o));   // stage 7: the duel arena
    } else if (o.kind === 'board') {
      out.push(makeMarketBoard(o));
    } else if (o.kind === 'glowcap') {
      const k = 'glowcap' + o.v;   // stage 8: glowcaps in the Deeps
      const s = rocks.get(k) || rocks.set(k, (NODES.makeGlowcap || makeGlowcap)(o.v, false)).get(k);
      const e = rocks.get(k + 'p') || rocks.set(k + 'p', (NODES.makeGlowcap || makeGlowcap)(o.v, true)).get(k + 'p');
      const x = o.x * TILE + 8 - s.ax, y = o.y * TILE + 14 - s.ay;
      out.push({ img: s.img, x, y, sortY: o.y * TILE + 14, key: `${zone}:${o.x},${o.y}`, stump: { img: e.img, x, y } });
      lights.push({ x: o.x * TILE + 8, y: o.y * TILE + 8, r: 22, col: 'teal' });
    } else if (o.kind === 'mirror') {
      const s = makeMirror(o);   // the looking glass: change your hero's looks
      out.push(s);
      lights.push(s.light);
    } else if (o.kind === 'hboard') {
      const s = makeHearthBoard(o);   // stage 8: the Hearth Board
      out.push(s);
      lights.push(s.light);
    } else if (o.kind === 'deco') {
      const s = makeDeco(o);
      out.push(s);
      if (s.light) lights.push(s.light);
      if (s.chimney) chimneys.push(s.chimney);
    } else if (o.kind === 'lantern') {
      const s = (HOUSES.makeLantern || makeLantern)(o);
      out.push(s);
      lights.push(s.light);
    } else if (o.kind === 'spot') {
      spots.push({ x: o.x * TILE + 8, y: o.y * TILE + 9, ph: rnd(o.x * 7 + o.y) * 10, key: `${zone}:${o.x},${o.y}` });
    } else if (o.kind === 'building') {
      out.push((HOUSES.makeBuilding || makeBuilding)(o));
    } else if (o.kind === 'well') {
      out.push({ img: well.img, x: (o.x + 1) * TILE - well.ax, y: o.y * TILE + 14 - well.ay, sortY: o.y * TILE + 14, anim: well.anim });
    } else if (o.kind === 'sign') {
      out.push({ img: sign.img, x: o.x * TILE + 8 - sign.ax, y: o.y * TILE + 15 - sign.ay, sortY: o.y * TILE + 15 });
      signs.push({ x: o.x * TILE + 8, y: o.y * TILE - 14, label: o.label });
    }
  }
  return { sprites: out, chimneys, signs, lights, spots };
}

// Item icons live in icons.js; the player hero in hero.js
export { heroSprite } from '/hero.js';
export { itemIcon } from '/icons.js';

// ---------- characters ----------
// 14 x 19 template. x outline, h hair, s/S skin, e eye, t/T/u tunic, a belt, y buckle, l/L legs, o boots.
const HERO = [
  '.....xxxx.....',
  '...xxhhhhxx...',
  '..xhhHHhhhhx..',
  '..xhHhhhhhhx..',
  '..xhssssssSx..',
  '..xsseSsseSx..',
  '..xssssssSSx..',
  '...xsSSSSSx...',
  '..xxuttttTTxx.',
  '.xsxuttttTTxsx',
  '.xsxtttttTTxsx',
  '.xSxtttttTTxSx',
  '..xxaaayaaaxx.',
  '...xllllLLLx..',
  '...xllxxlLLx..',
  '...xllx.xLLx..',
  '...xoox.xoox..',
  '..xooox.xooox.',
  '..xxxxx.xxxxx.',
];
const TUNICS = [
  ['#6a98f0', '#3a6ad0', '#244a9a'], ['#f07a6a', '#c8403a', '#8a2424'],
  ['#7ad06a', '#3a9a3a', '#24642a'], ['#b08af0', '#7a50c8', '#4e2e8a'],
  ['#ffb46a', '#d8822a', '#9a5214'], ['#6adcd0', '#2aa49a', '#18706a'],
  ['#c8c8d0', '#8a8a96', '#5a5a66'], ['#ffe07a', '#d8aa2a', '#9a7414'],
];
const HAIR = [['#6a3a1a', '#9a5a2a'], ['#2a1a14', '#4a3024'], ['#c89a3a', '#f0c860'], ['#8a2a1a', '#c8503a']];

const heroCache = new Map();
// Worn armour recolours the matching part of the body. Only copper exists so far.
const GEAR_COLS = {
  copper: { hi: COPPER[4], mid: COPPER[3], lo: COPPER[2], dark: COPPER[1] },
  frost: { hi: '#d8f0ff', mid: '#8ab8d8', lo: '#5a88b0', dark: '#3a5a80' },
  rimecrest: { hi: '#ffffff', mid: '#c8e8ff', lo: '#d8aa2a', dark: '#6a8ab0' },
  // Stage 6 leathers: soft, dark and quiet
  hunter: { hi: '#a87648', mid: '#8a5a34', lo: '#6a4224', dark: '#4a2c16', soft: true },
  nightstalker: { hi: '#5e646e', mid: '#3e424a', lo: '#2c2e36', dark: '#1a1c22', soft: true },
  shadowscale: { hi: '#3a8a7a', mid: '#246058', lo: '#1a4440', dark: '#0e2a28', soft: true },
  // Stage 7: ember-steel plate, drakehide leathers, embercloth robes
  ember: { hi: '#ffa840', mid: '#5a4a4a', lo: '#e8641a', dark: '#2a2024' },
  drake: { hi: '#c8603a', mid: '#8a3a22', lo: '#6a2a18', dark: '#3a160c', soft: true },
  embercloth: { hi: '#ffb84a', mid: '#a8241a', lo: '#e86a1a', dark: '#5a0e0a', soft: true, robe: true },
};
const CAPES = { duskfeather_cloak: ['#433058', '#2a1c3a', '#8ab8d8'] };
const tierOf = (id) => (id ? id.split('_')[0] : null);
// frame 0 standing, 1 and 2 mid-step. gear: { head, body, legs, weapon } item ids.
// dye (stage 8): a COSMETICS dye id; its col [dark, mid, hi] recolours the tunic (or body armour) and the legs.
function oldHeroSprite(look, frame, gear = {}, dye = null) {   // replaced by public/hero.js
  const key = `${look}|${frame}|${gear.head || ''}|${gear.body || ''}|${gear.legs || ''}|${gear.cape || ''}${dye ? '|' + dye : ''}`;
  if (heroCache.has(key)) return heroCache.get(key);
  const [u, t, T2] = TUNICS[look % 8];
  const [h, H2] = HAIR[(look >> 3) % 4];
  const P = { x: '#1a1018', h, H: H2, s: '#f2c49a', S: '#c88a64', e: '#201018', t, T: T2, u, a: '#5a3a20', y: '#ffd84a', l: '#5a4a3a', L: '#3e3228', o: '#3a2414' };
  let body = GEAR_COLS[tierOf(gear.body)], legs = GEAR_COLS[tierOf(gear.legs)];
  const head = GEAR_COLS[tierOf(gear.head)];
  const dc = dye && COSMETICS[dye]?.kind === 'dye' ? COSMETICS[dye].col : null;
  if (dc) {
    const [dk, md, hi] = dc;
    if (body) body = { ...body, hi, mid: md, lo: dk, dark: dk };
    else Object.assign(P, { u: hi, t: md, T: dk });
    if (legs) legs = { ...legs, hi, mid: md, dark: dk };
    else Object.assign(P, { l: md, L: dk });
  }
  if (body) Object.assign(P, { u: body.hi, t: body.mid, T: body.dark });
  if (legs) Object.assign(P, { l: legs.mid, L: legs.dark });
  const c = canvas(14, 20), ctx = c.getContext('2d');
  HERO.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      let y = j + 1;
      if (j >= 13 && frame) y += (i < 7) === (frame === 1) ? -1 : 0;
      let col = P[ch];
      // A helmet covers the hair and brow, with a guard down the nose.
      if (head && j <= 4 && ch !== 'x') col = j === 4 ? head.dark : (ch === 'H' || j === 1) ? head.hi : head.mid;
      if (head && j === 5 && i === 6) col = head.dark;
      // Under a leather hood the face sits in shadow, eyes catching the light
      if (head?.soft && j === 5) col = ch === 'e' ? '#f0e6c0' : ch === 'x' ? col : '#3a2a24';
      if (body && j >= 9 && j <= 11 && (ch === 's' || ch === 'S')) col = ch === 's' ? body.mid : body.dark;   // plated arms
      if (body && j === 10 && ch === 't') col = body.lo;                    // a seam across the breastplate
      if (body && j === 8 && ch === 'u') col = body.hi;
      if (legs && j === 14 && (ch === 'l' || ch === 'L')) col = legs.hi;   // knee plates
      px(ctx, i, y, col);
    });
  });
  // A robe skirt falls straight to the ankles over the legs, with a glowing hem
  if (legs?.robe) {
    for (let j = 13; j <= 16; j++) {
      const x0 = 3 - (j > 14 ? 1 : 0), x1 = 10 + (j > 14 ? 1 : 0);
      for (let i = x0; i <= x1; i++) px(ctx, i, j + 1, i === x0 || i === x1 ? '#1a1018' : j === 16 ? legs.lo : i > 7 ? legs.dark : legs.mid);
    }
  }
  if (head && !head.soft) { ctx.fillStyle = head.hi; ctx.fillRect(6, 0, 2, 1); }   // crest
  if (head && head.soft) { px(ctx, 3, 1, head.dark); px(ctx, 2, 2, head.dark); }   // a hood, peaked at the back
  // A cloak hangs down the back (the left, facing right), flaring at the hem with pale feather tips
  const cape = CAPES[gear.cape];
  if (cape) {
    for (let j = 8; j <= 18; j++) for (let i = 0; i <= 2; i++) {
      if (HERO[j][i] !== '.' || (i === 0 && j < 12)) continue;
      const y = j + 1 + (j >= 13 && frame === 1 ? -1 : 0);
      px(ctx, i, y, j === 18 ? cape[2] : i === 2 ? cape[0] : cape[1]);
    }
  }
  heroCache.set(key, c);
  return c;
}

// ---------- monsters ----------
// Each returns a small canvas; draw it with its bottom centre on the monster's feet.
// Slimes are a bright aqua jelly with a dark outline, so they stand out from the grass of Greenmead.
const SLIME = ['#0a3a4a', '#0e6070', '#14909a', '#22c0be', '#5ae8d8', '#c8fff4'];
const monsterCache = new Map();
// A one-pixel dark outline around everything drawn on a small canvas
function outline(c, col) {
  const ctx = c.getContext('2d'), { width: w, height: h } = c;
  const a = ctx.getImageData(0, 0, w, h).data, solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 40;
  ctx.fillStyle = col;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) ctx.fillRect(x, y, 1, 1);
  }
}
// frame 0: resting, 1: squashed mid-hop
export function slimeSprite(frame) {
  const key = 'slime' + frame;
  if (monsterCache.has(key)) return monsterCache.get(key);
  const c = canvas(20, 15), ctx = c.getContext('2d');
  const rx = frame ? 8 : 7, ry = frame ? 4.2 : 5.4, cy = 13.6 - ry, cx = 10;
  ball(ctx, cx, cy, rx, ry, SLIME, 0.12);
  // a darker core seen through the jelly, and a lighter rim along the bottom where light passes through
  ctx.fillStyle = 'rgba(6,50,64,0.35)'; ctx.fillRect(cx - 2, Math.round(cy + 1), 5, 2);
  for (let x = Math.round(cx - rx + 2); x <= Math.round(cx + rx - 2); x++) px(ctx, x, Math.round(cy + ry - 1), SLIME[4]);
  outline(c, '#06202a');
  // a big glossy shine, eyes and a little smile
  const top = Math.round(cy - ry + 1);
  px(ctx, 6, top + 1, '#ffffff'); px(ctx, 7, top + 1, '#ffffff'); px(ctx, 6, top + 2, SLIME[5]); px(ctx, 8, top + 1, SLIME[5]); px(ctx, 13, top + 2, SLIME[4]);
  const ey = Math.round(cy - 1);
  ctx.fillStyle = '#04141a'; ctx.fillRect(7, ey, 2, 3); ctx.fillRect(12, ey, 2, 3);
  px(ctx, 7, ey, '#ffffff'); px(ctx, 12, ey, '#ffffff');
  ctx.fillStyle = '#04141a'; ctx.fillRect(9, ey + 3, 3, 1);
  px(ctx, 6, ey + 2, '#ff8aa8'); px(ctx, 14, ey + 2, '#ff8aa8');   // rosy cheeks
  monsterCache.set(key, c);
  return c;
}

const SPIDER = ['#120a10', '#22141c', '#3a2230', '#5a3448', '#7a4a62'];
// frame 0 and 1: legs in step
export function spiderSprite(frame) {
  const key = 'spider' + frame;
  if (monsterCache.has(key)) return monsterCache.get(key);
  const c = canvas(22, 14), ctx = c.getContext('2d');
  // legs: four each side, bent at the knee, alternating with the frame
  ctx.fillStyle = SPIDER[1];
  for (let i = 0; i < 4; i++) {
    const lift = (i + frame) % 2;
    const x0 = 8 + i * 2;
    for (const side of [-1, 1]) {
      const kx = 11 + side * (4 + i), ky = 5 - lift;
      const fx = 11 + side * (7 + i), fy = 12 - lift;
      for (let k = 0; k <= 4; k++) ctx.fillRect(Math.round(x0 + (kx - x0) * k / 4), Math.round(8 + (ky - 8) * k / 4), 1, 1);
      for (let k = 0; k <= 4; k++) ctx.fillRect(Math.round(kx + (fx - kx) * k / 4), Math.round(ky + (fy - ky) * k / 4), 1, 1);
    }
  }
  ball(ctx, 14, 8, 4.5, 3.5, SPIDER, 0.05);     // abdomen
  ball(ctx, 8.5, 8.5, 3, 2.5, SPIDER, 0.05);   // head
  px(ctx, 15, 6, '#c03a5a'); px(ctx, 13, 7, '#c03a5a');   // markings
  px(ctx, 7, 8, '#ff4a3a'); px(ctx, 9, 8, '#ff4a3a'); px(ctx, 8, 7, '#ff8a5a');   // eyes
  monsterCache.set(key, c);
  return c;
}
// Four-legged animals share a body plan: body ball, head ball at the left, legs that step with the frame.
function beast(key, w, h, draw) {
  return (frame) => {
    const k = key + frame;
    if (monsterCache.has(k)) return monsterCache.get(k);
    const c = canvas(w, h), ctx = c.getContext('2d');
    draw(ctx, frame);
    monsterCache.set(k, c);
    return c;
  };
}
const legs = (ctx, xs, top, len, frame, col, colFar) => {
  xs.forEach((x, i) => {
    const lift = (i + frame) % 2;
    ctx.fillStyle = i % 2 ? colFar : col;
    ctx.fillRect(x, top, 2, len - lift);
  });
};
const BOAR = ['#1a100a', '#2e1c12', '#4a2e1c', '#6a4428', '#8a5c38'];
export const boarSprite = beast('boar', 24, 17, (ctx, f) => {
  legs(ctx, [6, 9, 15, 18], 11, 5, f, BOAR[1], BOAR[0]);
  ball(ctx, 13, 9, 8.5, 5.5, BOAR, 0.05);
  for (let x = 8; x < 19; x++) px(ctx, x, 3 + (x % 2), BOAR[0]);   // bristly ridge
  ball(ctx, 5.5, 9.5, 4, 3.5, BOAR, 0.1);
  ball(ctx, 2.5, 11, 2, 1.6, ['#6a3a2a', '#a8686a', '#d8a0a0']);   // snout
  px(ctx, 1, 11, '#2a1010');
  px(ctx, 3, 12, '#f4f0e0'); px(ctx, 3, 13, '#f4f0e0'); px(ctx, 4, 13, '#d8d0b8');   // tusk
  px(ctx, 5, 8, '#100808'); px(ctx, 5, 7, '#e8c070');
  ctx.fillStyle = BOAR[1]; ctx.fillRect(7, 5, 2, 2);                       // ear
  px(ctx, 22, 7, BOAR[2]); px(ctx, 23, 6, BOAR[2]);                       // tail
});
const WOLF = ['#24262c', '#3e424a', '#5e646e', '#868c96', '#b4bac2'];
export const wolfSprite = beast('wolf', 26, 18, (ctx, f) => {
  legs(ctx, [7, 10, 17, 20], 12, 6, f, WOLF[2], WOLF[1]);
  ball(ctx, 14, 10, 8.5, 4.2, WOLF, 0.05);
  for (let i = 0; i < 6; i++) px(ctx, 22 + i * 0.6, 8 - i, WOLF[3]);   // tail, held up
  for (let i = 0; i < 5; i++) px(ctx, 23 + i * 0.6, 8 - i, WOLF[2]);
  ball(ctx, 6, 8, 3.8, 3.4, WOLF, 0.1);                                  // head
  for (let x = 0; x < 5; x++) for (let y = 0; y < 2; y++) px(ctx, x, 9 + y, y ? WOLF[2] : WOLF[3]);   // snout
  px(ctx, 0, 9, '#101014');
  ctx.fillStyle = WOLF[1]; ctx.fillRect(6, 3, 2, 3); ctx.fillRect(9, 3, 2, 3);   // ears
  px(ctx, 6, 3, WOLF[3]); px(ctx, 9, 3, WOLF[3]);
  px(ctx, 5, 7, '#ffd84a'); px(ctx, 4, 7, '#100808');                   // amber eye
  for (let x = 9; x < 19; x++) px(ctx, x, 13, WOLF[4]);                 // pale belly
});
const ICE = ['#1e3a5a', '#3a6a98', '#6aa0d0', '#a8d8f8', '#e8f8ff'];
export const iceSpiritSprite = beast('ice', 18, 22, (ctx, f) => {
  ctx.globalAlpha = 0.9;
  for (let y = 12; y < 21; y++) {                                        // a wispy tail
    const w = Math.max(0, 5 - (y - 12) * 0.6), sway = Math.sin(y * 0.8 + f * 2) * 1.5;
    for (let x = -w; x <= w; x++) px(ctx, Math.round(9 + x + sway), y, ICE[x < 0 ? 3 : 2]);
  }
  ball(ctx, 9, 8, 6.5, 6.5, ICE, 0.1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0e1a30'; ctx.fillRect(5, 7, 2, 3); ctx.fillRect(10, 7, 2, 3);   // hollow eyes
  px(ctx, 5, 7, '#ffffff'); px(ctx, 10, 7, '#ffffff');
  for (const [x, y] of [[3, 2], [15, 4], [2, 12], [16, 11]]) px(ctx, x, y + f, '#ffffff');   // sparkles
});
const GIANT_SKIN = ['#3a5a78', '#5a80a0', '#86a8c4', '#b8d0e4', '#e0ecf6'];
export const frostGiantSprite = beast('giant', 32, 40, (ctx, f) => {
  // legs and fur boots
  ctx.fillStyle = GIANT_SKIN[1]; ctx.fillRect(10, 26, 5, 9 - f); ctx.fillRect(18, 26, 5, 9 - (1 - f));
  ctx.fillStyle = '#e8e4dc'; ctx.fillRect(9, 34 - f, 7, 5); ctx.fillRect(17, 34 - (1 - f), 7, 5);
  ball(ctx, 16, 19, 9.5, 9, GIANT_SKIN, 0.05);                         // body
  for (let x = 8; x < 25; x++) for (let y = 23; y < 28; y++) px(ctx, x, y, (x + y) % 3 ? '#8a6a48' : '#6a4a30');   // fur kilt
  ball(ctx, 7, 18, 3.5, 6, GIANT_SKIN, 0.1);                           // arms
  ball(ctx, 25, 18, 3.5, 6, GIANT_SKIN, -0.1);
  ball(ctx, 16, 8, 6, 5.5, GIANT_SKIN, 0.15);                          // head
  for (const [x, y] of [[12, 11], [13, 12], [14, 13], [15, 13], [16, 14], [17, 13], [18, 13], [19, 12], [20, 11], [14, 12], [18, 12], [16, 13], [15, 12], [17, 12], [16, 12]]) px(ctx, x, y, '#f4f8ff');   // icy beard
  px(ctx, 13, 7, '#0e1a30'); px(ctx, 18, 7, '#0e1a30'); px(ctx, 13, 6, '#a8e4ff'); px(ctx, 18, 6, '#a8e4ff');
  for (let i = 0; i < 4; i++) px(ctx, 12 + i * 2, 2 - (i % 2), '#e8f8ff');   // frost crown
  // an ice club in the left hand
  for (let i = 0; i < 14; i++) { px(ctx, 4 - Math.floor(i / 5), 22 - i, '#6a4428'); }
  ball(ctx, 2.5, 7, 2.5, 4, ICE, 0.1);
});
// Stage 6: a reef serpent rearing out of the sea, and a frost harpy on the wing
const SERPENT = ['#0a2422', '#14403c', '#226860', '#3a9488', '#7acabc'];
export const reefSerpentSprite = beast('serpent', 24, 26, (ctx, f) => {
  ctx.fillStyle = 'rgba(160,220,255,0.55)';
  ctx.fillRect(2, 22, 20, 1); ctx.fillRect(4, 24, 16, 1);                // ripples where it breaks the water
  for (let y = 22; y > 6; y--) {                                         // the neck, swaying
    const x = 12 + Math.round(Math.sin(y * 0.45 + f * 1.5) * 3);
    for (let k = -2; k <= 2; k++) px(ctx, x + k, y, SERPENT[k < -1 ? 4 : k > 0 ? 1 : 3]);
    if (y % 3 === 0) px(ctx, x + 2, y, SERPENT[0]);
  }
  const hx = 12 + Math.round(Math.sin(6 * 0.45 + f * 1.5) * 3);
  ball(ctx, hx - 1, 5, 4.5, 3.2, SERPENT, 0.15);                         // head
  for (let i = 0; i < 4; i++) px(ctx, hx + 3 + i, 6, SERPENT[2]);         // snout
  px(ctx, hx, 4, '#ffd84a'); px(ctx, hx + 1, 4, '#101010');               // eye
  for (const k of [0, 2, 4]) px(ctx, hx - 4 + k, 1 + (k % 4 ? 0 : 1), SERPENT[4]);   // a frill
  px(ctx, hx + 7, 7, '#e85a6a');                                          // tongue
});
const HARPY = ['#1e3450', '#3a5e84', '#6a94bc', '#a8cce8', '#e8f6ff'];
export const frostHarpySprite = beast('harpy', 26, 22, (ctx, f) => {
  const up = f ? -3 : 2;
  for (let i = 0; i < 10; i++) {                                         // wings
    const h = Math.max(1, 6 - Math.abs(i - 4));
    for (let k = 0; k < h; k++) {
      px(ctx, 12 - i, 9 + up * (i / 9) - k + 2, HARPY[k ? 2 : 3]);
      px(ctx, 13 + i, 9 + up * (i / 9) - k + 2, HARPY[k ? 1 : 2]);
    }
  }
  ball(ctx, 12.5, 12, 3.5, 5, HARPY, 0.1);                               // body
  ball(ctx, 12.5, 5.5, 3, 3, ['#4a3a5a', '#8a7aa0', '#d8cce4', '#f4eef8'], 0.15);   // a pale face
  for (const x of [10, 11, 14, 15]) px(ctx, x, 3, HARPY[4]);              // icy crest
  px(ctx, 11, 5, '#0e1a30'); px(ctx, 14, 5, '#0e1a30');
  ctx.fillStyle = '#d8aa2a'; ctx.fillRect(11, 17, 1, 3); ctx.fillRect(14, 17, 1, 3);   // talons
  px(ctx, 10, 20, '#d8aa2a'); px(ctx, 15, 20, '#d8aa2a');
});
export const MONSTER_SPRITE = { slime: slimeSprite, spider: spiderSprite, boar: boarSprite, wolf: wolfSprite, ice_spirit: iceSpiritSprite, frost_giant: frostGiantSprite,
  reef_serpent: reefSerpentSprite, frost_harpy: frostHarpySprite };

// Stage 7: the beasts of the Ashen Reach
const HOUND = ['#141012', '#2a2224', '#403436', '#5a4a4a', '#7a6662'];
export const ashHoundSprite = beast('ashhound', 26, 18, (ctx, f) => {
  legs(ctx, [7, 10, 17, 20], 12, 6, f, HOUND[2], HOUND[1]);
  ball(ctx, 14, 10, 8.5, 4, HOUND, 0.05);
  for (let x = 9; x < 21; x += 2) px(ctx, x, 6 + (x % 4 ? 0 : 1), '#ff7a2a');   // smouldering spine
  for (let i = 0; i < 6; i++) px(ctx, 22 + i * 0.7, 9 - i * 0.6, i > 3 ? '#ffb040' : HOUND[2]);   // tail like a flame
  ball(ctx, 6, 8.5, 3.8, 3.2, HOUND, 0.1);                                 // head
  for (let x = 0; x < 5; x++) px(ctx, x, 10, HOUND[3]);                     // snout
  px(ctx, 0, 10, '#0a0606');
  ctx.fillStyle = HOUND[1]; ctx.fillRect(6, 3, 2, 3); ctx.fillRect(9, 4, 2, 2);   // ears
  px(ctx, 4, 7, '#ffd040'); px(ctx, 5, 7, '#ff6a1a');                       // burning eye
  for (let x = 1; x < 4; x++) px(ctx, x, 11, '#ff9a3a');                    // glowing jaw
});
const DRAKE = ['#2a0c08', '#4a1a10', '#6e2a18', '#963e22', '#c25a32'];
export const drakeSprite = beast('drake', 30, 24, (ctx, f) => {
  const up = f ? -2 : 1;
  for (let i = 0; i < 9; i++) {                                             // a leathery wing, raised
    const h = Math.max(1, 6 - Math.abs(i - 3));
    for (let k = 0; k < h; k++) px(ctx, 13 + i, 7 + up * (i / 8) - k, k === h - 1 ? DRAKE[4] : DRAKE[2]);
  }
  legs(ctx, [9, 12, 18, 21], 16, 6, f, DRAKE[2], DRAKE[1]);
  ball(ctx, 16, 13, 8.5, 5, DRAKE, 0.05);
  for (let x = 10; x < 23; x++) px(ctx, x, 16 + (x % 2), '#d89a5a');       // pale belly scales
  for (let i = 0; i < 7; i++) px(ctx, 24 + i, 13 + Math.round(Math.sin(i * 0.8) * 1.5), DRAKE[3]);   // tail
  px(ctx, 29, 12, DRAKE[4]);
  for (let i = 0; i < 4; i++) px(ctx, 8 - i, 11 - i, DRAKE[3]);             // neck
  ball(ctx, 4, 7, 3.6, 2.8, DRAKE, 0.15);                                   // head
  px(ctx, 0, 8, DRAKE[1]); px(ctx, 1, 8, DRAKE[2]);
  px(ctx, 4, 4, '#e8d0a0'); px(ctx, 6, 3, '#e8d0a0');                       // horns
  px(ctx, 3, 6, '#ffe040');                                                  // eye
  if (f) { px(ctx, 0, 9, '#ff9a3a'); px(ctx, 0, 10, '#ffd060'); }            // a puff of fire
});
const DEMON = ['#2a0606', '#5a0e0a', '#8e1c12', '#c4341a', '#f06a2a'];
export const fireDemonSprite = beast('demon', 24, 30, (ctx, f) => {
  ctx.globalAlpha = 0.85;                                                    // a burning aura
  for (let i = 0; i < 10; i++) {
    const x = 3 + i * 2, h = 4 + ((i * 7 + f * 3) % 5);
    for (let k = 0; k < h; k++) px(ctx, x, 27 - k, k > h - 2 ? '#ffd060' : '#f06a2a');
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = DEMON[1]; ctx.fillRect(8, 21, 3, 7 - f); ctx.fillRect(13, 21, 3, 6 + f);   // legs
  ball(ctx, 12, 16, 6, 6.5, DEMON, 0.05);                                    // body
  ball(ctx, 4.5, 14 - f, 2.2, 4.5, DEMON, 0.1);                              // arms, raised
  ball(ctx, 19.5, 14 + f, 2.2, 4.5, DEMON, -0.1);
  ball(ctx, 12, 7, 4.2, 3.8, DEMON, 0.15);                                   // head
  for (const [x, y] of [[7, 5], [7, 4], [6, 3], [6, 2], [17, 5], [17, 4], [18, 3], [18, 2]]) px(ctx, x, y, '#2a2020');   // horns
  px(ctx, 6, 1, '#e8d0a0'); px(ctx, 18, 1, '#e8d0a0');
  px(ctx, 10, 7, '#ffe060'); px(ctx, 14, 7, '#ffe060');                       // eyes
  ctx.fillStyle = '#2a0606'; ctx.fillRect(10, 9, 5, 1);                       // a grim mouth
  for (const [x, y] of [[3, 9 - f], [20, 9 + f]]) { px(ctx, x, y, '#ffd060'); px(ctx, x, y - 1, '#ff8a2a'); }   // fire in each hand
});
Object.assign(MONSTER_SPRITE, { ash_hound: ashHoundSprite, drake: drakeSprite, fire_demon: fireDemonSprite });

// ---------- stage 7: Embers of the Wyrm (agent WYRM) ----------
// The Cinder Wyrm: a huge, coal-black wyrm with glowing cracks in its scales, wings folded over its back.
const WYRM_COL = ['#120808', '#22100c', '#381a12', '#52261a', '#703624', '#94492e'];
const EMBER_GLOW = ['#ff5a1a', '#ff8a2a', '#ffc050', '#fff0a0'];
export const cinderWyrmSprite = beast('cinderwyrm', 76, 58, (ctx, f) => {
  // Far wing, then the tail curling out behind
  const lift = f ? -2 : 0;
  for (let i = 0; i < 22; i++) {
    const top = 6 + lift + Math.abs(i - 6) * 0.9, bot = 30;
    for (let y = Math.round(top); y < bot; y++) px(ctx, 34 + i, y, (y + i) % 7 === 0 ? WYRM_COL[1] : WYRM_COL[2]);
  }
  for (let i = 0; i < 22; i++) {
    const x = 54 + i, y = 42 - Math.round(Math.sin(i * 0.28) * 8) + (i > 16 ? (i - 16) : 0);
    const r = Math.max(1, 4 - i / 6);
    for (let k = -r; k <= r; k++) px(ctx, Math.min(75, x), Math.round(y + k), WYRM_COL[k < 0 ? 4 : 2]);
    if (i % 4 === 0) px(ctx, Math.min(75, x), Math.round(y - r - 1), EMBER_GLOW[0]);   // spines
  }
  // Legs
  for (const [x, far] of [[26, 1], [32, 0], [48, 1], [54, 0]]) {
    const step = (f + (x > 40 ? 1 : 0)) % 2;
    ctx.fillStyle = far ? WYRM_COL[1] : WYRM_COL[3];
    ctx.fillRect(x, 44, 5, 10 - step);
    ctx.fillStyle = '#e8d0a0';
    for (let k = 0; k < 3; k++) ctx.fillRect(x - 1 + k * 2, 54 - step, 1, 2);   // claws
  }
  // Body, with a pale, armoured belly and ember cracks
  ball(ctx, 42, 36, 19, 12, WYRM_COL, 0.05);
  for (let x = 28; x < 58; x++) for (let y = 43; y < 47; y++) if ((x + y) % 3) px(ctx, x, y, y === 43 ? '#a8603a' : '#7a3a22');
  for (const [x, y, len] of [[34, 30, 5], [44, 28, 6], [52, 33, 4], [38, 38, 4], [48, 39, 5]]) {
    for (let k = 0; k < len; k++) px(ctx, x + k, y + (k % 2), EMBER_GLOW[k === 2 ? 2 : 0]);
  }
  for (let x = 26; x < 58; x += 3) px(ctx, x, 24 + Math.round(Math.abs(x - 42) / 6), EMBER_GLOW[1]);   // a ridge of glowing spines
  // Near wing, folded
  for (let i = 0; i < 18; i++) {
    const top = 10 + lift + Math.abs(i - 4) * 1.1;
    for (let y = Math.round(top); y < 30 - i * 0.3; y++) px(ctx, 30 + i, y, y === Math.round(top) ? WYRM_COL[5] : (i % 5 === 0 ? WYRM_COL[1] : WYRM_COL[3]));
  }
  // Neck rising to the head
  for (let i = 0; i < 16; i++) {
    const x = 27 - i, y = 32 - i * 0.9, r = 5 - i * 0.15;
    for (let k = -r; k <= r; k++) px(ctx, x, Math.round(y + k), WYRM_COL[k < -1 ? 5 : k > 2 ? 2 : 4]);
  }
  ball(ctx, 10, 17, 8.5, 6.5, WYRM_COL, 0.15);
  for (let x = 0; x < 6; x++) for (let y = 17; y < 22; y++) px(ctx, x, y, y === 17 ? WYRM_COL[5] : WYRM_COL[3]);   // snout
  for (let x = 0; x < 9; x++) px(ctx, x, 22, EMBER_GLOW[f ? 2 : 1]);                                        // a glowing jaw
  px(ctx, 1, 18, '#0a0404'); px(ctx, 3, 18, '#0a0404');                                                      // nostrils
  for (const [x, y] of [[12, 10], [14, 8], [16, 7], [18, 6], [10, 9], [11, 7], [12, 6]]) px(ctx, x, y, '#d8c090');   // swept-back horns
  ctx.fillStyle = EMBER_GLOW[3]; ctx.fillRect(7, 15, 3, 2);                                                 // burning eye
  px(ctx, 8, 15, '#ff3a0a');
  if (f) for (const [x, y] of [[0, 24], [1, 25], [0, 26], [2, 24]]) px(ctx, x, y, EMBER_GLOW[(x + y) % 3]);   // smoke and sparks
});
export const emberWhelpSprite = beast('whelp', 20, 15, (ctx, f) => {
  const W2 = ['#3a1008', '#6a200e', '#a03a14', '#d0601e', '#f09040'];
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4 - Math.abs(i - 2); k++) px(ctx, 8 + i, 5 - k + (f ? -1 : 0), W2[k ? 2 : 4]);   // little wings
  legs(ctx, [6, 8, 12, 14], 10, 4, f, W2[2], W2[1]);
  ball(ctx, 10, 8.5, 5.5, 3.5, W2, 0.05);
  for (let i = 0; i < 4; i++) px(ctx, 15 + i, 9 - (i % 2), W2[3]);   // tail
  ball(ctx, 3.5, 6, 3, 2.5, W2, 0.15);
  px(ctx, 2, 5, '#fff0a0'); px(ctx, 0, 7, EMBER_GLOW[f ? 2 : 0]);
});
Object.assign(MONSTER_SPRITE, { cinder_wyrm: cinderWyrmSprite, ember_whelp: emberWhelpSprite });
GEAR_COLS.wyrmscale = { hi: '#ff9a4a', mid: '#4a1a12', lo: '#c23a1a', dark: '#1a0a08' };

// Townsfolk with something extra to wear: the captain's sea hat, the noble's plumed hat and gold chain.
function dressFolk(ctx, dress) {
  if (dress === 'captain') {
    ctx.fillStyle = '#16203a'; ctx.fillRect(5, 0, 8, 3);       // crown of the hat
    ctx.fillStyle = '#d8aa2a'; ctx.fillRect(5, 2, 8, 1);       // gold band
    ctx.fillStyle = '#0e1628'; ctx.fillRect(2, 3, 14, 1);      // wide brim
    px(ctx, 1, 4, '#0e1628'); px(ctx, 16, 4, '#0e1628');
    ctx.fillStyle = '#d8aa2a'; ctx.fillRect(3, 10, 2, 1); ctx.fillRect(13, 10, 2, 1);   // epaulettes
  } else if (dress === 'noble') {
    ctx.fillStyle = '#4e2e8a'; ctx.fillRect(6, 0, 6, 3);
    ctx.fillStyle = '#2e1a5a'; ctx.fillRect(4, 3, 10, 1);
    for (const [x, y] of [[12, 2], [13, 1], [14, 0], [15, 0], [13, 2], [14, 1]]) px(ctx, x, y, '#f4f0f8');   // a white plume
    for (let x = 6; x <= 11; x++) px(ctx, x, 11 + (x === 8 || x === 9 ? 1 : 0), '#ffd84a');                // gold chain
  }
}
// A ruin chest with its lid thrown back and nothing inside
function makeOpenChest(o) {
  const c = canvas(18, 16), ctx = c.getContext('2d');
  shadow(ctx, 9, 14, 8, 2);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(2, 6, 14, 8);
  ctx.fillStyle = '#120a06'; ctx.fillRect(3, 6, 12, 3);      // the empty inside
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(2, 1, 14, 4);      // lid, standing up
  ctx.fillStyle = '#2a2a30'; ctx.fillRect(4, 1, 2, 4); ctx.fillRect(12, 1, 2, 4); ctx.fillRect(4, 9, 2, 5); ctx.fillRect(12, 9, 2, 5);
  return { img: c, x: o.x * TILE + 8 - 9, y: o.y * TILE + 14 - 14 };
}

// Summoned creatures: small, so they read as helpers rather than monsters.
const petCache = new Map();
export function petSprite(type, frame) {
  const k = type + frame;
  if (petCache.has(k)) return petCache.get(k);
  let c;
  if (type === 'wolf') {
    c = canvas(16, 12); const ctx = c.getContext('2d');
    legs(ctx, [4, 6, 10, 12], 8, 4, frame, WOLF[2], WOLF[1]);
    ball(ctx, 9, 6.5, 5, 3, ['#5e646e', '#868c96', '#b4bac2', '#d8dce2'], 0.1);
    ball(ctx, 3.5, 5, 2.8, 2.5, ['#5e646e', '#868c96', '#b4bac2', '#d8dce2'], 0.15);
    px(ctx, 0, 6, '#101014'); px(ctx, 3, 4, '#101014');
    ctx.fillStyle = WOLF[2]; ctx.fillRect(3, 1, 1, 2); ctx.fillRect(5, 1, 1, 2);
    px(ctx, 14, 4, WOLF[3]); px(ctx, 15, 3, WOLF[3]);
  } else if (type === 'wisp') {
    c = canvas(12, 14); const ctx = c.getContext('2d');
    for (let y = 7; y < 13; y++) px(ctx, 6 + Math.round(Math.sin(y + frame * 2)), y, ICE[3]);
    ball(ctx, 6, 6, 4, 4, ICE.slice(1), 0.2);
    px(ctx, 4, 5, '#0e1a30'); px(ctx, 7, 5, '#0e1a30');
    px(ctx, 1, 2 + frame, '#ffffff'); px(ctx, 10, 3 - frame, '#ffffff');
  } else if (type === 'imp') {
    // a little horned ember imp, hovering on a flicker of flame
    c = canvas(12, 15); const ctx = c.getContext('2d');
    for (let y = 10; y < 15; y++) px(ctx, 6 + Math.round(Math.sin(y * 1.3 + frame * 2)), y, y > 12 ? '#ffd060' : '#f06a2a');
    ball(ctx, 6, 7, 4, 3.8, DEMON.slice(1), 0.2);
    px(ctx, 3, 3, '#2a2020'); px(ctx, 2, 2, '#e8d0a0'); px(ctx, 9, 3, '#2a2020'); px(ctx, 10, 2, '#e8d0a0');   // horns
    px(ctx, 4, 6, '#ffe060'); px(ctx, 7, 6, '#ffe060');
    px(ctx, 0, 5 - frame, '#ffb040'); px(ctx, 11, 6 + frame, '#ffb040');   // sparks
  } else {
    c = canvas(12, 13); const ctx = c.getContext('2d');
    ball(ctx, 6, 8, 4.5, 4, ['#1e5a26', '#2e8034', '#46a844', '#74cc5a', '#b4f08a'], 0.1);
    for (const [x, y] of [[6, 3], [7, 2], [8, 2], [5, 3], [6, 4]]) px(ctx, x, y - frame, '#7ad050');   // a leaf on top
    px(ctx, 4, 8, '#0c1a10'); px(ctx, 7, 8, '#0c1a10');
  }
  petCache.set(k, c);
  return c;
}

// A sack of belongings left behind on death.
let graveImg = null;
export function graveSprite() {
  if (graveImg) return graveImg;
  const c = canvas(14, 14), ctx = c.getContext('2d');
  shadow(ctx, 7, 12, 6, 1.5, 0.4);
  ball(ctx, 7, 8.5, 5, 4.5, ['#3a2412', '#5a3a20', '#7a5232', '#9a7048', '#c09060'], 0.1);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(5, 3, 4, 2);
  ctx.fillStyle = '#c8a070'; ctx.fillRect(5, 4, 4, 1);
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(9, 9, 1, 1);
  graveImg = c;
  return c;
}

// Stage 7: everything a player carried and wore, dropped on death in the Ashen Reach: a bigger sack
// with a blade and a helmet poking out. Faded while only its owner may take it.
const pileImgs = {};
export function pileSprite(open) {
  if (pileImgs[open]) return pileImgs[open];
  const c = canvas(18, 18), ctx = c.getContext('2d');
  shadow(ctx, 9, 15, 8, 2, 0.45);
  ctx.fillStyle = '#9aa0aa'; ctx.fillRect(12, 2, 1, 9); ctx.fillStyle = '#d8dde4'; ctx.fillRect(13, 2, 1, 9);   // blade
  ctx.fillStyle = '#6a4a20'; ctx.fillRect(11, 10, 4, 1);
  ball(ctx, 8, 11, 6, 5, ['#3a2412', '#5a3a20', '#7a5232', '#9a7048', '#c09060'], 0.1);
  ball(ctx, 4.5, 13, 3.2, 2.4, ['#2c2c36', '#44444f', '#5e5e6a', '#7c7c88', '#a0a0aa'], 0.1);   // helmet
  ctx.fillStyle = '#3a2412'; ctx.fillRect(6, 5, 4, 2);
  ctx.fillStyle = open ? '#ffd84a' : '#d83a2a'; ctx.fillRect(9, 12, 1, 1); ctx.fillRect(10, 11, 1, 1);
  pileImgs[open] = c;
  return c;
}

// Stage 7: a fence post with rails, for the duel arena. link: 'h' rails across, 'v' rails up and down,
// 'c' a corner post, 'gate' a little swing gate.
function makeFence(o) {
  const c = canvas(16, 24), ctx = c.getContext('2d');
  const base = 22;
  shadow(ctx, 8, base, 7, 1.5, 0.3);
  const wood = ['#3a2412', '#5a3a20', '#7a5232', '#9a7048'];
  if (o.link === 'h' || o.link === 'gate') {
    for (const y of [base - 10, base - 5]) {
      ctx.fillStyle = wood[1]; ctx.fillRect(0, y, 16, 2);
      ctx.fillStyle = wood[3]; ctx.fillRect(0, y, 16, 1);
    }
  }
  if (o.link === 'v') {
    ctx.fillStyle = wood[1]; ctx.fillRect(7, base - 16, 2, 16);
    ctx.fillStyle = wood[3]; ctx.fillRect(7, base - 16, 1, 16);
  }
  const post = (x) => {
    ctx.fillStyle = wood[0]; ctx.fillRect(x, base - 14, 4, 14);
    ctx.fillStyle = wood[2]; ctx.fillRect(x + 1, base - 14, 2, 13);
    ctx.fillStyle = wood[3]; ctx.fillRect(x + 1, base - 15, 2, 1);
  };
  if (o.link === 'gate') {
    post(0); post(12);
    ctx.fillStyle = '#c8402a'; ctx.fillRect(5, base - 12, 6, 2);   // a red band across the gate
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(7, base - 12, 2, 2);
  } else post(6);
  const x = o.x * TILE + 8, y = o.y * TILE + 14;
  return { img: c, x: x - 8, y: y - base + 2, sortY: y };
}

// ---------- stage 8: the Deeps ----------
const GLOAM = ['#0e1018', '#1a1e2a', '#2a3040', '#3a4458', '#525e76'];
const GLOAM_GLOW = ['#2a8a84', '#4ac8b4', '#9af0e0', '#e8fff8'];
// A low, many-legged cave crawler, glowing spots along its back
export const gloamCrawlerSprite = beast('gloamcrawler', 24, 16, (ctx, f) => {
  for (let i = 0; i < 6; i++) {                                              // six legs each side, rippling
    const x = 5 + i * 3, lift = (i + f) % 2;
    ctx.fillStyle = i % 2 ? GLOAM[1] : GLOAM[2];
    ctx.fillRect(x, 10, 1, 5 - lift); ctx.fillRect(x - 1, 14 - lift, 1, 1);
  }
  ball(ctx, 13, 8, 9.5, 3.4, GLOAM, 0.05);                                   // long, segmented body
  for (const x of [8, 12, 16, 20]) for (let y = 6; y < 11; y++) px(ctx, x, y, GLOAM[0]);
  for (const [x, y] of [[10, 5], [14, 5], [18, 6], [6, 6]]) { px(ctx, x, y, GLOAM_GLOW[f ? 2 : 1]); px(ctx, x + 1, y, GLOAM_GLOW[0]); }
  ball(ctx, 3.5, 9.5, 3, 2.6, GLOAM, 0.15);                                  // head
  px(ctx, 2, 9, GLOAM_GLOW[3]); px(ctx, 4, 8, GLOAM_GLOW[2]);                // eyes
  for (const [x, y] of [[1, 7], [0, 6], [2, 6], [2, 5]]) px(ctx, x, y - (f ? 1 : 0), GLOAM[3]);   // feelers
  px(ctx, 0, 12, GLOAM[3]); px(ctx, 1, 12, GLOAM[2]);                        // mandible
});
const SENT = ['#1e2028', '#30343e', '#464c58', '#5e6674', '#7a8494', '#9aa4b2'];
// A squat walking stone statue with glowing eye slits
export const stoneSentinelSprite = beast('sentinel', 22, 30, (ctx, f) => {
  ctx.fillStyle = SENT[1]; ctx.fillRect(6, 22, 4, 7 - f); ctx.fillRect(12, 22, 4, 6 + f);   // stumpy legs
  ctx.fillStyle = SENT[3]; ctx.fillRect(6, 22, 1, 6 - f); ctx.fillRect(12, 22, 1, 5 + f);
  ctx.fillStyle = SENT[0]; ctx.fillRect(5, 28 - f, 6, 2); ctx.fillRect(11, 27 + f, 6, 2);
  for (let y = 11; y < 24; y++) for (let x = 3; x < 19; x++) {               // a blocky body of cut stone
    const v = 0.75 - (y - 11) / 26 - (x - 3) / 40 + (rnd(x * 7 + y * 13) - 0.5) * 0.25;
    px(ctx, x, y, (y === 17 || (x === 10 && y < 17) || (x === 13 && y > 17)) ? SENT[0] : SENT[pickI(6, v, x, y)]);
  }
  ball(ctx, 2.5, 15 + f, 2.5, 4.5, SENT, 0.1); ball(ctx, 19.5, 15 - f, 2.5, 4.5, SENT, -0.05);   // fists
  for (let y = 2; y < 11; y++) for (let x = 6; x < 16; x++) {                // a square head
    px(ctx, x, y, y === 2 ? SENT[5] : SENT[pickI(6, 0.85 - (y - 2) / 14 - (x - 6) / 28, x, y)]);
  }
  ctx.fillStyle = SENT[0]; ctx.fillRect(7, 5, 8, 2);                         // brow shadow
  ctx.fillStyle = GLOAM_GLOW[f ? 2 : 1]; ctx.fillRect(8, 6, 2, 1); ctx.fillRect(12, 6, 2, 1);   // glowing eye slits
  px(ctx, 8, 6, GLOAM_GLOW[3]); px(ctx, 12, 6, GLOAM_GLOW[3]);
  for (const [x, y] of [[5, 13], [6, 19], [16, 14], [17, 20]]) px(ctx, x, y, '#3a6a4a');   // moss
  px(ctx, 11, 14, GLOAM_GLOW[0]); px(ctx, 11, 13, GLOAM_GLOW[1]);            // a rune on the chest
});
// The Gloam Warden: a hulking stone keeper with a cracked lantern of blue-green light
export const gloamWardenSprite = beast('gloamwarden', 56, 60, (ctx, f) => {
  const step = f ? 1 : 0;
  // legs like pillars
  for (const [x, lift] of [[16, step], [30, 1 - step]]) {
    for (let y = 44; y < 58 - lift; y++) for (let i = 0; i < 9; i++) px(ctx, x + i, y, i === 0 ? SENT[4] : i > 6 ? SENT[1] : SENT[2 + ((y + i) % 5 === 0 ? -1 : 0)]);
    ctx.fillStyle = SENT[0]; ctx.fillRect(x - 1, 57 - lift, 11, 3);
  }
  // a massive cloaked torso of stacked stone, hunched forward
  for (let y = 16; y < 46; y++) {
    const half = 14 + Math.min(4, (y - 16) / 3) - (y > 40 ? (y - 40) : 0);
    for (let x = Math.round(26 - half); x < 26 + half; x++) {
      const v = 0.8 - (y - 16) / 40 - (x - 12) / 70 + (rnd(x * 5.1 + y * 9.7) - 0.5) * 0.25;
      const seam = y % 7 === 0 || (x + (Math.floor(y / 7) % 2) * 5) % 10 === 0;
      px(ctx, x, y, seam ? SENT[0] : SENT[pickI(6, v, x, y)]);
    }
  }
  for (const [x, y, len] of [[18, 22, 7], [30, 30, 6], [22, 36, 5]]) for (let k = 0; k < len; k++) px(ctx, x + k, y + (k % 3 === 1 ? 1 : 0), GLOAM_GLOW[0]);   // glowing cracks
  for (const [x, y] of [[12, 24], [14, 34], [38, 20], [36, 38], [24, 18]]) { px(ctx, x, y, '#3a6a4a'); px(ctx, x + 1, y, '#2a5038'); }   // moss
  // great shoulders and a head sunk between them
  ball(ctx, 10, 20, 7, 6, SENT, 0.1); ball(ctx, 42, 20, 7, 6, SENT, -0.05);
  for (let y = 6; y < 20; y++) for (let x = 19; x < 33; x++) {
    if ((x === 19 || x === 32) && (y === 6 || y === 19)) continue;
    px(ctx, x, y, y === 6 ? SENT[5] : SENT[pickI(6, 0.85 - (y - 6) / 20 - (x - 19) / 36, x, y)]);
  }
  for (const [x, y] of [[20, 5], [21, 3], [22, 2], [31, 5], [30, 3], [29, 2]]) px(ctx, x, y, SENT[3]);   // a stone crown
  ctx.fillStyle = SENT[0]; ctx.fillRect(20, 10, 12, 3);
  ctx.fillStyle = GLOAM_GLOW[f ? 2 : 1]; ctx.fillRect(21, 11, 4, 1); ctx.fillRect(27, 11, 4, 1);   // eye slits
  px(ctx, 22, 11, GLOAM_GLOW[3]); px(ctx, 28, 11, GLOAM_GLOW[3]);
  ctx.fillStyle = SENT[1]; ctx.fillRect(23, 16, 6, 1);
  // the left arm hangs, a heavy fist
  for (let y = 22; y < 40; y++) for (let x = 2; x < 9; x++) px(ctx, x, y, x === 2 ? SENT[4] : SENT[2 + (y % 6 === 0 ? -1 : 0)]);
  ball(ctx, 5.5, 42, 5, 4.5, SENT, 0.1);
  // the right arm holds up the lantern on a chain, swaying with the frame
  for (let y = 22; y < 34; y++) for (let x = 44; x < 51; x++) px(ctx, x, y, x === 50 ? SENT[1] : SENT[3 - (y % 6 === 0 ? 1 : 0)]);
  ball(ctx, 47.5, 35, 4.5, 4, SENT, 0.05);
  const lx = 48 + (f ? 1 : -1);
  for (let y = 38; y < 43; y++) px(ctx, lx + ((y % 2) ? 0 : 0), y, '#5a5e66');                // chain
  ctx.globalAlpha = 0.3; ctx.fillStyle = GLOAM_GLOW[1];                                      // its glow
  ctx.beginPath(); ctx.ellipse(lx + 0.5, 49, 7, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#2a2420'; ctx.fillRect(lx - 3, 43, 7, 2); ctx.fillRect(lx - 3, 54, 7, 2);   // lantern cap and base
  ctx.fillRect(lx - 3, 45, 1, 9); ctx.fillRect(lx + 3, 45, 1, 9);
  for (let y = 45; y < 54; y++) for (let x = lx - 2; x < lx + 3; x++) px(ctx, x, y, GLOAM_GLOW[Math.min(3, (y > 47 && y < 52 && x > lx - 2 && x < lx + 2) ? (f ? 3 : 2) : 1)]);
  for (const [x, y] of [[lx - 1, 46], [lx, 47], [lx, 48], [lx + 1, 49], [lx + 1, 50]]) px(ctx, x, y, '#0e2a28');   // the crack
  px(ctx, lx, 42, '#7a7e86');
});
Object.assign(MONSTER_SPRITE, { gloam_crawler: gloamCrawlerSprite, stone_sentinel: stoneSentinelSprite, gloam_warden: gloamWardenSprite });

// Cosmetic followers from the Hearth Board: tiny companions, about 10 x 10, two frames.
const followerCache = new Map();
export function followerSprite(type, frame) {
  const k = type + frame;
  if (followerCache.has(k)) return followerCache.get(k);
  const c = canvas(10, 10), ctx = c.getContext('2d');
  if (type === 'fol_fox') {
    // an ember fox kit: orange fur, a cream chest and a glowing tail tip
    const FOX = ['#5a1e0a', '#9a3a12', '#d0641e', '#f09040', '#ffc070'];
    legs(ctx, [3, 4, 6, 7], 7, 3, frame, FOX[1], FOX[0]);
    ball(ctx, 5, 6, 3, 2, FOX, 0.1);
    ball(ctx, 2, 4.5, 2, 1.8, FOX, 0.2);
    px(ctx, 0, 5, '#1a0a06'); px(ctx, 1, 2, FOX[2]); px(ctx, 3, 2, FOX[2]); px(ctx, 2, 4, '#1a0a06');
    px(ctx, 3, 7, '#fff0d0'); px(ctx, 4, 7, '#fff0d0');
    px(ctx, 8, 5 - frame, FOX[3]); px(ctx, 9, 4 - frame, '#ffd060'); px(ctx, 9, 3 - frame, frame ? '#fff0a0' : '#ff8a2a');
  } else if (type === 'fol_toad') {
    // a moss toad: squat and green, with a little tuft of moss on its back
    const TOAD = ['#1e3214', '#30501e', '#4a7028', '#6a9038', '#94b860'];
    const sq = frame ? 1 : 0;
    ball(ctx, 5, 7 + sq * 0.5, 4 + sq * 0.5, 2.5 - sq * 0.5, TOAD, 0.1);
    ctx.fillStyle = TOAD[1]; ctx.fillRect(1, 9, 2, 1); ctx.fillRect(7, 9, 2, 1);
    px(ctx, 3, 4 + sq, TOAD[4]); px(ctx, 6, 4 + sq, TOAD[4]);
    px(ctx, 3, 5 + sq, '#101008'); px(ctx, 6, 5 + sq, '#101008');
    px(ctx, 4, 8, '#d8d0a0'); px(ctx, 5, 8, '#d8d0a0');
    for (const [x, y] of [[4, 5], [5, 4], [6, 5]]) px(ctx, x + 1, y + sq - 1, '#7ad050');
  } else {
    // a glow moth: soft pale wings that open and close, with a glowing body
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#c0f0ff';
    ctx.beginPath(); ctx.ellipse(5, 5, 4.5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const wing = frame ? ['#c8c0e8', '#9a90c8'] : ['#e8e4ff', '#b8b0e0'];
    const w = frame ? 2 : 3;
    for (let j = 0; j < 4; j++) for (let i = 1; i <= w; i++) { px(ctx, 4 - i, 2 + j, j < 2 ? wing[0] : wing[1]); px(ctx, 5 + i, 2 + j, j < 2 ? wing[0] : wing[1]); }
    px(ctx, 4 - w, 3, '#8ae0d0'); px(ctx, 5 + w, 3, '#8ae0d0');
    ctx.fillStyle = '#f0ffd8'; ctx.fillRect(4, 2, 2, 5);
    px(ctx, 4, 6, '#d8f070'); px(ctx, 5, 6, '#ffff90');
    px(ctx, 3, 1, '#6a6070'); px(ctx, 6, 1, '#6a6070');
  }
  followerCache.set(k, c);
  return c;
}

// ---------- the Gelmire slimes (shared/creatures.js): one painter for every element, tier and variant ----------
// type: a slime monster key; frame 0 resting, 1 squashed mid-hop; form: the Overlord's current element.
const GOLD_PAL = ['#5a3606', '#9a660e', '#d49e1c', '#f6cc3c', '#fff0a0', '#ffffff'];
const PRISM_PAL = ['#2a0a4a', '#4a1a7a', '#7a3ab8', '#b46ae0', '#e0a8ff', '#fff0ff'];
export function slimeSpriteFor(type, frame, form) {
  const key = `gs|${type}|${frame}|${form || ''}`;
  if (monsterCache.has(key)) return monsterCache.get(key);
  const M = MONSTERS[type] || {};
  const boss = !!M.boss, gold = !!M.gold, el = boss ? form : M.el;
  const size = boss ? 2.2 : gold ? 1.1 : SLIME_TIERS[M.tier || 1].size;
  const pal = boss ? (form ? SLIME_ELEMENTS[form].col : PRISM_PAL) : gold ? GOLD_PAL : SLIME_ELEMENTS[el].col;
  const cw = Math.ceil(20 * size) + 4, top = boss ? 9 : el === 'fire' || M.elite ? 5 : 2, ch = Math.ceil(13 * size) + top + 2;
  const c = canvas(cw, ch), ctx = c.getContext('2d');
  const rx = (frame ? 8 : 7) * size, ry = (frame ? 4.2 : 5.4) * size, cx = cw / 2, cy = ch - 1.4 - ry;
  if (el === 'air') ctx.globalAlpha = 0.88;
  ball(ctx, cx, cy, rx, ry, pal, 0.12);
  ctx.globalAlpha = 1;
  const R = Math.round, topY = R(cy - ry);
  // a darker core seen through the jelly, and a lit rim along the bottom
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(R(cx - 2 * size), R(cy + size), R(5 * size), R(2 * size));
  for (let x = R(cx - rx + 2); x <= R(cx + rx - 2); x++) px(ctx, x, R(cy + ry - 1), pal[4]);
  // what each element carries inside or on top
  if (el === 'water') for (const [dx, dy] of [[-0.45, 0.2], [0.3, 0.35], [0.1, -0.1], [-0.15, 0.5]]) px(ctx, R(cx + dx * rx), R(cy + dy * ry), pal[5]);
  if (el === 'earth') {
    for (const [dx, dy, col] of [[-0.5, 0.35, '#5a5650'], [0.45, 0.45, '#6e6a62'], [0.1, 0.6, '#4a4640'], [-0.2, 0.15, '#7a7468']]) {
      ctx.fillStyle = col; ctx.fillRect(R(cx + dx * rx), R(cy + dy * ry), Math.max(1, R(size * 1.4)), Math.max(1, R(size)));
    }
    for (let x = R(cx - rx * 0.6); x <= R(cx + rx * 0.5); x += 2) px(ctx, x, topY + 1 + (x % 3 === 0 ? 1 : 0), '#5a8a3a');   // moss
  }
  if (el === 'air') {
    ctx.fillStyle = pal[5];
    for (let a = 0; a < 5; a++) { const t = a / 5 * Math.PI * 1.4 + frame; ctx.fillRect(R(cx + Math.cos(t) * rx * 0.45), R(cy + Math.sin(t) * ry * 0.4), 1, 1); }
  }
  outline(c, boss ? '#1a0626' : gold ? '#3a2000' : '#120a0a');
  if (el === 'fire') {   // flames licking off the top
    for (let i = -2; i <= 2; i++) {
      const x = R(cx + i * rx * 0.3), h = 2 + ((i + 3 + frame) % 3) + (size > 1.1 ? 1 : 0);
      for (let k = 0; k < h; k++) px(ctx, x, topY - k, k === h - 1 ? '#fff0b0' : k > h / 2 ? pal[4] : pal[3]);
    }
  }
  // shine, eyes and a mouth, all a little bigger on big slimes
  const e = size >= 1.2 ? 2 : 1;
  px(ctx, R(cx - rx * 0.55), topY + 1 + e, '#ffffff'); px(ctx, R(cx - rx * 0.55) + 1, topY + 1 + e, '#ffffff'); px(ctx, R(cx - rx * 0.55), topY + 2 + e, pal[5]);
  const ey = R(cy - size), ex1 = R(cx - 2.5 * size), ex2 = R(cx + 1.5 * size);
  const eyeCol = M.elite ? '#ff2a1a' : '#04141a';
  ctx.fillStyle = eyeCol; ctx.fillRect(ex1, ey, 1 + e, 2 + e); ctx.fillRect(ex2, ey, 1 + e, 2 + e);
  px(ctx, ex1, ey, M.elite ? '#ffd0a0' : '#ffffff'); px(ctx, ex2, ey, M.elite ? '#ffd0a0' : '#ffffff');
  ctx.fillStyle = '#04141a';
  if (boss || M.elite) { ctx.fillRect(ex1 - 1, ey - 1, 2 + e, 1); ctx.fillRect(ex2, ey - 1, 2 + e, 1); ctx.fillRect(R(cx - 1.5 * size), ey + 3 + e, R(3 * size), 1); }   // a scowl
  else { ctx.fillRect(R(cx - size), ey + 3 + e, R(2 * size) + 1, 1); px(ctx, ex1 - 1, ey + 2 + e, '#ff8aa8'); px(ctx, ex2 + 1 + e, ey + 2 + e, '#ff8aa8'); }
  if (M.elite) {   // two little horns of hardened gel
    for (const s of [-1, 1]) { const hx = R(cx + s * rx * 0.45); px(ctx, hx, topY - 1, '#e8e0d0'); px(ctx, hx, topY - 2, '#e8e0d0'); px(ctx, hx + s, topY - 3, '#ffffff'); }
  }
  if (gold) for (const [dx, dy] of frame ? [[-0.7, -0.6], [0.6, 0.1], [0, -1.1]] : [[0.7, -0.7], [-0.5, 0.2], [0.2, -1.2]]) {
    const x = R(cx + dx * rx), y = R(cy + dy * ry);
    px(ctx, x, y, '#ffffff'); px(ctx, x - 1, y, '#fff0a0'); px(ctx, x + 1, y, '#fff0a0'); px(ctx, x, y - 1, '#fff0a0'); px(ctx, x, y + 1, '#fff0a0');
  }
  if (boss) {   // a crown of hardened prism gel
    const y0 = topY - 1, w = R(rx * 0.9);
    ctx.fillStyle = '#d49e1c'; ctx.fillRect(R(cx - w / 2), y0 - 2, w, 3);
    ctx.fillStyle = '#f6cc3c'; ctx.fillRect(R(cx - w / 2), y0 - 2, w, 1);
    for (let i = 0; i < 5; i++) { const x = R(cx - w / 2 + (i * (w - 1)) / 4); px(ctx, x, y0 - 3, '#f6cc3c'); px(ctx, x, y0 - 4, '#fff0a0'); }
    for (const [i, col] of [[1, '#ff4a6a'], [2, '#4ad0ff'], [3, '#6ad04a']]) px(ctx, R(cx - w / 2 + (i * (w - 1)) / 4), y0 - 1, col);
  }
  monsterCache.set(key, c);
  return c;
}
for (const [k, M] of Object.entries(MONSTERS)) if (M.family === 'slime' && k !== 'slime') MONSTER_SPRITE[k] = (f) => slimeSpriteFor(k, f);

// ---------- the Howlwood wolves: one body plan, sized and coloured per wolf ----------
function wolfKind(key, w, h, P, d) {
  return beast(key, w, h, (ctx, f) => {
    const R = Math.round;
    legs(ctx, d.legs, d.legTop, d.legLen, f, P[2], P[1]);
    const [bx, by, brx, bry] = d.body;
    ball(ctx, bx, by, brx, bry, P, 0.05);
    if (d.ridge) for (let x = R(bx - brx * 0.6); x < R(bx + brx * 0.6); x += 2) px(ctx, x, R(by - bry) - (x % 4 ? 0 : 1), P[0]);
    const [tx, ty] = d.tail;
    for (let i = 0; i < d.tailLen; i++) { px(ctx, R(tx + i * 0.6), ty - i, P[3]); if (i < d.tailLen - 1) px(ctx, R(tx + 1 + i * 0.6), ty - i, P[2]); }
    const [hx, hy, hrx, hry] = d.head;
    if (d.mane) ball(ctx, hx + hrx * 0.9, hy + 1, hrx * 1.1, hry * 1.25, d.mane, 0.15);
    ball(ctx, hx, hy, hrx, hry, P, 0.1);
    const sl = d.snout;
    for (let x = 0; x < sl; x++) for (let y = 0; y < 2; y++) px(ctx, x, R(hy + 1 + y), y ? P[2] : P[3]);
    px(ctx, 0, R(hy + 1), '#101014');
    if (d.fangs) px(ctx, 2, R(hy + 3), '#f4f0e0');
    ctx.fillStyle = P[1];
    for (const ex of d.ears) ctx.fillRect(ex, R(hy - hry - 1), 2, 3);
    for (const ex of d.ears) px(ctx, ex, R(hy - hry - 1), P[3]);
    px(ctx, R(hx - hrx * 0.25), R(hy - 1), d.eye); px(ctx, R(hx - hrx * 0.25) - 1, R(hy - 1), '#100808');
    if (d.scar) { px(ctx, R(hx), R(hy - 2), '#c8a0a0'); px(ctx, R(hx) + 1, R(hy - 1), '#c8a0a0'); }
    for (let x = R(bx - brx * 0.55); x < R(bx + brx * 0.55); x++) px(ctx, x, R(by + bry - 1), P[4]);   // pale belly
  });
}
const PUP = ['#3e424a', '#5e646e', '#868c96', '#b4bac2', '#dce0e6'];
const TIMBER = ['#2a1a0e', '#4a321c', '#6e4e2e', '#987048', '#c49a6a'];
const DIRE = ['#0c0c10', '#1a1a20', '#2c2c34', '#44444e', '#6a6a76'];
const ALPHA_P = ['#2a2c32', '#464a54', '#6a707a', '#9aa0aa', '#cfd4da'];
Object.assign(MONSTER_SPRITE, {
  wolf_pup: wolfKind('wpup', 18, 13, PUP, { legs: [5, 7, 11, 13], legTop: 8, legLen: 4, body: [10.5, 7, 5.5, 3], tail: [15, 6], tailLen: 3,
    head: [4.5, 5.5, 3, 2.8], snout: 3, ears: [3, 6], eye: '#5ab0ff' }),
  timber_wolf: wolfKind('wtimber', 27, 18, TIMBER, { legs: [7, 10, 17, 20], legTop: 12, legLen: 6, body: [14, 10, 9, 4.4], tail: [22, 9], tailLen: 6,
    head: [6, 8, 3.8, 3.4], snout: 5, ears: [6, 9], eye: '#ffd84a' }),
  dire_wolf: wolfKind('wdire', 33, 22, DIRE, { legs: [9, 12, 22, 25], legTop: 14, legLen: 8, body: [18, 12, 11, 5.4], tail: [28, 11], tailLen: 7,
    head: [7, 10, 4.8, 4.2], snout: 6, ears: [7, 10], eye: '#ff3a2a', ridge: true, fangs: true }),
  wolf_alpha: wolfKind('walpha', 38, 26, ALPHA_P, { legs: [10, 14, 25, 29], legTop: 16, legLen: 9, body: [21, 14, 12.5, 6.2], tail: [32, 13], tailLen: 8,
    head: [8, 11, 5.4, 4.8], snout: 7, ears: [8, 12], eye: '#ffd84a', mane: ['#9aa0aa', '#cfd4da', '#eef0f4', '#ffffff'], scar: true, fangs: true, ridge: true }),
});
