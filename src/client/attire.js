// REGIONAL DRESS — what ordinary people wear depends on where they live: fur-hooded coats in the cold, wraps and long robes in the desert, straw hats in the marsh, striped
// shirts and bandanas in harbours, soot-dark aprons by the forges, goggles and brass buttons in the clockwork towns... It is drawn on the 16×26 master person (sprites.js
// person(), before it is shaded and shrunk), in the same flat tones the rest of that art uses, so it is shaded and outlined like everything else.
import { shade, tint } from './px.js';

// which dress a map's people wear: the climate of the map first, then the culture of its town
export const ATTIRE_OF_THEME = { snow: 'winter', desert: 'desert', swamp: 'swamp', coral: 'reef', volcano: 'ashen', brass: 'gear', fungal: 'spore', bonewaste: 'wyrm', astral: 'star' };
export const ATTIRE_OF_CULTURE = { sylvan: 'sylvan', reef: 'reef', storm: 'storm', void: 'void', sky: 'sky', kingdom: 'kingdom', star: 'star' };
export const attireFor = (theme, culture) => ATTIRE_OF_THEME[theme] ?? ATTIRE_OF_CULTURE[culture] ?? null;

const pick = (list, seed) => list[Math.abs(seed | 0) % list.length];
// the body in a given cloth: torso (rows oy+8 … oy+len), highlight and shadow rows like the plain body, and sleeves
function cloth(p, c, col, { len = 16, sleeves = true } = {}) {
  const { oy, tx, tw, side, back } = c, lt = tint(col, '#ffffff', 0.28), dk = shade(col, 0.62);
  p.r(tx, oy + 8, tw, len - 7, col); p.r(tx, oy + 8, tw, 1, lt); p.r(tx, oy + len - 1, tw, 1, dk);
  if (!side && !back) p.r(tx + 3, oy + 8, 2, len - 9, shade(col, 0.88));
  if (sleeves) for (const x of side ? [7] : [2, 12]) { p.r(x, oy + 9, 2, 6, col); p.r(x, oy + 9, 2, 1, lt); }
}
// a hood or hat that sits on the head; `fill` is a function drawing it for the three views
const view = (c) => (c.back ? 'u' : c.side ? 's' : 'd');
function hood(p, c, col, trim = null) {
  const { oy, hx } = c, v = view(c), lt = tint(col, '#ffffff', 0.25);
  if (v === 'u') { p.r(hx - 1, oy - 2, 10, 10, col); p.r(hx - 1, oy - 2, 10, 1, lt); return; }
  if (v === 's') { p.r(hx - 1, oy - 2, 9, 3, col); p.r(hx - 1, oy - 2, 9, 1, lt); p.r(hx - 1, oy + 1, 4, 6, col); if (trim) p.r(hx + 6, oy, 1, 5, trim); return; }
  p.r(hx - 1, oy - 2, 10, 3, col); p.r(hx - 1, oy - 2, 10, 1, lt); p.r(hx - 1, oy + 1, 1, 6, col); p.r(hx + 8, oy + 1, 1, 6, col);
  if (trim) { p.r(hx, oy - 1, 8, 1, trim); p.r(hx, oy, 1, 5, trim); p.r(hx + 7, oy, 1, 5, trim); }
}

