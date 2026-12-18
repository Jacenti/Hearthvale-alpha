// The minimap (top-right, always on) and the small zone pictures the world map uses.
// A zone's picture is drawn once from the shared map: ground colours, buildings, trees, rocks and
// the ways out. The moving things (you, other players, monsters, townsfolk) go on top each frame.
import { W, H, T } from '/shared/map.js';
import { MONSTERS } from '/shared/game.js';

export const MINI = 4;   // minimap pixels per tile: 48 x 36 tiles -> 192 x 144

const GROUND = {
  [T.GRASS]: '#4f8a3c', [T.PATH]: '#c2a26a', [T.WATER]: '#3a78c0', [T.SAND]: '#e0cf8e', [T.FLOWER]: '#5d9a44',
  [T.DOCK]: '#8a6236', [T.PLAZA]: '#b8ab92', [T.FORGE]: '#5a4a40', [T.DIRT]: '#8e6a44', [T.CLIFF]: '#3c342e',
  [T.SNOW]: '#e8eef4', [T.ASH]: '#5a5050', [T.LAVA]: '#e8601c', [T.DEEP]: '#2a2c3a',
};
const TREE = { oak: '#2f6a2a', willow: '#4a8a3a', pine: '#1f5a3a', ashwood: '#5a4a3a', tree: '#2a6230' };
const ROCK = { copper: '#c07a4a', essence: '#c8c8e8', frost: '#a8e0ff', ember: '#ff8a4a', deepcrystal: '#b88aff' };
// Townsfolk and things you can use: shown as yellow pips
export const NPC_KINDS = new Set(['npc', 'person', 'folk']);
const USE_KINDS = new Set(['furnace', 'anvil', 'range', 'bench', 'well', 'altar', 'hboard', 'mirror', 'boat', 'cave', 'obelisk',
  'target', 'pyre', 'gate', 'door', 'chest', 'stall', 'board', 'glowcap']);

// The still picture of a zone, MINI pixels per tile (or s, if given)
export function zoneImage(m, s = MINI) {
  const c = document.createElement('canvas');
  c.width = W * s; c.height = H * s;
  const g = c.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    g.fillStyle = GROUND[m.g[y * W + x]] || '#4f8a3c';
    g.fillRect(x * s, y * s, s, s);
  }
  // A soft edge where land meets water, so ponds and shores read at a glance
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (m.g[y * W + x] !== T.WATER) continue;
    const up = y > 0 ? m.g[(y - 1) * W + x] : T.WATER;
    if (up !== T.WATER) g.fillRect(x * s, y * s, s, Math.max(1, s >> 2));
  }
  for (const o of m.objs) {
    const w = o.w || 1, h = o.h || 1;
    if (o.kind === 'building') {
      g.fillStyle = '#6a3a2a'; g.fillRect(o.x * s, o.y * s, w * s, h * s);
      g.fillStyle = '#9a5a3a'; g.fillRect(o.x * s + 1, o.y * s + 1, w * s - 2, Math.max(1, h * s / 2 - 1));
    } else if (o.kind === 'fence' || o.kind === 'ruin') {
      g.fillStyle = o.kind === 'ruin' ? '#7a7068' : '#6a4a2a'; g.fillRect(o.x * s, o.y * s, w * s, h * s);
    } else if (o.kind === 'stall') {
      g.fillStyle = '#c84a3a'; g.fillRect(o.x * s, o.y * s, w * s, h * s);
    } else if (o.kind === 'rock') {
      g.fillStyle = ROCK[o.type] || '#8a8a8a';
      g.fillRect(o.x * s + 1, o.y * s + 1, s - 1, s - 1);
    } else if (o.kind === 'spot') {
      g.fillStyle = '#bfe8ff'; g.fillRect(o.x * s + 1, o.y * s + 1, s - 2, s - 2);
    }
  }
  // Trees last, as round crowns, so they sit over the ground like they do in the world
  for (const o of m.objs) {
    if (o.kind !== 'tree') continue;
    g.fillStyle = TREE[o.type] || TREE.tree;
    g.beginPath(); g.arc(o.x * s + s / 2, o.y * s - s * 0.6, s * 1.9, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath(); g.arc(o.x * s + s * 0.1, o.y * s - s * 1.2, s * 0.8, 0, Math.PI * 2); g.fill();
  }
  // The ways out glow gold at the edge
  g.fillStyle = '#ffd84a';
  for (const e of m.exits) g.fillRect(e.x * s, e.y * s, s, s);
  return c;
}

// Draw the minimap: the zone picture, then townsfolk, monsters, players and you, and the part of
// the zone on screen as a frame.
export function drawMinimap(g, img, { m, mobs, players, me, view, now, s = MINI }) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.drawImage(img, 0, 0);
  const pip = (x, y, col, r = s * 0.55, ring) => {
    g.beginPath(); g.arc(x * s + s / 2, y * s + s / 2, r, 0, Math.PI * 2);
    g.fillStyle = col; g.fill();
    if (ring) { g.lineWidth = 1; g.strokeStyle = ring; g.stroke(); }
  };
  for (const o of m.objs) {
    if (NPC_KINDS.has(o.kind)) pip(o.x, o.y, '#ffe066', s * 0.5, '#5a4400');
    else if (USE_KINDS.has(o.kind) && o.kind !== 'glowcap' && o.kind !== 'stall') pip(o.x, o.y, '#8ad8ff', s * 0.4);
  }
  for (const mb of mobs) {
    const M = MONSTERS[mb.type];
    if (!M) continue;
    if (M.boss) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      pip(mb.x, mb.y, `rgba(200,80,255,${0.25 + 0.25 * pulse})`, s * 1.6);
      pip(mb.x, mb.y, '#d060ff', s * 0.85, '#2a0030');
    } else pip(mb.x, mb.y, M.aggro ? '#ff4a3a' : '#ff9a4a', s * 0.5, '#3a0800');
  }
  for (const p of players) if (p.id !== me?.id) pip(p.x, p.y, '#ffffff', s * 0.6, '#1a3a6a');
  if (view) {
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.strokeRect(Math.round(view.x * s) + 0.5, Math.round(view.y * s) + 0.5, Math.round(view.w * s) - 1, Math.round(view.h * s) - 1);
  }
  if (me) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 300);
    g.beginPath(); g.arc(me.x * s + s / 2, me.y * s + s / 2, s * (1.1 + 0.5 * pulse), 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,216,74,0.35)'; g.fill();
    pip(me.x, me.y, '#ffd84a', s * 0.8, '#1a1008');
  }
}
