// Character looks: sex, skin, hair style, hair colour and tunic, packed into the one number every
// player already carries (p.look). Shared by the server (to check a look) and the client (to draw it).
//
// Bits: tunic 0-3, hair colour 4-9, hair style 10-14, skin 15-18, sex 19, and LOOK_CUSTOM (bit 20)
// marks a look the player picked. Older looks (0-31) were picked from the name; decodeLook still
// reads them the old way, so nobody changes until they visit the mirror.

export const LOOK_CUSTOM = 1 << 20;

// Each colour is [dark, mid, light]; hero.js turns it into a shading ramp.
export const SKINS = [
  { name: 'Porcelain', c: ['#c08470', '#f2cdb8', '#fff0e6'] },
  { name: 'Fair', c: ['#9a5a3e', '#e2a47a', '#f6c8a0'] },   // the old hero skin
  { name: 'Golden', c: ['#a06838', '#dca070', '#f6cc98'] },
  { name: 'Olive', c: ['#7e5430', '#b88a5a', '#dcb282'] },
  { name: 'Tan', c: ['#6e3c20', '#a8643c', '#d08c5c'] },
  { name: 'Brown', c: ['#4a2816', '#7c4c2c', '#a46c44'] },
  { name: 'Deep', c: ['#2c160c', '#52301e', '#784a30'] },
  { name: 'Ebony', c: ['#1a0e08', '#362014', '#563622'] },
  { name: 'Goblin green', c: ['#2a5418', '#56943a', '#96cc66'], wild: true },
  { name: 'Sea blue', c: ['#1c3a78', '#3c6ccc', '#7caaf0'], wild: true },
  { name: 'Frost', c: ['#5c7c9c', '#a4c6e2', '#e6f4ff'], wild: true },
  { name: 'Violet', c: ['#46286a', '#8858b0', '#c098e2'], wild: true },
  { name: 'Ember red', c: ['#661812', '#b03a2a', '#e8724a'], wild: true },
  { name: 'Ash grey', c: ['#36363e', '#686874', '#a2a2ae'], wild: true },
  { name: 'Gilded', c: ['#765610', '#c8982a', '#f2d272'], wild: true },
  { name: 'Ghost', c: ['#9c9cb2', '#e2e2f0', '#ffffff'], wild: true },
];

export const HAIR_COLOURS = [
  // the four old colours first, so old looks keep theirs
  { name: 'Brown', c: ['#3a1e0c', '#6a3a1a', '#9a5a2a'] },
  { name: 'Black', c: ['#140c0a', '#2a1a14', '#4a3024'] },
  { name: 'Blonde', c: ['#8a6420', '#c89a3a', '#f0c860'] },
  { name: 'Auburn', c: ['#5a160c', '#8a2a1a', '#c8503a'] },
  { name: 'Jet', c: ['#08080e', '#16161e', '#2e3040'] },
  { name: 'Dark brown', c: ['#22120a', '#3e2414', '#5e3a22'] },
  { name: 'Chestnut', c: ['#4a200e', '#7a3a1a', '#a85a30'] },
  { name: 'Copper', c: ['#7a2e0e', '#c0561e', '#f08a44'] },
  { name: 'Ginger', c: ['#8a3a10', '#d8662a', '#ffa060'] },
  { name: 'Strawberry', c: ['#9a4a3a', '#d88a6a', '#f8c09a'] },
  { name: 'Honey', c: ['#7a5018', '#b8842e', '#e8b85a'] },
  { name: 'Platinum', c: ['#a8a088', '#e0dac2', '#fffcee'] },
  { name: 'Ash blonde', c: ['#6e6650', '#a8a080', '#d8d2b4'] },
  { name: 'Grey', c: ['#4a4a50', '#7e7e86', '#b4b4bc'] },
  { name: 'White', c: ['#a0a4b0', '#dcdee8', '#ffffff'] },
  { name: 'Silver blue', c: ['#5a6a8a', '#98aacc', '#dae6ff'] },
  { name: 'Crimson', c: ['#4a0610', '#900e22', '#d42a40'] },
  { name: 'Scarlet', c: ['#7a0a0a', '#d01e1e', '#ff5a4a'] },
  { name: 'Hot pink', c: ['#8a0e4e', '#e02a8a', '#ff7ac0'] },
  { name: 'Sakura', c: ['#b05a7a', '#f098b8', '#ffd4e4'] },
  { name: 'Magenta', c: ['#6a0a5e', '#b81ea4', '#f060e0'] },
  { name: 'Violet', c: ['#3a145e', '#6a2ea8', '#a868e8'] },
  { name: 'Lavender', c: ['#6a5494', '#a890d8', '#e2d4ff'] },
  { name: 'Royal blue', c: ['#0e1e6a', '#2240c0', '#5a80ff'] },
  { name: 'Sky blue', c: ['#2a6aa8', '#5aaae8', '#a8e0ff'] },
  { name: 'Ice blue', c: ['#6a9ab8', '#a8d8f0', '#eafaff'] },
  { name: 'Midnight', c: ['#0a0e2a', '#1a2250', '#34407e'] },
  { name: 'Teal', c: ['#0a4a4a', '#16868a', '#3ac8c0'] },
  { name: 'Mint', c: ['#3a8a6a', '#6ad0a8', '#b8f8dc'] },
  { name: 'Emerald', c: ['#06401e', '#108a3e', '#3ad070'] },
  { name: 'Lime', c: ['#3e6a0a', '#7ac01a', '#c0f050'] },
  { name: 'Forest', c: ['#142a10', '#28501e', '#467a32'] },
  { name: 'Sunflower', c: ['#9a6a00', '#f0b800', '#fff060'] },
  { name: 'Tangerine', c: ['#8a3a00', '#f07a00', '#ffb84a'] },
  { name: 'Wine', c: ['#2e0a1a', '#5a1430', '#8a2a4e'] },
  { name: 'Plum', c: ['#2a1030', '#4e2058', '#7a3e88'] },
  { name: 'Peach', c: ['#a8604a', '#f0a080', '#ffd8c0'] },
  { name: 'Rose gold', c: ['#8a5048', '#d0908a', '#f8d0c8'] },
  { name: 'Toxic', c: ['#2a5a00', '#5aff00', '#d8ff8a'] },
  { name: 'Void', c: ['#060410', '#1c0e30', '#4a1a7a'] },
];

