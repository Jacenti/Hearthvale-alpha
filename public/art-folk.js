// Sprite overhaul: townsfolk (makeFolk) and Elder Maren (makeElder), drawn with the hero's painter
// and lighting so they stand beside players as the same kind of people. Each named person has their
// own build, clothes, hair and something in hand; unnamed folk fall back on their look number.
// Canvases are .hd (2 detail px per world px): 40 x 72 detail = 20 x 36 world px, feet on the ground
// line 4 detail px above the bottom, centred. Since the Knight (2026-12-16) they face the viewer with
// flat cel shading, like hero.js's makeFront; builds follow hero.js BUILDS, tweaked (stout, elder, lady...).
import { painter, ramp, mix, SKIN } from '/hero.js';

const TILE = 16;
const CW = 40, CH = 72, G = 68, CX = 20;   // canvas size, ground line and centre, detail px
const R0 = Math.round;

// ---------- builds (hero.js BUILDS, plus folk variants) ----------
const BUILD = {
  heroic: { DH: 56, headRx: 4.6, headRy: 5.2, neck: 2.6, sh: 8.4, chestRy: 4.6, torso: 11, waist: 4.6, hipW: 2.7, thigh: 8.4, shin: 8, limb: 1, upper: 6.5, fore: 5.8 },
  brawny: { DH: 54, headRx: 4.8, headRy: 5.3, neck: 2.2, sh: 9.6, chestRy: 5.2, torso: 11, waist: 5.4, hipW: 3, thigh: 7.6, shin: 7.4, limb: 1.25, upper: 6.2, fore: 5.6 },
  lean: { DH: 58, headRx: 4.4, headRy: 5, neck: 2.8, sh: 7.4, chestRy: 4.2, torso: 11.5, waist: 4.2, hipW: 2.5, thigh: 9.2, shin: 8.8, limb: 0.85, upper: 7, fore: 6.2 },
  stout: { DH: 52, headRx: 4.8, headRy: 5.2, neck: 1.8, sh: 8.8, chestRy: 5, torso: 10.5, waist: 6.4, hipW: 3, thigh: 7, shin: 7, limb: 1.15, upper: 6, fore: 5.4, belly: 1 },
  elder: { DH: 50, headRx: 4.5, headRy: 5, neck: 2, sh: 7, chestRy: 4.3, torso: 10, waist: 4.8, hipW: 2.5, thigh: 7.2, shin: 7.2, limb: 0.88, upper: 6, fore: 5.4, stoop: 1.2 },
  lady: { DH: 54, headRx: 4.4, headRy: 5, neck: 2.8, sh: 6.8, chestRy: 4.2, torso: 10.5, waist: 3.8, hipW: 2.5, thigh: 8.4, shin: 8, limb: 0.85, upper: 6.4, fore: 5.6, fem: 1 },
  matron: { DH: 50, headRx: 4.6, headRy: 5, neck: 2, sh: 7.8, chestRy: 4.8, torso: 10, waist: 5.6, hipW: 2.8, thigh: 7, shin: 7, limb: 1.05, upper: 5.8, fore: 5.3, fem: 1, belly: 0.6 },
};

// ---------- palettes ----------
const SK = {
  base: SKIN,
  fair: ramp('#b07a64', '#eebca0', '#fde0cc'),
  tan: ramp('#8a5034', '#c08058', '#e6ae80'),
  olive: ramp('#7a5434', '#b08a5c', '#dcb486'),
  deep: ramp('#4a2616', '#7a4a2c', '#a8704a'),
  weathered: ramp('#7a4430', '#b27450', '#d89c74'),
};
const HAIRS = {
  brown: ramp('#3a1e0c', '#6a3a1a', '#9a5a2a'), black: ramp('#140c0a', '#2a1a14', '#4a3024'),
  blond: ramp('#8a6420', '#c89a3a', '#f0c860'), red: ramp('#5a160c', '#8a2a1a', '#c8503a'),
  grey: ramp('#5a5660', '#8e8a94', '#c4c0c8'), white: ramp('#9a98a8', '#d4d2de', '#ffffff'),
  salt: ramp('#3a3430', '#6a625c', '#a8a29a'),
};
const TUNICS = [
  ['#244a9a', '#3a6ad0', '#6a98f0'], ['#8a2424', '#c8403a', '#f07a6a'],
  ['#24642a', '#3a9a3a', '#7ad06a'], ['#4e2e8a', '#7a50c8', '#b08af0'],
  ['#9a5214', '#d8822a', '#ffb46a'], ['#18706a', '#2aa49a', '#6adcd0'],
  ['#5a5a66', '#8a8a96', '#c8c8d0'], ['#9a7414', '#d8aa2a', '#ffe07a'],
].map((c) => ramp(c[0], c[1], c[2]));
const HAIR_BY_LOOK = [HAIRS.brown, HAIRS.black, HAIRS.blond, HAIRS.red];
const TROUSERS = ramp('#2e261e', '#4a3e30', '#6a5a46');
const BOOTS = ramp('#24140a', '#3a2414', '#5a3a22');
const BELT = ramp('#2e1c0e', '#5a3a20', '#7a5230');
const GOLD = ramp('#7a5410', '#d8aa2a', '#ffe88a');
const BRASS = ramp('#6a4a14', '#b8902e', '#f0d070');
const IRON = ramp('#22222a', '#4a4a56', '#8a8a98');
const WOOD = ramp('#3a2210', '#6a4424', '#9a6a3a');
const NIGHT = ramp('#0e0c14', '#211d2b', '#443c56');
const WHITE = ramp('#9a9aa8', '#dcdce6', '#ffffff');

