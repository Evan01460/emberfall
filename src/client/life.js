// LIFE ART. The props you can interact with out in the wild (berry bush, fairy ring, fishing spot, beehive, scarecrow, signpost, cooking fire), the actors of the
// world events (caravan wagon, festival lantern) and the little animals that move about on their own. Same lit-volume style as the other props (art.js).
import { sprite, hash } from './px.js';
import { ball, cyl, slab, hcyl, ramp, WOOD, STRAW, LEAF, STONE, IRON, CLOTH, GOLD } from './art.js';

const memo = new Map(); const once = (k, f) => { let v = memo.get(k); if (!v) { v = f(); memo.set(k, v); } return v; };
const BERRY = ramp('#c8283c'), BLUE = ramp('#4a5ac8'), SHROOM = ramp('#d8503a'), HIVE = ramp('#d8a84a');

const IRONB = ramp('#5a5a66'), TERRA = ramp('#c0643e'), SOIL = ramp('#6a4a30'), LOG = ramp('#9a6a3a');
const signIcon = (p, v) => {                                                                                // what a hanging shop sign shows
  switch (v) {
    case 0: p.r(7, 8, 8, 2, IRON[3]); p.r(9, 10, 4, 3, IRON[2]); p.r(6, 13, 10, 2, IRON[1]); p.r(5, 7, 2, 2, IRON[3]); break;                                                  // anvil
    case 1: ball(p, 11, 12, 3.6, 3.2, ramp('#7ad0c8')); p.r(10, 6, 2, 4, '#e8f4f8'); p.p(10, 5, '#a87a48'); p.p(11, 5, '#a87a48'); break;                                          // flask
    case 2: p.r(8, 8, 6, 7, '#e8d8a8'); p.r(8, 8, 6, 2, '#fffbe8'); p.r(14, 9, 2, 4, '#b8a070'); p.r(8, 14, 6, 1, '#8a7040'); break;                                               // mug
    case 3: ball(p, 11, 11, 3.8, 3.8, GOLD); p.p(11, 11, '#8a6a10'); p.p(10, 10, '#fff6c0'); break;                                                                                // coin
    case 4: p.r(10, 6, 2, 8, IRON[3]); p.r(6, 8, 10, 1, IRON[3]); p.r(5, 9, 3, 3, GOLD[2]); p.r(14, 9, 3, 3, GOLD[2]); p.r(8, 14, 6, 1, IRON[2]); break;                           // scales
    case 5: p.r(6, 8, 10, 7, '#8a3a40'); p.r(7, 9, 8, 5, '#e8e0c8'); p.r(11, 8, 1, 7, '#8a3a40'); break;                                                                          // book
    case 6: ball(p, 11, 11, 4.6, 3, ramp('#d8a44a')); p.p(9, 10, '#fff0b0'); p.p(11, 9, '#fff0b0'); p.p(13, 10, '#fff0b0'); break;                                                // loaf
    default: p.r(10, 6, 2, 9, IRON[4]); p.r(7, 11, 8, 2, GOLD[3]); p.r(10, 15, 2, 2, '#6a3a1c'); break;                                                                           // sword
  }
};
export const LIFE_PROPS = {
  doormat: () => sprite(20, 9, (p) => { p.r(1, 1, 18, 7, '#5a2e28'); p.r(2, 2, 16, 5, '#8c4a3a'); p.r(3, 3, 14, 3, '#d8b050'); p.r(4, 4, 12, 1, '#8c4a3a'); for (let x = 1; x < 19; x += 2) { p.p(x, 0, '#c89a50'); p.p(x, 8, '#c89a50'); } }, { outline: null }),
  walllamp: (a = 0) => sprite(10, 19, (p) => { p.r(0, 3, 5, 2, IRONB[3]); p.r(4, 2, 2, 5, IRONB[3]); p.r(3, 6, 4, 1, IRONB[2]); p.ell(5, 11, 3.4, 4, '#3a3a44'); p.ell(5, 11, 2.6, 3.2, a ? '#ffb84a' : '#ffa030'); p.ell(4.5, 10.5, 1.2, 1.8, '#fff2b0'); p.r(3, 15, 4, 1, IRONB[2]); }),
  shopsign: (v = 0) => sprite(16, 15, (p, g) => {                                                              // a small board on a bracket: one tile wide and lower than the wall band, so it never touches the lamps or the roof edge
    p.r(1, 0, 14, 1, IRONB[3]); p.line(3, 1, 3, 2, '#3a3a44'); p.line(12, 1, 12, 2, '#3a3a44');
    p.r(1, 2, 14, 13, WOOD[1]); p.r(2, 3, 12, 11, WOOD[2]); p.r(2, 3, 12, 1, WOOD[4]); p.r(1, 2, 1, 13, WOOD[3]);
    g.translate(-3, -3); signIcon(p, v); g.translate(3, 3);
  }),
  satchel: (a = 0) => sprite(16, 14, (p) => { p.r(2, 5, 12, 8, WOOD[2]); p.r(2, 5, 12, 1, WOOD[4]); p.r(2, 12, 12, 1, WOOD[0]); p.r(1, 6, 1, 6, WOOD[1]); p.r(14, 6, 1, 6, WOOD[1]); p.r(3, 2, 10, 4, WOOD[3]); p.r(3, 2, 10, 1, WOOD[4]); p.r(7, 6, 2, 3, GOLD[3]); p.p(7, 6, GOLD[4]); p.line(4, 2, 2, 0, WOOD[1]); p.line(11, 2, 13, 0, WOOD[1]); if (a) p.p(5, 7, '#fff2b0'); }),
  windowbox: () => sprite(20, 9, (p) => { p.r(0, 3, 20, 5, WOOD[2]); p.r(0, 3, 20, 1, WOOD[4]); p.r(0, 7, 20, 1, WOOD[0]); for (let i = 0; i < 6; i++) { const x = 1 + i * 3, c = i % 3 === 0 ? '#e0344a' : i % 3 === 1 ? '#ffe36b' : '#f0a0d0'; p.r(x, 1, 2, 2, c); p.p(x, 0, c); p.p(x + 1, 2, '#3a8a40'); } for (let x = 0; x < 20; x += 2) p.p(x, 2, '#3a8a40'); }),
  planter: (a = 0) => sprite(14, 17, (p) => { p.r(3, 9, 8, 7, TERRA[2]); p.r(3, 9, 8, 1, TERRA[4]); p.r(2, 8, 10, 2, TERRA[3]); p.r(4, 15, 6, 1, TERRA[0]); p.r(3, 9, 1, 6, TERRA[3]); p.r(10, 9, 1, 6, TERRA[1]); for (const [x, y, c] of [[4, 4, '#e0344a'], [7, 2, '#ffe36b'], [10, 5, '#f0a0d0'], [6, 6, '#ffffff']]) { p.line(x, y + 2, x, 8, '#3a8a40'); ball(p, x, y, 1.8, 1.8, ramp(c)); } }),
  woodpile: () => sprite(24, 19, (p) => {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - (r === 2 ? 1 : 0); i++) { const x = 2 + i * 4 + (r === 1 ? 2 : r === 2 ? 4 : 0), y = 13 - r * 4; ball(p, x + 2, y, 2.2, 2.2, LOG); p.ell(x + 2, y, 1.1, 1.1, '#d8b070'); }
    p.r(2, 14, 20, 2, LOG[0]); cyl(p, 18, 5, 5, 6, WOOD, true); p.line(20, 1, 20, 6, '#6a4a2a'); p.r(18, 0, 4, 2, IRONB[3]);
  }),
  garden: () => sprite(48, 36, (p) => {
    p.r(2, 6, 44, 26, SOIL[1]); p.r(2, 6, 44, 26, SOIL[1]);
    for (let row = 0; row < 3; row++) { const y = 10 + row * 8; p.r(4, y + 3, 40, 2, SOIL[0]); for (let i = 0; i < 9; i++) { const x = 6 + i * 4.4 | 0; if (row === 0) { ball(p, x, y, 2.4, 2.2, LEAF); p.p(x - 1, y - 1, '#a8e098'); } else if (row === 1) { p.line(x, y + 2, x, y - 2, '#3a8a40'); p.p(x - 1, y - 2, '#4faa4a'); p.p(x + 1, y - 2, '#4faa4a'); p.p(x, y + 3, '#e08a3a'); } else { p.line(x, y + 3, x, y - 4, STRAW[2]); p.p(x - 1, y - 3, STRAW[3]); p.p(x + 1, y - 2, STRAW[3]); } } }
    for (let x = 0; x < 48; x += 4) { p.r(x, 2, 2, 6, WOOD[3]); p.p(x, 2, WOOD[4]); p.p(x + 1, 3, WOOD[1]); p.r(x, 32, 2, 4, WOOD[3]); }
    p.r(0, 4, 48, 1, WOOD[2]); p.r(0, 34, 48, 1, WOOD[2]); for (const y of [8, 14, 20, 26]) { p.r(0, y, 2, 2, WOOD[3]); p.r(46, y, 2, 2, WOOD[3]); }
  }),
  berrybush: (a = 0) => sprite(20, 17, (p) => {
    ball(p, 10, 10, 8, 6, LEAF); ball(p, 5.5, 11, 4.5, 3.8, ramp('#3f8a3c')); ball(p, 14.5, 11.5, 4.5, 3.6, ramp('#52a04a'));
    for (const [x, y, c] of [[6, 8, BERRY], [11, 6, BERRY], [14, 10, BERRY], [8, 12, BLUE], [12, 12, BERRY], [4, 11, BERRY]]) { ball(p, x, y, 1.6, 1.6, c); p.p(x - 1, y - 1, '#ffe8ee'); }
    for (let i = 0; i < 6; i++) p.p(3 + Math.floor(hash(i, a, 3) * 14), 4 + Math.floor(hash(i, a, 4) * 8), LEAF[4]);
  }),
  mushroomring: (a = 0) => sprite(22, 13, (p) => {
    p.ell(11, 8, 9.5, 3.8, '#2c5a2c'); p.ell(11, 8, 8, 3, '#3d7a3a');
    for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2, x = Math.round(11 + Math.cos(t) * 8), y = Math.round(8 + Math.sin(t) * 3.1); p.r(x, y, 1, 2, '#e8e0c8'); ball(p, x + 0.5, y - 0.2, 2, 1.4, i % 3 === 0 ? ramp('#e8e0f8') : SHROOM); p.p(x - 1, y - 1, '#fff7ec'); }
    for (let i = 0; i < 5; i++) { const t = a + i * 1.3, x = 3 + Math.floor(hash(Math.floor(t * 3), i, 7) * 16), y = 1 + Math.floor(hash(Math.floor(t * 3), i, 8) * 9); p.p(x, y, i % 2 ? '#ffe9a8' : '#bff0ff'); }
  }),
  fishspot: (a = 0) => sprite(26, 14, (p) => {                                              // ripples on the water, a dark fish shape and a bobber; a = animation phase 0..2
    p.ell(13, 8, 4.6, 1.8, 'rgba(10,30,70,.45)'); p.r(9, 7, 7, 2, 'rgba(10,30,70,.55)'); p.p(16, 8, 'rgba(10,30,70,.55)'); p.p(17, 7, 'rgba(10,30,70,.55)'); p.p(17, 9, 'rgba(10,30,70,.55)');
    for (const [r, c] of [[2.2 + a * 1.6, '#ffffff'], [5 + a * 1.6, '#cfeaff'], [8 + a * 1.2, '#8cc4ec']]) for (let i = 0; i < 44; i++) { const t = (i / 44) * Math.PI * 2, x = Math.round(13 + Math.cos(t) * r * 1.4), y = Math.round(7 + Math.sin(t) * r * 0.5); p.p(x, y, c); if (r < 6) p.p(x, y + 1, c); }
    const by = 3 + (a === 1 ? 1 : 0); p.r(12, by, 3, 3, '#e0344a'); p.r(12, by, 3, 1, '#ffffff'); p.p(13, by + 3, '#f4f4f4'); p.line(13, by - 1, 19, 0, '#3a2a18');
  }, { outline: null }),
  beehive: (a = 0) => sprite(16, 20, (p) => {
    slab(p, 2, 16, 12, 3, WOOD, 1); p.r(3, 14, 2, 2, WOOD[1]); p.r(11, 14, 2, 2, WOOD[1]);
    for (let y = 0; y < 13; y++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - ((y - 9) / 9.6) ** 2)) * 5.4 + 1.2); for (let x = -w; x <= w; x++) p.p(8 + x, 3 + y, HIVE[Math.max(0, Math.min(4, 2 + Math.round(-x / 3.2) + (y % 4 === 0 ? -1 : 0)))]); }
    for (const y of [6, 9, 12]) p.r(4, y, 8, 1, HIVE[0]); p.r(7, 13, 3, 2, '#2c1a0c');
    for (let i = 0; i < 3; i++) { const x = Math.floor(2 + hash(a, i, 1) * 12), y = Math.floor(1 + hash(a, i, 2) * 9); p.p(x, y, '#2a2018'); p.p(x + 1, y, '#ffd84a'); }
  }),
  scarecrow: (a = 0) => sprite(18, 26, (p) => {
    p.r(8, 8, 2, 17, WOOD[2]); p.r(8, 8, 1, 17, WOOD[3]); p.r(1, 11, 16, 2, WOOD[2]); p.r(1, 11, 16, 1, WOOD[3]);
    ball(p, 9, 6, 4, 4, ramp('#d8b070')); p.p(7, 5, '#2a1a10'); p.p(11, 5, '#2a1a10'); for (let x = 7; x <= 11; x++) p.p(x, 8, '#2a1a10');
    p.r(4, 2, 10, 2, ramp('#6a4a2a')[2]); p.r(6, -1 + 2, 6, 2, ramp('#6a4a2a')[1]);
    for (let y = 11; y < 21; y++) for (let x = 5; x < 13; x++) p.p(x, y, ramp('#7a5ac0')[(x + y) % 5 === 0 ? 1 : x < 7 ? 3 : x > 10 ? 1 : 2]);
    for (const [x, y] of [[0, 12], [1, 14], [15, 13], [16, 15], [5, 21], [11, 21], [8, 22]]) { p.p(x, y, STRAW[2]); p.p(x + (a ? 1 : 0), y + 1, STRAW[3]); }
    p.r(7, 16, 4, 3, ramp('#d8c070')[2]);
  }),
  signpost: () => sprite(18, 22, (p) => {
    cyl(p, 8, 4, 3, 18, WOOD, false); slab(p, 1, 5, 11, 4, WOOD, 1); slab(p, 6, 11, 11, 4, ramp('#a87a48'), 1);
    p.p(11, 6, WOOD[0]); p.p(12, 7, WOOD[0]); p.p(5, 12, WOOD[0]); p.p(4, 13, WOOD[0]); p.r(3, 6, 6, 1, WOOD[0]); p.r(8, 12, 6, 1, WOOD[0]);
  }),
  cookfire: (f = 0) => sprite(22, 26, (p) => {
    for (let i = 0; i < 6; i++) ball(p, 4 + i * 2.8, 21.5, 1.8, 1.5, STONE);
    p.line(4, 21, 17, 18, WOOD[2]); p.line(17, 21, 5, 18, WOOD[1]);
    [[8, 6], [11, 9], [14, 6]].forEach(([x, h], i) => { const hh = h + ((f + i) % 3); p.r(x - 1, 19 - hh, 3, hh, '#e0561e'); p.r(x, 19 - hh + 1, 1, hh - 1, '#ffcf4a'); p.p(x, 18 - hh, '#ffe9a0'); });
    p.line(4, 6, 11, 17, IRON[1]); p.line(18, 6, 11, 17, IRON[1]); p.line(4, 6, 18, 6, IRON[0]);
    ball(p, 11, 10, 4.6, 3.8, IRON); p.r(7, 7, 8, 1, IRON[0]); p.r(8, 8, 6, 1, '#6a4a2a'); p.p(10, 9, '#ffe9a0');
  }),
  wagon: (f = 0) => sprite(34, 24, (p) => {
    slab(p, 3, 12, 28, 6, WOOD, 1); for (let x = 5; x < 30; x += 4) p.p(x, 15, WOOD[0]);
    for (let i = 0; i < 4; i++) { const x = 5 + i * 6; p.r(x, 3, 1, 9, WOOD[1]); }
    for (let y = 1; y < 12; y++) for (let x = 4; x < 30; x++) { const dome = Math.sqrt(Math.max(0, 1 - ((x - 17) / 13.5) ** 2)); if (y < 11 - dome * 9) continue; p.p(x, y, CLOTH[Math.max(0, Math.min(4, 2 + (x < 12 ? 1 : x > 24 ? -1 : 0) + ((y + x) % 7 === 0 ? -1 : 0)))]); }
    p.r(4, 10, 26, 1, CLOTH[1]); p.r(15, 4, 4, 1, '#b8283a'); p.r(16, 5, 2, 3, '#b8283a');
    for (const x of [8, 25]) { ball(p, x, 19, 4.4, 4.4, WOOD); ball(p, x, 19, 3, 3, ramp('#5a3a1e')); p.p(x, 19, '#c8b090'); for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + f * 0.8; p.p(Math.round(x + Math.cos(t) * 3), Math.round(19 + Math.sin(t) * 3), WOOD[4]); } }
    p.r(1, 14, 3, 1, WOOD[3]); p.r(0, 13, 2, 1, WOOD[2]);
  }),
  lantern: (f = 0) => sprite(12, 16, (p) => {
    p.line(6, 0, 6, 2, '#2a2018'); p.r(4, 2, 4, 1, '#3a2a18'); const c = f % 2 ? '#ff9a3a' : '#ffb84a';
    p.ell(6, 8, 4.6, 5, '#b8283a'); p.ell(6, 8, 3.6, 4, c); p.ell(5, 7, 1.8, 2.2, '#fff0b0'); p.r(4, 13, 4, 1, '#3a2a18'); p.p(6, 14, '#e0b24a'); p.p(5, 14, '#e0b24a'); p.p(7, 14, '#e0b24a');
  }),
};

