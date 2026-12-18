// Which way a hero faces, from how it moved. Shared by the client (and the smoke test).
// Directions: 'down' (towards the viewer), 'up' (away), 'left', 'right'.
export const DIRS = ['down', 'up', 'left', 'right'];

// dx, dy: the move in tiles (any size). prev: the last direction, kept when standing still, and
// on an exact diagonal when it is one of the two ways being walked (so the hero does not flicker).
export function faceDir(dx, dy, prev = 'down') {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax < 1e-6 && ay < 1e-6) return prev || 'down';
  const h = dx > 0 ? 'right' : 'left', v = dy > 0 ? 'down' : 'up';
  if (ax > ay + 1e-6) return h;
  if (ay > ax + 1e-6) return v;
  return prev === v ? v : h;
}

// How the hero sprite for a direction is drawn: which view (front, back or side), whether to mirror
// the side view, and f, the way held weapons and tools point (1 = to the right of the screen).
// The weapon hand is the hero's right hand: screen left from the front, screen right from the back.
export function viewOf(dir) {
  switch (dir) {
    case 'up': return { view: 'up', mirror: false, f: 1 };
    case 'left': return { view: 'side', mirror: true, f: -1 };
    case 'right': return { view: 'side', mirror: false, f: 1 };
    default: return { view: 'down', mirror: false, f: -1 };
  }
}