export const ATTIRE = {
  winter(p, c, seed, head) {   // a thick wool coat with a fur collar, hem and cuffs, and a fur-lined hood
    const col = pick(['#4a5a7a', '#6a4a3a', '#3f5f56', '#7a3a3a'], seed), fur = '#e8e4dc', { oy, tx, tw, side } = c;
    cloth(p, c, col, { len: 17 }); p.r(tx, oy + 13, tw, 1, shade(col, 0.55)); p.r(tx - 1, oy + 17, tw + 2, 2, fur); p.r(tx - 1, oy + 17, tw + 2, 1, '#ffffff'); p.r(tx - 1, oy + 7, tw + 2, 2, fur); p.r(tx - 1, oy + 7, tw + 2, 1, '#ffffff');
    for (const x of side ? [7] : [2, 12]) p.r(x, oy + 13, 2, 2, fur);
    if (head) hood(p, c, col, fur);
  },
  desert(p, c, seed, head) {   // a long linen robe with a bright sash, and a wrapped head-cloth
    const col = pick(['#e8dcb8', '#d8c08a', '#e6d4a0', '#c8a870'], seed), sash = pick(['#b83a3a', '#2a8a8a', '#a83a8a'], seed >> 2), { oy, tx, tw, hx } = c, v = view(c);
    cloth(p, c, col, { len: 19 }); p.r(tx, oy + 12, tw, 2, sash); p.r(tx, oy + 12, tw, 1, tint(sash, '#ffffff', 0.25));
    if (head) { const tb = pick(['#f0e8d0', '#e8d0a0', '#d8e0e8'], seed >> 3); p.r(hx - 1, oy - 3, 10, v === 'u' ? 11 : 4, tb); p.r(hx - 1, oy - 3, 10, 1, '#ffffff'); p.r(hx - 1, oy - 1, 10, 1, shade(tb, 0.78)); if (v === 'd') p.r(hx + 8, oy, 2, 5, tb); if (v === 's') p.r(hx - 2, oy, 2, 5, tb); }
  },
  swamp(p, c, seed, head) {   // a mud-coloured poncho and a wide straw hat
    const tun = pick(['#8a8a5a', '#7a7a6a', '#9a8a5a'], seed), pon = pick(['#5a6a3a', '#4a5a4a', '#6a5a2a'], seed >> 2), { oy, tx, tw, hx } = c;
    cloth(p, c, tun); p.r(tx - 1, oy + 8, tw + 2, 4, pon); p.r(tx - 1, oy + 8, tw + 2, 1, tint(pon, '#ffffff', 0.25)); for (let x = tx - 1; x < tx + tw + 1; x += 2) p.p(x, oy + 12, shade(pon, 0.6));
    if (head) { const st = '#c8a850'; p.r(hx, oy - 4, 8, 3, tint(st, '#ffffff', 0.15)); p.r(hx, oy - 2, 8, 1, '#6a4a2a'); p.r(hx - 3, oy - 1, 14, 2, st); p.r(hx - 3, oy - 1, 14, 1, tint(st, '#ffffff', 0.3)); p.r(hx - 2, oy + 1, 12, 1, shade(st, 0.6)); }
  },
  reef(p, c, seed, head) {   // a striped sailor's shirt and a bandana
    const bc = pick(['#c8283c', '#2a6aa8', '#e8a020'], seed), { oy, tx, tw, hx } = c, v = view(c);
    cloth(p, c, '#ece8e0'); for (let y = oy + 9; y <= oy + 15; y += 2) { p.r(tx, y, tw, 1, '#2a4a8a'); for (const x of c.side ? [7] : [2, 12]) if (y <= oy + 13) p.r(x, y, 2, 1, '#2a4a8a'); }
    if (v !== 'u') p.r(tx + 2, oy + 8, 4, 2, bc);
    if (head) { p.r(hx, oy - 1, 8, v === 'u' ? 8 : 2, bc); p.r(hx, oy - 1, 8, 1, tint(bc, '#ffffff', 0.3)); if (v === 'd') { p.r(hx + 8, oy, 2, 2, bc); p.p(hx + 9, oy + 2, bc); } if (v === 's') { p.r(hx - 2, oy, 2, 2, bc); p.p(hx - 2, oy + 2, bc); } }
  },
  ashen(p, c, seed, head) {   // a soot-dark shirt with bare forearms and a leather smith's apron
    const col = pick(['#5a4a42', '#4a4a52', '#6a4a3a'], seed), lea = '#6a4528', { oy, tx, tw, hx, side, skin } = c;
    cloth(p, c, col, { sleeves: false }); for (const x of side ? [7] : [2, 12]) { p.r(x, oy + 9, 2, 2, col); p.r(x, oy + 11, 2, 4, shade(skin, 0.82)); }
    p.r(tx + 1, oy + 9, tw - 2, 8, lea); p.r(tx + 1, oy + 9, tw - 2, 1, '#8f633a'); p.r(tx + 2, oy + 13, 3, 2, shade(lea, 0.7)); p.p(tx + 1, oy + 8, lea); p.p(tx + tw - 2, oy + 8, lea);
    if (head) { p.r(hx, oy, 8, 1, '#a83a22'); p.p(hx + 1, oy + 5, shade(skin, 0.7)); }
  },
  gear(p, c, seed, head) {   // a shirt under a buttoned leather vest, and goggles pushed up on the forehead
    const { oy, tx, tw, hx } = c, v = view(c), vest = pick(['#6a4a2a', '#5a4030', '#4a3a3a'], seed), brass = '#e0b24a';
    cloth(p, c, pick(['#d8c8a0', '#c8b890'], seed >> 2)); p.r(tx, oy + 9, 3, 7, vest); p.r(tx + tw - 3, oy + 9, 3, 7, vest); p.r(tx, oy + 9, 3, 1, tint(vest, '#ffffff', 0.25)); p.r(tx + tw - 3, oy + 9, 3, 1, tint(vest, '#ffffff', 0.25));
    if (v === 'd') for (const y of [oy + 10, oy + 12, oy + 14]) p.p(tx + 3, y, brass);
    if (head) { p.r(hx, oy, 8, 1, '#4a3a2a'); if (v !== 'u') { for (const gx of v === 'd' ? [hx + 1, hx + 4] : [hx + 3]) { p.r(gx, oy - 1, 3, 2, brass); p.p(gx + 1, oy - 1, '#7ad8ff'); p.p(gx + 1, oy, '#4a9ac8'); } } }
  },
  spore(p, c, seed, head) {   // an earth-coloured tunic freckled with spores, moss on the shoulders, and a toadstool cap
    const col = pick(['#7a8a4a', '#8a6a4a', '#5a7a5a'], seed), { oy, tx, tw, hx } = c, cap = pick(['#c83a3a', '#c8782a', '#8a4ab0'], seed >> 2);
    cloth(p, c, col); for (let y = oy + 10; y < oy + 16; y += 2) for (let x = tx + 1 + (y % 4 ? 1 : 0); x < tx + tw - 1; x += 3) p.p(x, y, '#e8e0c0');
    p.r(tx - 1, oy + 8, 3, 2, '#5a8a3a'); p.r(tx + tw - 2, oy + 8, 3, 2, '#5a8a3a');
    if (head) { p.r(hx - 2, oy - 2, 12, 3, cap); p.r(hx - 1, oy - 4, 10, 2, cap); p.r(hx + 1, oy - 5, 6, 1, cap); p.r(hx - 2, oy - 2, 12, 1, tint(cap, '#ffffff', 0.3)); p.r(hx - 2, oy + 1, 12, 1, '#e8d8b8'); for (const [x, y] of [[hx, oy - 2], [hx + 4, oy - 4], [hx + 7, oy - 3], [hx + 2, oy - 3]]) p.p(x, y, '#fff6e8'); }
  },
  wyrm(p, c, seed, head) {   // a hide tunic with bone pauldrons and belt, and a horned bone band
    const col = pick(['#6a4a3a', '#5a4a3a', '#7a5a3a'], seed), bone = '#d8d0b8', { oy, tx, tw, hx } = c;
    cloth(p, c, col); p.r(tx, oy + 13, tw, 1, bone); p.p(tx + (tw >> 1), oy + 13, '#8a8270'); for (const x of c.side ? [tx + 2] : [tx - 2, tx + tw - 1]) { p.r(x, oy + 8, 3, 3, bone); p.r(x, oy + 8, 3, 1, '#ffffff'); p.r(x, oy + 10, 3, 1, '#a89e86'); }
    if (head) { p.r(hx, oy - 1, 8, 1, bone); p.r(hx - 1, oy - 4, 1, 4, bone); p.r(hx + 8, oy - 4, 1, 4, bone); p.p(hx - 1, oy - 5, '#ffffff'); p.p(hx + 8, oy - 5, '#ffffff'); }
  },
  star(p, c, seed, head) {   // a deep-blue robe scattered with stars and a gold hem, and a pointed star-cap
    const col = pick(['#2a2e6a', '#3a2a6a', '#1e3a6a'], seed), { oy, tx, tw, hx } = c, gold = '#ffd84a';
    cloth(p, c, col, { len: 19 }); p.r(tx - 1, oy + 19, tw + 2, 1, gold); for (const [x, y] of [[tx + 1, oy + 10], [tx + 5, oy + 12], [tx + 2, oy + 15], [tx + 6, oy + 17]]) if (x < tx + tw) p.p(x, y, gold);
    if (head) { p.r(hx - 1, oy - 1, 10, 2, col); p.r(hx - 1, oy, 10, 1, gold); p.r(hx + 1, oy - 3, 6, 2, col); p.r(hx + 3, oy - 5, 2, 2, col); p.p(hx + 4, oy - 6, gold); p.p(hx + 2, oy - 2, gold); }
  },
  sky(p, c, seed, head) {   // a pale robe with a golden sash and cuffs, and a circlet
    const col = pick(['#e8e4f4', '#e0ecf4', '#f0e8e0'], seed), { oy, tx, tw, hx } = c, gold = '#e0b24a';
    cloth(p, c, col, { len: 19 }); p.r(tx, oy + 12, tw, 1, gold); p.r(tx - 1, oy + 19, tw + 2, 1, gold); for (const x of c.side ? [7] : [2, 12]) p.r(x, oy + 13, 2, 1, gold);
    if (head) { p.r(hx, oy - 1, 8, 1, gold); if (!c.back) p.p(hx + 3, oy - 1, '#7ad8ff'); }
  },
  storm(p, c, seed, head) {   // a yellow oilskin slicker with a deep hood, for the wind
    const col = pick(['#d8b030', '#c89a28', '#d8a040'], seed), { oy, tx, tw } = c;
    cloth(p, c, col, { len: 18 }); p.r(tx, oy + 13, tw, 1, shade(col, 0.6)); if (!c.back && !c.side) for (const y of [oy + 10, oy + 14]) p.p(tx + 3, y, '#3a2a18');
    if (head) { hood(p, c, col); if (!c.back) p.r(c.hx, oy - 1, 8, 1, shade(col, 0.65)); }
  },
  void(p, c, seed, head) {   // a dark hooded robe with a violet seam
    const col = pick(['#3a3248', '#322c44', '#2a2a3a'], seed), tr = '#8a5ac8', { oy, tx, tw } = c;
    cloth(p, c, col, { len: 19 }); if (!c.side && !c.back) p.r(tx + 3, oy + 8, 2, 11, tr); p.r(tx - 1, oy + 19, tw + 2, 1, tr);
    if (head) { hood(p, c, col); if (!c.back) p.r(c.hx, oy - 1, 8, 1, '#5a3a9a'); }
  },
  kingdom(p, c, seed, head) {   // a heraldic tabard over a shirt, a chain belt and a feathered cap
    const her = pick(['#2a4a9a', '#9a2a3a', '#2a7a4a', '#6a2a8a'], seed), { oy, tx, tw, hx } = c, v = view(c);
    cloth(p, c, '#e8e0d0'); p.r(tx + 1, oy + 9, tw - 2, 9, her); p.r(tx + 1, oy + 9, tw - 2, 1, tint(her, '#ffffff', 0.25)); if (v === 'd') { p.r(tx + 3, oy + 11, 2, 3, '#ffd84a'); p.p(tx + 3, oy + 11, '#fff6c0'); } p.r(tx, oy + 14, tw, 1, '#aab0bc');
    if (head) { const hc = pick(['#2a4a9a', '#9a2a3a', '#4a3a2a'], seed >> 2); p.r(hx, oy - 1, 8, v === 'u' ? 6 : 2, hc); p.r(hx + 1, oy - 3, 6, 2, hc); p.r(hx + 1, oy - 3, 6, 1, tint(hc, '#ffffff', 0.25)); p.r(hx + 6, oy - 5, 1, 3, '#ffffff'); p.p(hx + 7, oy - 5, '#ffffff'); }
  },
  sylvan(p, c, seed, head) {   // a green forest tunic, a leather strap and a feathered cap
    const col = pick(['#4f8a4a', '#6a8a3a', '#3f7a5a'], seed), { oy, tx, tw, hx } = c;
    cloth(p, c, col); if (!c.back) p.line(tx, oy + 9, tx + tw - 1, oy + 15, '#5a3a1e'); p.r(tx, oy + 13, tw, 1, '#5a3a1e');
    if (head) { const hc = shade(col, 0.8); p.r(hx - 1, oy - 2, 10, 3, hc); p.r(hx + 1, oy - 3, 6, 1, hc); p.r(hx - 1, oy - 2, 10, 1, tint(hc, '#ffffff', 0.25)); p.r(hx + 7, oy - 4, 1, 3, '#e8e0d0'); p.p(hx + 8, oy - 4, '#c85a3a'); }
  },
};
// `kind`: a key of ATTIRE; `ctx`: where the body parts are in the master sprite; `head` false leaves the headwear to the person's own class costume (shopkeepers keep their hats)
export function drawAttire(p, kind, ctx, seed, head = true) { ATTIRE[kind]?.(p, ctx, seed, head); }