// ---------- the cast ----------
// Builds, clothes and props for each named person. Anything left out falls back on the defaults.
function cast(o) {
  const look = o.look ?? 0;
  const lookTop = TUNICS[look % 8], lookHair = HAIR_BY_LOOK[(look >> 3) % 4];
  switch (o.name) {
    case 'Elder Maren':   // the village elder: stooped, white braid, violet robe, a staff with a green stone
      return { Q: 'elder', fem: 1, stoop: 0.35, neck: 1, skin: SK.fair, old: 1, blush: 1, hair: { R: HAIRS.white, style: 'braid' },
        top: ramp('#3e2468', '#6a44a0', '#9a74d0'), long: 1, belt: GOLD, robe: { R: ramp('#3e2468', '#6a44a0', '#9a74d0'), trim: '#e8c050' },
        shawl: ramp('#2a4a3a', '#4a7a5a', '#7aaa84'), front: 'hold', prop: 'staff' };
    case 'Ferryman Ossel':   // weathered old boatman with a knit cap, oilskin jacket and a punt pole
      return { Q: 'elder', stoop: 0.6, skin: SK.weathered, old: 1, hair: { R: HAIRS.grey, style: 'crop' }, beard: { R: HAIRS.grey, style: 'full' },
        hat: { kind: 'knit', R: ramp('#5a2014', '#9a3a22', '#c8664a') }, top: ramp('#3a4020', '#646a30', '#9aa050'), long: 1,
        pants: ramp('#1e2a3a', '#34465a', '#566a80'), front: 'hold', prop: 'pole', buttons: '#c8b88a' };
    case 'Fletcher Rowan':   // lean woodsman with a feathered cap, a leather vest, a quiver and a bow
      return { Q: 'lean', skin: SK.tan, hair: { R: HAIRS.red, style: 'tail' }, beard: { R: HAIRS.red, style: 'stubble' },
        hat: { kind: 'feather', R: ramp('#24401e', '#3e6a30', '#6a9a4a'), feather: ramp('#6a1a10', '#c03a1e', '#ff8a5a') },
        top: ramp('#5a4a2a', '#8a7a4a', '#bcae78'), vest: ramp('#3a2414', '#6a4424', '#9a6a3e'),
        pants: ramp('#2a3a22', '#40563a', '#5e7a54'), front: 'hold', prop: 'bow', quiver: 1 };
    case 'Shopkeeper Wenna':   // round, cheerful, hair in a bun, a long dress and a white apron
      return { Q: 'matron', skin: SK.base, hair: { R: HAIRS.brown, style: 'bun' }, top: ramp('#7a2a3a', '#b0485a', '#e0788a'),
        skirt: { R: ramp('#5a1e2a', '#8a3446', '#b85a6a') }, apron: ramp('#9a9a8a', '#e8e4d4', '#ffffff'), front: 'hip', blush: 1 };
    case 'Fishmonger Brask':   // a big bald man with a bushy beard, a rubber apron and a fish by the tail
      return { Q: 'brawny', flip: 1, skin: SK.olive, hair: { R: HAIRS.black, style: 'bald' }, beard: { R: HAIRS.black, style: 'full' },
        top: ramp('#8a8a7a', '#c8c4ae', '#ecead8'), rolled: 1, apron: ramp('#3a2414', '#6a4628', '#9a7044'),
        pants: ramp('#262a2e', '#3e444a', '#5e666e'), boots: ramp('#1a2a1a', '#2a422a', '#3e5e3e'), prop: 'fish' };
    case 'Merchant':   // a plump trader in a fur-trimmed coat with a round cap and a fat purse
      return { Q: 'stout', skin: SK.fair, hair: { R: lookHair, style: 'crop' }, beard: { R: lookHair, style: 'stache' },
        hat: { kind: 'round', R: ramp('#2a1a3a', '#4a2e5e', '#7a5090'), fur: ramp('#6a5030', '#a8885a', '#dcc090') },
        top: ramp('#5a1a14', '#9a3020', '#d0583a'), long: 1, coat: { R: ramp('#5a1a14', '#9a3020', '#d0583a'), to: 'knee', fur: ramp('#6a5030', '#a8885a', '#dcc090') },
        buttons: '#ffd84a', front: 'hold', prop: 'purse' };
    case 'Harbourmaster':   // a stern officer in a long navy coat and peaked cap, spyglass in hand
      return { Q: 'heroic', skin: SK.base, hair: { R: HAIRS.salt, style: 'crop' }, beard: { R: HAIRS.salt, style: 'stache' }, old: 1,
        hat: { kind: 'peaked', R: ramp('#101a30', '#1e2e50', '#3a5080') }, top: ramp('#101a30', '#1e2e50', '#3a5080'), long: 1,
        coat: { R: ramp('#101a30', '#1e2e50', '#3a5080'), to: 'knee' }, buttons: '#e8c050', pants: ramp('#1a1a22', '#2e2e3a', '#4a4a5a'),
        front: 'hold', prop: 'spyglass' };
    case 'Lamplighter Hask':   // a tall, thin old man in a tall hat and long coat, with a lit lantern on a pole
      return { Q: 'lean', stoop: 0.5, skin: SK.fair, old: 1, hair: { R: HAIRS.grey, style: 'crop' }, beard: { R: HAIRS.grey, style: 'stache' },
        hat: { kind: 'tall', R: ramp('#14141a', '#2a2a34', '#4a4a5a'), band: '#8a6a3a' }, top: ramp('#2a2018', '#4a3a2a', '#6e5a44'), long: 1,
        coat: { R: ramp('#2a2018', '#4a3a2a', '#6e5a44'), to: 'shin' }, scarf: ramp('#6a1a14', '#a83020', '#e05a3a'), front: 'hold', prop: 'lantern' };
    case 'Captain Isolde Brack':   // a tall captain with a tied-back tail, a gold-banded hat, a navy coat and sabre
      return { Q: 'lean', fem: 1, skin: SK.tan, hair: { R: HAIRS.black, style: 'tail' }, hat: { kind: 'sea', R: ramp('#0c1426', '#182440', '#2e4068'), band: GOLD },
        top: ramp('#0c1426', '#1a2a4a', '#34507a'), long: 1, coat: { R: ramp('#0c1426', '#1a2a4a', '#34507a'), to: 'knee', trim: '#d8aa2a' },
        shirt: '#ece6d6', buttons: '#ffd84a', epaulettes: 1, pants: ramp('#5a4a34', '#8a7656', '#b8a47e'), boots: ramp('#120a06', '#2a1a10', '#4a3020'),
        tallBoots: 1, back: 'hip', sabre: 1 };
    case 'Lady Vane':   // a noblewoman in a violet gown, a plumed hat and a gold chain
      return { Q: 'lady', skin: SK.fair, hair: { R: HAIRS.blond, style: 'long' }, hat: { kind: 'plume', R: ramp('#2e1a5a', '#4e2e8a', '#7a54b8'), plume: WHITE },
        top: ramp('#3a1e6a', '#5e36a0', '#8a62d0'), long: 1, skirt: { R: ramp('#3a1e6a', '#5e36a0', '#8a62d0'), gown: 1, trim: '#e8c050' },
        chain: 1, front: 'hold', prop: 'fan', blush: 1 };
    case 'Pyrekeeper Odran':   // a soot-grey hooded keeper of the pyres with ember-red trim and a swinging censer
      return { Q: 'brawny', skin: SK.deep, beard: { R: HAIRS.salt, style: 'full' }, hat: { kind: 'hood', R: ramp('#262022', '#463c3c', '#6a5e5a') },
        top: ramp('#262022', '#463c3c', '#6a5e5a'), long: 1, robe: { R: ramp('#262022', '#463c3c', '#6a5e5a'), trim: '#ff7a2a' }, belt: ramp('#4a0e08', '#8a2414', '#c84a24'),
        prop: 'censer' };
    case 'Magus Corvane':   // a dark wizard: black robes edged in violet, a tall crooked hat, a long white beard and a crystal staff
      return { Q: 'elder', stoop: 0.5, skin: SK.fair, old: 1, hair: { R: HAIRS.white, style: 'long' }, beard: { R: HAIRS.white, style: 'long' },
        hat: { kind: 'wizard', R: NIGHT, band: '#8a4ae0' }, top: NIGHT, long: 1, robe: { R: NIGHT, trim: '#8a4ae0' }, belt: ramp('#3a1a6a', '#6a3ab0', '#a878f0'),
        eyes: '#c88aff', front: 'hold', prop: 'crystal' };
  }
  // Unnamed folk: dressed by their trade (o.type) or their stage 7 finery (o.dress), coloured by look
  const base = { Q: ['heroic', 'brawny', 'lean'][look % 3], skin: [SK.base, SK.tan, SK.fair, SK.olive, SK.deep][look % 5], hair: { R: lookHair, style: ['short', 'crop', 'tail', 'long'][(look >> 2) % 4] }, top: lookTop };
  const SEA = [ramp('#6a1410', '#b8302a', '#e86a5a'), ramp('#14244a', '#2a4a8a', '#5a7ac0'), ramp('#14423e', '#1e7068', '#4aa89a'), ramp('#6a4a10', '#c89a2a', '#f0d070')];
  if (o.type === 'sailor') return { ...base, Q: look % 2 ? 'brawny' : 'heroic', top: ramp('#9a9aa8', '#e0e0e8', '#ffffff'), stripes: SEA[(look + 1) % 2][2], rolled: 1,
    hat: { kind: 'kerchief', R: SEA[(look >> 1) % 3] }, beard: look % 2 ? { R: lookHair, style: 'stubble' } : null, pants: ramp('#1a2236', '#2a3654', '#465678'), front: look % 2 ? 'hip' : 'down' };
  if (o.dress === 'captain') return { ...base, hat: { kind: 'sea', R: ramp('#0c1426', '#182440', '#2e4068'), band: GOLD }, top: ramp('#0c1426', '#1a2a4a', '#34507a'), long: 1, epaulettes: 1, buttons: '#ffd84a' };
  if (o.dress === 'noble') return { ...base, hat: { kind: 'plume', R: ramp('#2e1a5a', '#4e2e8a', '#7a54b8'), plume: WHITE }, top: ramp('#3a1e6a', '#5e36a0', '#8a62d0'), long: 1, chain: 1 };
  if (o.type === 'merchant') return { ...base, Q: 'stout', coat: { R: lookTop, to: 'knee' }, long: 1, buttons: '#ffd84a', front: 'hold', prop: 'purse' };
  return base;
}