// little animals (client only): perched/hopping/flying frames
export function critterSprite(kind, f = 0) {
  return once(`c:${kind}:${f}`, () => {
    switch (kind) {
      case 'sparrow': return sprite(9, 8, (p) => { p.ell(4.5, 4.5, 3, 2, '#8a6a48'); p.p(2, 3, '#caa070'); p.p(1, 3, '#2a1a10'); p.p(0, 4, '#e0b040'); p.r(6, 4, 3, 1, '#6a4a30'); p.r(4, 6, 1, 2, '#c8a060'); if (f) { p.r(3, 1, 3, 1, '#a07a50'); p.p(2, 2, '#a07a50'); } });
      case 'crow': return sprite(11, 9, (p) => { p.ell(5.5, 5, 3.6, 2.4, '#1c1a24'); p.ell(8, 3.5, 2, 1.6, '#24222e'); p.p(10, 3, '#6a6a7a'); p.p(9, 3, '#e8e8f0'); p.r(0, 5, 3, 1, '#14121a'); if (f) { p.r(3, 1, 4, 1, '#2a2834'); p.r(2, 2, 2, 1, '#2a2834'); } else p.r(4, 8, 1, 1, '#6a5a3a'); });
      case 'butterfly': return sprite(9, 7, (p) => { const c = f % 2 ? ['#ff9ac0', '#ffd0e4'] : ['#7ac0ff', '#d0eaff']; if (f < 2) { p.r(1, 1, 3, 3, c[0]); p.r(5, 1, 3, 3, c[0]); p.r(2, 4, 2, 2, c[1]); p.r(5, 4, 2, 2, c[1]); } else { p.r(2, 2, 2, 3, c[0]); p.r(5, 2, 2, 3, c[0]); } p.r(4, 1, 1, 5, '#3a2a30'); }, { outline: null });
      case 'rabbit': return sprite(13, 11, (p) => { p.ell(6, 7, 4.4, 3, '#b8a088'); p.ell(10, 5.5, 2.4, 2.2, '#c8b098'); p.r(10, 0, 1, 4, '#c8b098'); p.r(12, 1, 1, 3, '#b09878'); p.p(11, 5, '#2a1a10'); p.p(1, 6, '#ffffff'); p.p(2, 6, '#ffffff'); p.r(4, 9 + (f ? -1 : 0), 4, 1, '#9a8068'); p.r(9, 9 + (f ? 1 : 0), 2, 1, '#9a8068'); });
      case 'frog': return sprite(11, 8, (p) => { p.ell(5.5, 5.5, 4.4, 2.6, '#4a9a4a'); p.ell(5.5, 5, 3, 1.4, '#7ac26a'); p.r(2, 2, 2, 2, '#4a9a4a'); p.r(7, 2, 2, 2, '#4a9a4a'); p.p(2, 2, '#ffe8a0'); p.p(8, 2, '#ffe8a0'); p.p(2, 3, '#14100c'); p.p(8, 3, '#14100c'); if (f) p.r(0, 6, 3, 1, '#3a8a3a'); });
      case 'deer': return sprite(24, 22, (p) => { ball(p, 10, 12, 7, 4, ramp('#a8744a')); p.r(15, 5, 3, 7, '#a8744a'); ball(p, 18, 4.5, 3, 2.4, ramp('#b8845a')); p.r(20, 4, 3, 1, '#8a5a38'); p.p(21, 3, '#2a1a10'); for (const x of [5, 8, 13, 15]) p.r(x, 15, 1, 5 + (f && x % 2 ? -1 : 0), '#7a5030'); p.r(1, 10, 3, 2, '#e8d8b8'); p.line(17, 0, 17, 2, '#d8c8a0'); p.line(19, 0, 19, 2, '#d8c8a0'); p.line(16, 0, 15, -0, '#d8c8a0'); for (let i = 0; i < 6; i++) p.p(6 + i * 1, 10, '#e8d8b8'); });
      case 'firefly': return sprite(3, 3, (p) => { p.p(1, 1, f ? '#fff6a8' : '#d8ff7a'); }, { outline: null });
      default: return sprite(4, 4, (p) => p.r(0, 0, 4, 4, '#fff'));
    }
  });
}
export const lifeProp = (name, a = 0) => once(`lp:${name}:${a}`, () => LIFE_PROPS[name](a));