export const TUNICS = [
  ['#244a9a', '#3a6ad0', '#6a98f0'], ['#8a2424', '#c8403a', '#f07a6a'],
  ['#24642a', '#3a9a3a', '#7ad06a'], ['#4e2e8a', '#7a50c8', '#b08af0'],
  ['#9a5214', '#d8822a', '#ffb46a'], ['#18706a', '#2aa49a', '#6adcd0'],
  ['#5a5a66', '#8a8a96', '#c8c8d0'], ['#9a7414', '#d8aa2a', '#ffe07a'],
  ['#8a8070', '#d8d0bc', '#fffaec'], ['#141418', '#2a2a32', '#4a4a56'],
  ['#9a2a64', '#e05a9a', '#ffa0d0'], ['#4a6a10', '#86b01e', '#c8e85a'],
  ['#14204a', '#243a7a', '#4a64b0'], ['#4a1418', '#7a2228', '#b04048'],
  ['#3a2a1a', '#6a4e30', '#9a7a52'], ['#2a7a9a', '#4ab8d8', '#9ae8ff'],
];

// Hair styles. Each is a list of parts that public/hero.js draws in every view:
//   cap     full | high | shaved | none      fringe  swept | blunt | parted | curtain | spiky | cover | none
//   back    nape | shoulder | mid | waist     locks   how far the side locks fall below the eyes
//   tails   [{ at: nape | top | sides | side | braid, len, w, kind: drill }]
//   buns    [top | sides | nape]              spikes  [[angle from straight up, length, width]]
//   crest, crown (a braid round the head), ahoge (one strand that sticks up), wave, spiky (a jagged end)
export const HAIRSTYLES = [
  // men: classic
  { name: 'Short', sex: 'm', cap: 'full', fringe: 'swept' },
  { name: 'Tied tail', sex: 'm', cap: 'full', fringe: 'swept', tails: [{ at: 'nape', len: 8, w: 1.5 }] },
  { name: 'Shoulder length', sex: 'm', cap: 'full', fringe: 'parted', back: 'shoulder', locks: 5 },
  { name: 'Crop', sex: 'm', cap: 'high', fringe: 'none' },
  { name: 'Shaved', sex: 'm', cap: 'shaved' },
  { name: 'Topknot', sex: 'm', cap: 'full', fringe: 'none', buns: ['top'] },
  { name: 'Mohawk', sex: 'm', cap: 'shaved', crest: true },
  { name: 'Long mane', sex: 'm', cap: 'full', fringe: 'parted', back: 'mid', locks: 8 },
  // men: anime
  { name: 'Hero spikes', sex: 'm', anime: true, cap: 'full', fringe: 'spiky', spikes: [[-75, 4.5, 1.9], [-45, 6, 2.2], [-15, 7, 2.3], [15, 6.5, 2.3], [45, 6, 2.2], [78, 4.5, 1.9]] },
  { name: 'Wild mane', sex: 'm', anime: true, cap: 'full', fringe: 'spiky', back: 'shoulder', spiky: true, spikes: [[-150, 5, 2], [-115, 6, 2.1], [-80, 6, 2.2], [-45, 6, 2.2], [-12, 6.5, 2.2], [20, 6, 2.2], [55, 6, 2.2], [90, 6, 2.1], [125, 5.5, 2], [155, 5, 2]] },
  { name: 'Flame top', sex: 'm', anime: true, cap: 'high', fringe: 'none', spikes: [[-35, 7, 2.4], [-12, 9, 2.5], [10, 8.5, 2.5], [32, 7, 2.3]] },
  { name: 'Swept bangs', sex: 'm', anime: true, cap: 'full', fringe: 'cover', spikes: [[-125, 4, 1.8], [-155, 4, 1.8], [125, 4, 1.8], [155, 4, 1.8]] },
  { name: 'Long and spiky', sex: 'm', anime: true, cap: 'full', fringe: 'spiky', back: 'mid', spiky: true, locks: 6, ahoge: true, spikes: [[-40, 4, 2], [0, 4.5, 2], [40, 4, 2]] },
  { name: 'Curtains', sex: 'm', anime: true, cap: 'full', fringe: 'curtain', locks: 3, ahoge: true },
  // women: classic
  { name: 'Long straight', sex: 'f', cap: 'full', fringe: 'parted', back: 'waist', locks: 10 },
  { name: 'Bob', sex: 'f', cap: 'full', fringe: 'blunt', back: 'nape', locks: 4 },
  { name: 'Pixie', sex: 'f', cap: 'full', fringe: 'swept' },
  { name: 'Side braid', sex: 'f', cap: 'full', fringe: 'swept', tails: [{ at: 'braid', len: 14, w: 1.8 }] },
  { name: 'Wavy', sex: 'f', cap: 'full', fringe: 'parted', back: 'mid', locks: 9, wave: true },
  { name: 'Crown braid', sex: 'f', cap: 'full', fringe: 'parted', back: 'nape', crown: true, locks: 2 },
  { name: 'Low bun', sex: 'f', cap: 'full', fringe: 'parted', buns: ['nape'], locks: 3 },
  // women: anime
  { name: 'High ponytail', sex: 'f', anime: true, cap: 'full', fringe: 'spiky', locks: 5, tails: [{ at: 'top', len: 16, w: 2.2 }] },
  { name: 'Twin tails', sex: 'f', anime: true, cap: 'full', fringe: 'blunt', locks: 3, ahoge: true, tails: [{ at: 'sides', len: 18, w: 2.3 }] },
  { name: 'Princess cut', sex: 'f', anime: true, cap: 'full', fringe: 'blunt', back: 'waist', locks: 6 },
  { name: 'Drill curls', sex: 'f', anime: true, cap: 'full', fringe: 'parted', locks: 3, tails: [{ at: 'sides', len: 14, w: 2.6, kind: 'drill' }] },
  { name: 'Twin buns', sex: 'f', anime: true, cap: 'full', fringe: 'blunt', locks: 4, buns: ['sides'], tails: [{ at: 'sides', len: 8, w: 1.3 }] },
  { name: 'Side tail', sex: 'f', anime: true, cap: 'full', fringe: 'swept', ahoge: true, locks: 3, tails: [{ at: 'side', len: 15, w: 2.4 }] },
  { name: 'Starburst', sex: 'f', anime: true, cap: 'full', fringe: 'spiky', back: 'waist', spiky: true, locks: 8, spikes: [[-110, 5, 2], [-70, 5.5, 2.1], [-30, 5, 2], [30, 5, 2], [70, 5.5, 2.1], [110, 5, 2]] },
];