// ---------- the painter at work ----------
// Folk face the viewer with the Knight's flat cel shading (hero.js makeFront), so they stand beside
// players as the same kind of people. The right hand (+x) holds the prop; flip mirrors the figure.
function person(D) {
  const Q = { ...BUILD[D.Q || 'heroic'] };
  if (D.fem) Q.fem = 1;
  Q.headRx += 0.4; Q.headRy += 0.2;   // a touch bigger heads, like the Knight
  if (D.neck != null) Q.neck = D.neck;
  const stoop = D.stoop ?? Q.stoop ?? 0;
  const P = painter(CW, CH, { cel: true }), cx = CX, L = Q.limb, S = D.skin || SKIN;
  const TOP = D.top, PANTS = D.pants || TROUSERS, BT = D.boots || BOOTS;
  const footY = G - 2.6, ankleY = G - 4.8, kneeY = ankleY - Q.shin, hipY = kneeY - Q.thigh;
  const waistY = hipY - 2.6, shY = waistY - Q.torso + stoop * 0.6, chestY = shY + Q.chestRy * 0.95;
  const hx = cx, rx = Q.headRx, ry = Q.headRy, headY = shY - Q.neck - ry + 1.4 + stoop * 1.2;
  const coatTo = D.coat ? (D.coat.to === 'shin' ? kneeY + Q.shin * 0.55 : kneeY + 1.2) : 0;
  const HR = D.hair?.R;
  const draws = [];   // little animated touches: [kind, x, y]
  const hem = (R, y, trim) => { for (let x = 0; x < CW; x++) { const c = P.get(x, y); if (c && R.includes(c)) P.px(x, y, trim); } };

  // 1. Things behind the body: long hair, a ponytail, a quiver
  if (D.hair?.style === 'long') for (const s of [-1, 1]) P.cap(hx + s * (rx - 0.6), headY, hx + s * (rx + 0.4), shY + 4.5, 2.6, 2, HR, { bright: -0.08 });
  if (D.hair?.style === 'tail') P.cap(hx + rx - 1, headY - 0.5, hx + rx + 1.6, headY + 6, 1.6, 0.9, HR, { bright: -0.05 });
  if (D.quiver) {
    const qx = cx + Q.sh * 0.45, qy = shY - 3.4;
    P.cap(qx, qy, cx - Q.sh * 0.3, waistY - 1, 1.9, 2.2, ramp('#3a2414', '#6a4424', '#9a6a3e'), { bright: -0.05 });
    for (const [dx, c] of [[-1.4, '#e8e0d0'], [0, '#c03a1e'], [1.4, '#e8e0d0']]) {   // fletchings over the shoulder
      const x = R0(qx + dx), y = R0(qy - 1.2 - Math.abs(dx) * 0.3);
      P.px(x, y, c); P.px(x, y - 1, c); P.px(x + 1, y, mix(c, '#000000', 0.3));
    }
  }

  // 2. Legs (only the feet show under a robe or a long skirt)
  const covered = D.robe || D.skirt;
  for (const s of [-1, 1]) {
    const lx = cx + s * Q.hipW, ax = lx + s * 0.4, bright = s < 0 ? 0.05 : -0.08;
    if (!covered) {
      P.cap(lx, hipY, lx + s * 0.2, kneeY, 3 * L, 2.5 * L, PANTS, { bright });
      P.cap(lx + s * 0.2, kneeY, ax, ankleY, 2.5 * L, 2 * L, PANTS, { bright });
      const top = D.tallBoots ? kneeY - 0.5 : kneeY + Q.shin * 0.45;
      P.cap(lx + s * 0.25, top, ax, ankleY + 0.5, 2.6 * L, 2.3 * L, BT, { bright });
      if (D.tallBoots) for (let x = R0(lx - 2.6 * L); x <= R0(lx + 2.6 * L); x++) if (P.get(x, R0(top - 1))) P.px(x, R0(top - 1), BT[4]);   // turned-down cuff
    }
    P.ell(ax, footY, 2.8 * L, 2, BT, { bright });
  }

  // 3. Coats, robes and skirts over the legs
  if (D.coat) {
    const w = Q.waist + (Q.belly ? 1.2 : 0.6), f = D.coat.to === 'shin' ? 3 : 2.2;
    for (const s of [-1, 1]) P.poly([[cx + s * (w + 0.4), waistY - 1], [cx, waistY - 1], [cx + s * 1.4, coatTo], [cx + s * (w + f), coatTo]], D.coat.R, { noRim: true, bright: s < 0 ? 0 : -0.08 });
    if (D.coat.trim) hem(D.coat.R, R0(coatTo - 1), D.coat.trim);
    if (D.coat.fur) for (const s of [-1, 1]) P.cap(cx + s * 1.6, coatTo - 0.6, cx + s * (w + f - 0.5), coatTo - 0.6, 1.2, 1.2, D.coat.fur, { dither: 1.2 });
  }
  if (D.robe) {
    const w = Q.waist + 0.8;
    P.poly([[cx - w, waistY - 1], [cx + w, waistY - 1], [cx + w + 3.6, ankleY + 0.4], [cx - w - 3.6, ankleY + 0.4]], D.robe.R, { noRim: true });
    for (const dx of [-3, 2]) for (let y = R0(waistY + 1 + (dx > 0 ? 1 : 0)); y < R0(ankleY); y += 3) { const x = R0(cx + dx + (dx * (y - waistY)) / 30); if (P.get(x, y)) P.px(x, y, D.robe.R[1]); }   // folds
    hem(D.robe.R, R0(ankleY - 0.2), D.robe.trim); hem(D.robe.R, R0(ankleY - 1.2), D.robe.R[1]);
  }
  if (D.skirt) {
    const w = Q.waist + 0.6, f = D.skirt.gown ? 6 : 3.4;
    P.poly([[cx - w, waistY - 0.6], [cx + w, waistY - 0.6], [cx + w + f, ankleY + 0.8], [cx - w - f, ankleY + 0.8]], D.skirt.R, { noRim: true });
    if (D.skirt.gown) {
      for (const dx of [-4, 0, 4]) for (let y = R0(waistY + 3); y < R0(ankleY); y++) { const x = R0(cx + dx + (dx * (y - waistY)) / 16); if (P.get(x, y)) P.px(x, y, D.skirt.R[2]); }
      hem(D.skirt.R, R0(ankleY), D.skirt.trim);
    }
  }
  // A sabre hanging at the left hip
  if (D.sabre) {
    P.cap(cx - Q.waist - 0.8, waistY + 1.5, cx - Q.waist - 3.4, kneeY + 4, 1.1, 0.9, ramp('#120a06', '#2a1a10', '#4a3020'));
    P.px(R0(cx - Q.waist - 0.8), R0(waistY + 1), '#d8aa2a'); P.px(R0(cx - Q.waist - 1.8), R0(waistY + 1.4), '#d8aa2a');
  }

  // 4. Hips and torso
  if (!covered) P.ell(cx, hipY - 0.8, Q.waist + 0.9, 2.8, D.coat ? D.coat.R : PANTS);
  P.cap(cx, chestY + 1.5, cx, waistY + 0.6, Q.sh * 0.7, Q.waist + (Q.belly ? 0.8 : 0), TOP);
  P.ell(cx, chestY, Q.sh, Q.chestRy, TOP);
  if (Q.belly) P.ell(cx, waistY - 3, Q.waist + 1.2, 4.2 * Q.belly + 1, TOP, { noRim: true });
  if (Q.fem && !D.vest) P.ell(cx, chestY + 1.2, Q.sh * 0.55, Q.chestRy * 0.5, TOP, { noRim: true, bright: 0.05 });
  if (D.stripes) for (let y = R0(shY); y <= R0(waistY); y += 2) for (let x = 0; x < CW; x++) { const c = P.get(x, y); if (c && TOP.includes(c) && c !== TOP[0]) P.px(x, y, mix(D.stripes, c, 0.25)); }
  // A leather vest, open down the front
  if (D.vest) {
    const open = (x) => x < cx - 1.5 || x > cx + 1.5;
    P.ell(cx, chestY + 0.4, Q.sh * 0.92, Q.chestRy * 0.95, D.vest, { clip: open });
    P.cap(cx, chestY + 2, cx, waistY, Q.sh * 0.62, Q.waist + 0.2, D.vest, { clip: open });
  }
  // Collar, shirt, buttons
  if (D.shirt) for (let y = R0(shY); y <= R0(shY + 5); y++) { const w = R0((shY + 5 - y) * 0.45); for (let x = cx - 1 - w; x <= cx + w; x++) if (P.get(x, y)) P.px(x, y, D.shirt); }
  else if (!D.stripes && !D.robe) { P.px(cx - 1, R0(shY + 1), TOP[1]); P.px(cx, R0(shY + 1), TOP[1]); P.px(cx - 1, R0(shY + 2), TOP[1]); }
  if (D.buttons) for (let y = R0(shY + 4); y <= R0(waistY - 1); y += 3) if (P.get(cx, y)) { P.px(cx, y, D.buttons); P.px(cx - 1, y, TOP[1]); }
  // Belt
  const belt = D.belt === undefined ? (D.apron || D.skirt?.gown ? null : BELT) : D.belt;
  if (belt) {
    for (let x = 0; x < CW; x++) for (const y of [R0(waistY), R0(waistY + 1)]) if (P.get(x, y) && Math.abs(x + 0.5 - cx) <= Q.waist + (Q.belly ? 2 : 1)) P.px(x, y, y === R0(waistY) ? belt[3] : belt[2]);
    if (belt !== GOLD) for (const x of [cx - 1, cx]) { P.px(x, R0(waistY), '#ffd84a'); P.px(x, R0(waistY + 1), '#c8a02a'); }
  }
  // An apron: a bib with straps and a skirt to the knee, with a pocket
  if (D.apron) {
    const w = Q.waist + (Q.belly ? 1.6 : 0.4);
    P.poly([[cx - 3, shY + 2.4], [cx + 3, shY + 2.4], [cx + 3.4, waistY], [cx - 3.4, waistY]], D.apron, { noRim: true, vy: -0.2 });
    P.poly([[cx - w, waistY - 0.4], [cx + w, waistY - 0.4], [cx + w + 1.2, kneeY + 2], [cx - w - 1.2, kneeY + 2]], D.apron, { vy: 0 });
    for (let x = 0; x < CW; x++) if (P.get(x, R0(waistY - 0.4)) && D.apron.includes(P.get(x, R0(waistY - 0.4)))) P.px(x, R0(waistY - 0.4), D.apron[2]);   // waistband
    for (let y = R0(waistY + 3); y <= R0(waistY + 6); y++) for (let x = cx - 2; x <= cx + 1; x++) if (P.get(x, y)) P.px(x, y, y === R0(waistY + 3) ? D.apron[1] : D.apron[2]);   // pocket
    for (const s of [-1, 1]) for (let y = R0(shY); y <= R0(shY + 2.4); y++) P.px(R0(cx + s * 3) - (s < 0 ? 0 : 1), y, D.apron[3]);   // straps
  }
  // A shawl over both shoulders, pinned at the throat
  if (D.shawl) {
    P.poly([[cx - Q.sh - 0.8, shY + 0.6], [cx + Q.sh + 0.8, shY + 0.6], [cx + Q.sh * 0.55, chestY + 3], [cx, chestY + 4.8], [cx - Q.sh * 0.55, chestY + 3]], D.shawl, { vy: -0.3 });
    P.px(cx - 1, R0(shY + 2), '#e8c050'); P.px(cx, R0(shY + 2), '#fff0a0');
  }
  // A gold chain with a pendant
  if (D.chain) {
    const half = Q.sh * 0.55;
    for (let x = R0(cx - half); x <= R0(cx + half); x++) { const d = (x + 0.5 - cx) / half, y = R0(shY + 1.2 + 4 * (1 - d * d)); if (P.get(x, y)) P.px(x, y, x % 2 ? '#ffd84a' : '#c8a02a'); }
    P.px(cx - 1, R0(shY + 5.8), '#c8302a'); P.px(cx, R0(shY + 5.8), '#c8302a'); P.px(cx - 1, R0(shY + 6.8), '#ffd84a');
  }

  // 5. Arms: shoulder, elbow, wrist, posed. Hands are drawn after the prop.
  const arm = (side, pose) => {
    const sx = cx + side * (Q.sh - 0.6), sy = shY + 2, bright = side < 0 ? 0.03 : -0.08;
    let ex = sx + side * 1.1, ey = sy + Q.upper, wx = ex + side * 0.2, wy = ey + Q.fore;
    if (pose === 'hold') { ex = sx + side * 1.6; ey = sy + Q.upper * 0.95; wx = ex + side * 0.4; wy = ey + Q.fore * 0.55; }   // forearm toward us
    if (pose === 'hip') { ex = sx + side * 3.6; ey = sy + Q.upper * 0.75; wx = cx + side * (Q.waist + (Q.belly ? 1.8 : 0.6)); wy = waistY - 0.4; }
    const sleeve = D.sleeve || TOP;
    P.ell(sx, sy, 2.8 * L, 2.6, D.shawl || sleeve, { bright });
    P.cap(sx, sy, ex, ey, 2.5 * L, 2.1 * L, sleeve, { bright });
    P.cap(ex, ey, wx, wy, 2.1 * L, 1.8 * L, D.rolled ? S : (D.long ? sleeve : S), { bright });
    if (D.long && D.coat?.fur) P.cap(wx - 1, wy - 0.2, wx + 1, wy - 0.2, 1.4 * L, 1.4 * L, D.coat.fur, { dither: 1.2 });
    else if (D.long && D.robe) for (let x = R0(wx - 2); x <= R0(wx + 2); x++) if (P.get(x, R0(wy - 0.5))) P.px(x, R0(wy - 0.5), D.robe.trim);
    const h = pose === 'hip' ? { x: wx, y: wy } : { x: wx, y: wy + 1.4 };
    return { ...h, draw: () => P.ell(h.x, h.y, 1.8 * L, 2 * L, S, { bright }) };
  };
  const back = arm(-1, D.back || 'down'), front = arm(1, D.front || 'down');
  if (D.epaulettes) for (const s of [-1, 1]) epaulette(P, cx + s * (Q.sh - 0.6), shY + 1, s < 0 ? 0 : -0.1);
  back.draw();

  // 6. The prop in the right hand, then the hand over it
  const fx = R0(front.x), fy = front.y;
  switch (D.prop) {
    case 'staff': {   // a gnarled staff with a crook holding a green stone
      const X = front.x + 0.6;
      P.cap(X, ankleY + 2, X - 0.4, fy - 8, 1, 1.1, WOOD);
      P.cap(X - 0.4, fy - 8, X + 0.4, fy - 20, 1.1, 1, WOOD, { bright: 0.05 });
      P.cap(X + 0.4, fy - 20, X - 1.6, fy - 26, 1, 0.9, WOOD, { bright: 0.05 });
      P.cap(X - 1.6, fy - 26, X + 1.6, fy - 28.6, 0.9, 0.8, WOOD, { bright: 0.1 });
      P.ell(X + 1.2, fy - 24.6, 2.3, 2.4, ramp('#0e4a2a', '#22904e', '#6ae49a'), { metal: true });
      P.px(R0(X + 3), R0(fy - 18), '#4a8a3a'); P.px(R0(X + 3.6), R0(fy - 17), '#6ab04a');   // a sprig of leaves
      draws.push(['stone', R0(X + 0.6), R0(fy - 25.4)]);
      break;
    }
    case 'crystal': {   // a black staff whose claw holds a violet crystal
      const X = front.x + 0.8, top = fy - 22;
      P.cap(X, ankleY + 2, X, top + 5, 1, 1.1, ramp('#140e14', '#332632', '#5e4a5a'));
      for (const s of [-1, 1]) { P.cap(X, top + 5, X + s * 2.8, top + 1.5, 1, 0.8, IRON); P.cap(X + s * 2.8, top + 1.5, X + s * 2, top - 2.5, 0.8, 0.5, IRON); }
      P.poly([[X - 2, top], [X, top - 6], [X + 2, top], [X, top + 4]], ramp('#4a1a8a', '#9a4af0', '#e0b8ff'), { metal: true });
      draws.push(['crystal', R0(X), R0(top - 1)]);
      break;
    }
    case 'pole':   // a long punt pole, wet at the foot
      P.cap(front.x + 0.4, G - 1, front.x + 0.4, shY - 18, 0.9, 0.9, ramp('#4a3420', '#7a5a38', '#a8845a'));
      for (let y = G - 8; y < G - 1; y++) if (P.get(R0(front.x + 0.4), y)) P.px(R0(front.x + 0.4), y, '#3a4a50');
      break;
    case 'bow': {   // a longbow held upright, the string behind the hand
      const X = front.x + 1, top = fy - 15, bot = fy + 15;
      for (let y = R0(top); y <= R0(bot); y++) P.px(R0(X - 0.6), y, '#e8e0c8');
      const BOW = ramp('#3a2010', '#7a4a22', '#b07a40');
      for (let k = 0; k < 6; k++) {
        const a0 = -1 + (k / 6) * 2, a1 = -1 + ((k + 1) / 6) * 2;
        P.cap(X + 3 * Math.cos(a0 * 1.15), fy + a0 * 15, X + 3 * Math.cos(a1 * 1.15), fy + a1 * 15, 0.9 + (1 - Math.abs(a0)) * 0.4, 0.9 + (1 - Math.abs(a1)) * 0.4, BOW);
      }
      break;
    }
    case 'fish': {   // a big silver fish held by the tail
      const FISH = ramp('#2a4a5a', '#6a9ab0', '#c8e4f0');
      P.poly([[fx - 1.8, fy + 2.2], [fx + 1.8, fy + 2.2], [fx, fy + 4.4]], FISH);
      P.ell(fx + 0.2, fy + 9, 2.4, 5, FISH, { metal: true });
      P.px(fx + 1, R0(fy + 12.4), '#101018'); P.px(fx - 1, R0(fy + 12.4), '#101018');
      for (let y = R0(fy + 6); y <= R0(fy + 11); y += 2) P.px(fx, y, FISH[2]);
      break;
    }
    case 'purse':   // a fat coin purse dangling from the hand
      P.ell(front.x + 0.4, fy + 4.2, 2.4, 2.8, ramp('#3a1e0a', '#7a4a1e', '#b07a3a'));
      P.px(R0(front.x + 0.4), R0(fy + 1.8), '#e8c050'); P.px(R0(front.x - 0.6), R0(fy + 4), '#ffd84a'); P.px(R0(front.x + 1.2), R0(fy + 5), '#ffd84a');
      break;
    case 'spyglass':   // a brass spyglass held up and out
      P.cap(front.x - 1, fy + 2, front.x + 3.4, fy - 5.4, 1, 1.4, BRASS, { metal: true });
      P.px(R0(front.x + 1.2), R0(fy - 1.6), BRASS[1]); P.px(R0(front.x + 3.4), R0(fy - 5.6), '#c8e8ff');
      break;
    case 'lantern': {   // a hooked pole with a lantern hanging at the top
      const X = front.x + 0.4, top = shY - 21;
      P.cap(X, ankleY + 1, X, top, 0.9, 0.8, WOOD);
      P.cap(X, top, X + 3.4, top - 0.6, 0.8, 0.7, IRON);
      for (let y = R0(top); y <= R0(top + 2); y++) P.px(R0(X + 3.4), y, IRON[2]);
      P.poly([[X + 1.6, top + 3], [X + 5.4, top + 3], [X + 5, top + 8.6], [X + 2, top + 8.6]], ramp('#5a3a10', '#e8a030', '#fff0a0'), { flat: true });
      P.cap(X + 1.4, top + 3, X + 5.6, top + 3, 0.8, 0.8, IRON); P.cap(X + 1.8, top + 8.8, X + 5.2, top + 8.8, 0.8, 0.8, IRON);
      draws.push(['flame', R0(X + 3.4), R0(top + 5.6)]);
      break;
    }
    case 'fan':   // a folded lace fan
      P.poly([[front.x, fy], [front.x + 4.6, fy - 4], [front.x + 5.4, fy - 2.6]], ramp('#8a7a9a', '#e8e0f0', '#ffffff'), { flat: true });
      P.px(R0(front.x + 2.4), R0(fy - 2), '#c8a0d8');
      break;
    case 'censer': {   // a little iron censer of embers, hanging on a chain
      for (let y = R0(fy + 1.6); y <= R0(fy + 5); y++) P.px(fx + (y % 2), y, IRON[3]);
      P.ell(front.x + 0.4, fy + 7.4, 2.6, 2.2, IRON, { metal: true });
      P.cap(front.x - 1.6, fy + 6, front.x + 2.4, fy + 6, 0.7, 0.7, ramp('#4a0e08', '#c84a1a', '#ffb050'));
      draws.push(['ember', R0(front.x + 0.4), R0(fy + 5.4)]);
      break;
    }
  }
  front.draw();

  // A braid over the shoulder, tied with a ribbon: drawn before the head so it hangs behind the cheek
  if (D.hair?.style === 'braid') {
    for (let k = 0; k < 5; k++) P.ell(hx + rx + 0.6 + k * 0.3, headY + 4 + k * 2.3, 1.6 - k * 0.12, 1.5, HR, { bright: -0.05 });
    P.ell(hx + rx + 2, headY + 15.4, 1.1, 0.9, ramp('#2a4a3a', '#4a7a5a', '#7aaa84'));
  }

  // 7. Neck, scarf and head
  P.cap(hx, shY - Q.neck + 0.4, hx, shY + 1.2, 2.1 * L, 2.5 * L, S, { bright: -0.15 });
  if (D.scarf) { P.cap(cx - 3.6, shY + 0.4, cx + 3.6, shY + 0.4, 2.1, 2.1, D.scarf); P.cap(cx + 2.4, shY + 1.2, cx + 3.4, shY + 7, 1.2, 1, D.scarf, { bright: 0.05 }); }
  P.ell(hx, headY, rx, ry, S);
  P.ell(hx - rx + 0.3, headY + 1, 1.1, 1.5, S, { bright: -0.1 }); P.ell(hx + rx - 0.3, headY + 1, 1.1, 1.5, S, { bright: -0.25 });   // ears
  const ey = R0(headY + ry * 0.12), eo = Math.max(2, R0(rx * 0.42)), e1 = hx - eo - 1, e2 = hx + eo;
  const hooded = D.hat?.kind === 'hood';
  for (const e of [e1, e2]) { P.px(e, ey, '#3a2418'); P.px(e, ey + 1, '#140a08'); }
  P.px(hx, ey + 2, S[2]);   // nose
  if ((D.fem || Q.fem) && D.old) { P.px(hx - 1, ey + 3, mix(S[2], '#a04a4a', 0.5)); P.px(hx, ey + 3, mix(S[3], '#c06060', 0.45)); P.px(e1 - 1, ey, S[1]); P.px(e2 + 1, ey, S[1]); }   // a gentle smile, soft crow's feet
  else if (D.fem || Q.fem) { P.px(hx - 1, ey + 4, '#b04a4a'); P.px(hx, ey + 4, '#c86060'); P.px(e1 - 1, ey, '#1a0c0a'); P.px(e2 + 1, ey, '#1a0c0a'); }
  else { P.px(hx - 1, ey + 4, S[1]); P.px(hx, ey + 4, S[1]); }
  if (D.blush) { P.px(e1 - 1, ey + 2, mix(S[3], '#e04a4a', 0.4)); P.px(e2 + 1, ey + 2, mix(S[3], '#e04a4a', 0.4)); }
  if (D.old && !(D.fem || Q.fem)) { P.px(e1 - 1, ey + 1, S[2]); P.px(e2 + 1, ey + 1, S[2]); P.px(hx - 2, ey + 3, S[2]); P.px(hx + 1, ey + 3, S[2]); }   // lines of age
  const brows = D.hair?.R || D.beard?.R;
  if (brows) for (const e of [e1, e2]) P.px(e, ey - 1, brows[D.old ? 3 : 1]);

  // Beards
  if (D.beard) {
    const B = D.beard.R;
    if (D.beard.style === 'long') {   // down over the chest to a point
      P.poly([[hx - rx * 0.8, ey + 3], [hx + rx * 0.8, ey + 3], [hx + rx * 0.55, headY + ry + 5], [hx, headY + ry + 11], [hx - rx * 0.55, headY + ry + 5]], B, { bright: 0.05 });
      for (let y = ey + 5; y < headY + ry + 8; y++) if (P.get(hx, R0(y)) && y % 3 < 2) P.px(hx, R0(y), B[2]);
      for (let x = hx - 3; x <= hx + 2; x++) P.px(x, ey + 3, B[4]);
      P.px(hx - 1, ey + 4, B[1]); P.px(hx, ey + 4, B[1]);
    } else if (D.beard.style === 'full') {
      P.ell(hx, headY + ry * 0.6, rx * 0.85, ry * 0.68, B, { clip: (x, y) => y > ey + 2, bright: 0.04 });
      for (let x = hx - 2; x <= hx + 1; x++) P.px(x, ey + 3, B[3]);   // moustache
      P.px(hx - 1, ey + 4, B[1]); P.px(hx, ey + 4, B[1]);
    } else if (D.beard.style === 'stache') {
      for (let x = hx - 2; x <= hx + 1; x++) P.px(x, ey + 3, B[3]);
      P.px(hx - 2, ey + 4, B[2]); P.px(hx + 1, ey + 4, B[2]);
    } else if (D.beard.style === 'stubble') {
      for (let x = e1 - 1; x <= e2 + 1; x++) for (let y = ey + 3; y <= ey + 6; y++) { const c = P.get(x, y); if (c && S.includes(c) && (x + y) % 2 === 0) P.px(x, y, mix(c, B[1], 0.45)); }
    }
  }

  // Hair
  if (D.hair && D.hair.style !== 'bald') {
    P.ell(hx, headY - ry * 0.35, rx + 0.8, ry * 0.78, HR, { clip: (x, y) => y < headY - ry * 0.25 || x < hx - rx + 1 || x > hx + rx - 2, bright: 0.05 });
    for (let x = R0(hx - rx + 1); x <= R0(hx + rx - 2); x++) if ((x * 7) % 3 !== 0) P.px(x, R0(headY - ry * 0.25) + 1, HR[2]);   // fringe
    const st = D.hair.style;
    if (st === 'short') P.cap(hx - 1, headY - ry, hx + 1.5, headY - ry - 1.6, 1.4, 0.6, HR, { bright: 0.1 });
    if (st === 'bun') P.ell(hx, headY - ry - 0.8, 2.6, 2.2, HR, { bright: 0.05 });
    if (st === 'long' || st === 'braid') for (let y = R0(headY - ry); y <= R0(headY - ry * 0.3); y++) P.px(hx - 1, y, HR[1]);   // a centre parting
    if (D.old) for (let x = 0; x < CW; x += 3) for (let y = R0(headY - ry - 1); y < R0(headY); y += 2) { const c = P.get(x, y); if (c && HR.includes(c)) P.px(x, y, HR[4]); }
  } else if (D.hair?.style === 'bald') {
    for (const s of [-1, 1]) P.cap(hx + s * (rx - 0.2), headY - 1, hx + s * (rx - 0.1), headY + 1.6, 1.2, 1, HR, { bright: -0.1 });   // fringe round the sides
    P.px(hx - 2, R0(headY - ry + 1.2), S[5]); P.px(hx - 1, R0(headY - ry + 1.2), S[5]); P.px(hx - 2, R0(headY - ry + 2.2), S[4]);   // shine
  }

  // Hats
  if (D.hat) hat(P, D.hat, hx, headY, rx, ry, ey, e1, e2);

  if (D.eyes) for (const e of [e1, e2]) { P.px(e, ey, D.eyes); P.px(e, ey + 1, D.eyes); }   // eyes that glow

  return { P, draws, eyes: hooded ? null : { e1, e2, ey, skin: S[3] } };
}

function epaulette(P, x, y, bright) {
  P.ell(x, y, 3.2, 1.6, GOLD, { metal: true, bright });
  for (let k = -2; k <= 2; k += 2) P.px(R0(x + k), R0(y + 1.8), '#c8a02a');
}

function hat(P, H, hx, headY, rx, ry, ey, e1, e2) {
  const R = H.R;
  switch (H.kind) {
    case 'knit':
      P.ell(hx, headY - ry * 0.4, rx + 0.9, ry * 0.85, R, { clip: (x, y) => y < headY - 1.2, dither: 1 });
      P.cap(hx - rx - 0.6, headY - 1.6, hx + rx + 0.6, headY - 1.6, 1.3, 1.3, R, { bright: 0.08 });
      P.ell(hx, headY - ry - 1.4, 1.5, 1.3, R, { bright: 0.1 });
      break;
    case 'kerchief':
      P.ell(hx, headY - ry * 0.3, rx + 0.8, ry * 0.8, R, { clip: (x, y) => y < headY - 1.2 });
      P.cap(hx + rx, headY - 1.2, hx + rx + 2.6, headY + 2, 1.1, 0.5, R, { bright: -0.05 });   // the knot
      P.cap(hx + rx, headY - 1.2, hx + rx + 3, headY + 0.2, 1, 0.5, R);
      for (const [dx, dy] of [[-2, -4], [2, -3], [-4, -2], [1, -5], [4, -2]]) P.px(R0(hx + dx), R0(headY + dy), '#f4f0e8');
      break;
    case 'peaked':
      P.ell(hx, headY - ry * 0.6, rx + 1.2, ry * 0.6, R, { clip: (x, y) => y < headY - 1.8 });
      P.cap(hx - rx - 0.6, headY - 2.2, hx + rx + 0.6, headY - 2.2, 1, 1, ramp('#06080e', '#10141e', '#22283a'));
      P.ell(hx, headY - 1.2, rx - 0.4, 0.9, ramp('#06080e', '#14141a', '#3a3a48'), { metal: true });   // the peak
      P.px(hx - 1, R0(headY - ry * 0.75), '#ffd84a'); P.px(hx, R0(headY - ry * 0.75), '#c8a02a');
      break;
    case 'sea': {   // a bicorne seen from the front, its two points turned up
      const by = headY - ry * 0.55;
      P.ell(hx, by, rx + 4.4, 1.8, R);
      for (const s of [-1, 1]) P.cap(hx + s * (rx + 4), by, hx + s * (rx + 5), by - 3.6, 1.3, 0.8, R, { bright: s < 0 ? 0 : -0.08 });
      P.ell(hx, headY - ry * 0.95, rx + 0.4, ry * 0.62, R, { clip: (x, y) => y < by - 0.6 });
      for (let x = R0(hx - rx); x <= R0(hx + rx); x++) if (P.get(x, R0(by - 1.6))) P.px(x, R0(by - 1.6), H.band[3]);
      for (let x = R0(hx - rx - 4); x <= R0(hx + rx + 4); x++) if (P.get(x, R0(by + 1))) P.px(x, R0(by + 1), H.band[2]);   // gold edge on the brim
      P.ell(hx - 0.5, by - 2.4, 1.2, 1.2, H.band, { metal: true });   // cockade
      break;
    }
    case 'plume': {
      const by = headY - ry * 0.6;
      P.ell(hx, by, rx + 3, 1.5, R);
      P.ell(hx, headY - ry * 0.95, rx * 0.85, ry * 0.52, R, { clip: (x, y) => y < by - 0.4 });
      for (let x = R0(hx - rx * 0.8); x <= R0(hx + rx * 0.8); x++) if (P.get(x, R0(by - 1.2))) P.px(x, R0(by - 1.2), '#e8c050');
      const W = H.plume;
      P.cap(hx + 2, by - 2.2, hx - 1, headY - ry - 4.4, 1.6, 1.4, W, { bright: 0.1 });
      P.cap(hx - 1, headY - ry - 4.4, hx - 5.4, headY - ry - 4, 1.4, 1, W, { bright: 0.05 });
      P.cap(hx - 5.4, headY - ry - 4, hx - 8, headY - ry - 1, 1, 0.5, W, { bright: -0.05 });
      P.px(R0(hx + 2.6), R0(by - 2), '#c8302a');   // a jewelled pin
      break;
    }
    case 'tall': {
      const by = headY - ry * 0.5, top = headY - ry - 6;
      P.poly([[hx - rx + 0.6, by], [hx + rx - 0.6, by], [hx + rx - 0.8, top], [hx - rx + 0.8, top]], R);
      P.ell(hx, top, rx - 0.7, 1.1, R, { bright: 0.15 });
      P.ell(hx, by, rx + 2.6, 1.3, R);
      for (let x = 0; x < 40; x++) for (const y of [R0(by - 2), R0(by - 3)]) if (P.get(x, y) && R.includes(P.get(x, y))) P.px(x, y, y === R0(by - 2) ? H.band : mix(H.band, '#000000', 0.25));
      break;
    }
    case 'wizard': {   // a tall pointed hat, its tip bent over, with a wide brim shading the eyes
      const by = headY - ry * 0.42, top = headY - ry - 13;
      P.poly([[hx - rx - 0.4, by], [hx + rx + 0.4, by], [hx + 2.6, top + 5], [hx + 1.6, top], [hx - 1.4, top + 4]], R);
      P.cap(hx + 0.8, top + 2, hx + 5.4, top + 1.4, 1.7, 0.5, R, { bright: 0.1 });
      P.ell(hx, by, rx + 5, 1.9, R, { bright: 0.12 });
      for (let x = 0; x < CW; x++) for (const y of [R0(by - 2), R0(by - 3)]) if (P.get(x, y) && R.includes(P.get(x, y))) P.px(x, y, y === R0(by - 2) ? mix(H.band, '#000000', 0.3) : H.band);
      P.px(hx - 1, R0(by - 3), '#ffe88a'); P.px(hx, R0(by - 3), '#ffd84a'); P.px(hx - 1, R0(by - 2), '#c8a02a'); P.px(hx, R0(by - 2), '#c8a02a');   // the buckle
      break;
    }
    case 'feather':
      P.ell(hx, headY - ry * 0.5, rx + 0.8, ry * 0.62, R, { clip: (x, y) => y < headY - 1.6 });
      P.cap(hx - rx - 0.4, headY - 1.9, hx + rx + 0.4, headY - 1.9, 0.9, 0.9, R, { bright: -0.05 });
      P.cap(hx + 2, headY - ry * 0.9, hx + rx + 3, headY - ry - 4.4, 1.1, 0.35, H.feather, { bright: 0.1 });
      break;
    case 'round':
      P.ell(hx, headY - ry * 0.62, rx * 0.95, ry * 0.58, R, { clip: (x, y) => y < headY - 2.4 });
      P.cap(hx - rx - 0.6, headY - 2.4, hx + rx + 0.6, headY - 2.4, 1.5, 1.5, H.fur, { dither: 1.2 });
      P.px(hx - 1, R0(headY - ry * 1.2), '#ffd84a'); P.px(hx, R0(headY - ry * 1.2), '#ffd84a');
      break;
    case 'hood': {   // a deep hood: the face in shadow, eyes catching the firelight, an ember-red edge
      const face = (x, y, k) => (x + 0.5 - hx) ** 2 / (rx * 0.78 * k) ** 2 + (y + 0.5 - headY - 1.2) ** 2 / (ry * 0.8 * k) ** 2 < 1;
      P.poly([[hx - rx - 1.6, headY + 2], [hx + rx + 1.6, headY + 2], [hx + rx + 3.4, headY + ry + 4], [hx - rx - 3.4, headY + ry + 4]], R, { bright: -0.05, clip: (x, y) => !face(x, y, 1.18) });   // the cowl on the shoulders
      P.ell(hx, headY - 0.3, rx + 1.6, ry + 1.4, R, { clip: (x, y) => !face(x, y, 1) });
      P.px(hx - 1, R0(headY - ry - 1.6), R[4]);
      for (let y = R0(headY - ry); y <= R0(headY + ry + 1); y++) for (let x = R0(hx - rx); x <= R0(hx + rx); x++) {
        const c = P.get(x, y);
        if (!c) continue;
        if (face(x, y, 1) && !R.includes(c)) P.px(x, y, mix(c, '#140a0a', 0.55));
        else if (R.includes(c) && face(x, y, 1.18)) P.px(x, y, '#c84a1a');
      }
      P.px(e1, ey, '#ffb050'); P.px(e2, ey, '#ffb050');
      break;
    }
  }
}