const LEGACY_STYLE = [0, 1, 2];   // the three old styles: short, tied tail, shoulder length

export function decodeLook(look) {
  look = Number(look) || 0;
  if (!(look & LOOK_CUSTOM)) {
    return { custom: false, sex: 0, skin: 1, tunic: look % 8, hair: (look >> 3) % 4, style: LEGACY_STYLE[((look >> 5) + look) % 3] };
  }
  return {
    custom: true,
    tunic: look & 15,
    hair: (look >> 4) & 63,
    style: (look >> 10) & 31,
    skin: (look >> 15) & 15,
    sex: (look >> 19) & 1,
  };
}

export function encodeLook({ sex = 0, skin = 1, tunic = 0, hair = 0, style = 0 }) {
  return LOOK_CUSTOM | (sex << 19) | (skin << 15) | (style << 10) | (hair << 4) | tunic;
}

// Is this a look a player may pick? (Checked by the server.)
export function validLook(look) {
  if (!Number.isInteger(look) || look < LOOK_CUSTOM || look >= LOOK_CUSTOM * 2) return false;
  const L = decodeLook(look);
  const st = HAIRSTYLES[L.style];
  return L.tunic < TUNICS.length && L.hair < HAIR_COLOURS.length && L.skin < SKINS.length && !!st && st.sex === (L.sex ? 'f' : 'm');
}

// A random look for the dice button
export function randomLook(rand = Math.random, sex = rand() < 0.5 ? 0 : 1) {
  const styles = HAIRSTYLES.map((s, i) => [s, i]).filter(([s]) => s.sex === (sex ? 'f' : 'm'));
  const pick = (n) => Math.floor(rand() * n);
  return encodeLook({ sex, skin: pick(SKINS.length), tunic: pick(TUNICS.length), hair: pick(HAIR_COLOURS.length), style: styles[pick(styles.length)][1] });
}