// ---------- composing ----------
function compose(P, flip) {
  const fig = P.canvas();
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; c.hd = true;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = 'rgba(10,20,10,0.18)'; g.beginPath(); g.ellipse(CX, G - 1.5, 13, 4.4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(10,20,10,0.2)'; g.beginPath(); g.ellipse(CX, G - 1.5, 9.5, 3, 0, 0, Math.PI * 2); g.fill();
  if (flip) { g.save(); g.translate(CW, 0); g.scale(-1, 1); g.drawImage(fig, 0, 0); g.restore(); } else g.drawImage(fig, 0, 0);
  return c;
}

const cache = new Map();
function build(o, D) {
  const key = `${o.name}|${o.look}|${o.type}|${o.dress}`;
  if (!cache.has(key)) {
    const r = person(D);
    cache.set(key, { img: compose(r.P, D.flip), draws: r.draws, eyes: r.eyes });
  }
  const { img, draws, eyes } = cache.get(key);
  const X = (x) => (D.flip ? CW - 1 - x : x) / 2;   // detail px to world px
  const seed = (o.x * 7.3 + o.y * 3.1) % 5;
  return {
    img, x: o.x * TILE + 8 - CW / 4, y: o.y * TILE + 14 - G / 2, sortY: o.y * TILE + 14,
    anim(ctx, sx, sy, now) {
      const t = now / 1000;
      // A blink every few seconds
      if (eyes && (t + seed) % 4.3 < 0.13) {
        ctx.fillStyle = eyes.skin;
        for (const x of [eyes.e1, eyes.e2, eyes.e1 + 1]) ctx.fillRect(sx + X(x), sy + eyes.ey / 2, 0.5, 1);
        ctx.fillStyle = mix(eyes.skin, '#000000', 0.35);
        ctx.fillRect(sx + X(eyes.e1), sy + (eyes.ey + 1) / 2, 0.5, 0.5); ctx.fillRect(sx + X(eyes.e2), sy + (eyes.ey + 1) / 2, 0.5, 0.5);
      }
      for (const [kind, x, y] of draws) {
        const wx = sx + X(x), wy = sy + y / 2;
        if (kind === 'stone') {   // the staff stone pulses softly
          const p = (Math.sin(now / 500) + 1) / 2;
          ctx.fillStyle = `rgba(160,255,200,${0.25 + p * 0.5})`; ctx.fillRect(wx - 0.5, wy - 0.5, 1.5, 1.5);
          if (p > 0.8) { ctx.fillStyle = '#eafff2'; ctx.fillRect(wx, wy, 0.5, 0.5); }
        } else if (kind === 'crystal') {   // violet light swelling in the staff
          const p = (Math.sin(now / 420) + 1) / 2;
          ctx.fillStyle = `rgba(170,90,255,${0.12 + p * 0.14})`; ctx.beginPath(); ctx.arc(wx, wy, 4 + p * 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(245,225,255,${0.4 + p * 0.6})`; ctx.fillRect(wx, wy - 0.5, 0.5, 1);
        } else if (kind === 'flame') {   // the lantern flame flickers
          const f = Math.sin(now / 70) + Math.sin(now / 43);
          ctx.fillStyle = f > 0.6 ? '#fff4c0' : f > -0.6 ? '#ffd060' : '#ff9a30';
          ctx.fillRect(wx - 0.5, wy - 0.5 - (f > 0 ? 0.5 : 0), 1, 1.5);
          ctx.fillStyle = 'rgba(255,200,90,0.12)'; ctx.beginPath(); ctx.arc(wx, wy, 5 + f * 0.4, 0, Math.PI * 2); ctx.fill();
        } else if (kind === 'ember') {   // embers glow and a thread of smoke rises
          const f = (Math.sin(now / 120) + 1) / 2;
          ctx.fillStyle = f > 0.5 ? '#ffd060' : '#ff7a2a'; ctx.fillRect(wx - 0.5, wy, 1, 0.5);
          for (let k = 0; k < 3; k++) {
            const a = ((t * 0.6 + k / 3) % 1);
            ctx.fillStyle = `rgba(150,140,140,${0.45 * (1 - a)})`;
            ctx.fillRect(wx + Math.sin(a * 6 + k) * 1.2, wy - 1 - a * 9, 0.5, 0.5);
          }
        }
      }
    },
  };
}

export function makeFolk(o) { return build(o, cast(o)); }
export function makeElder(o) { return build(o, cast({ ...o, name: o.name || 'Elder Maren' })); }
