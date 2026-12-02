// GEAR DESIGNER. Every piece of gear is drawn from its own design, not recoloured from a template. A design is the combination of
//   · the MATERIAL TIER (iron ... worldsteel): palette, an ornament MOTIF engraved on the metal (runes, cracks, scales, crescents, leaves, facets...), a CREST style
//     for headgear/shoulders, a glow colour and a particle style for in-game effects;
//   · the ARCHETYPE (sword, spear, greathelm, sabatons, signet ...): the silhouette, whose proportions and details (blade edge, guard, grip, pommel, brim, visor)
//     are varied by the tier's rank and by a hash of the item id, so a Cinderforged sword and a Moonsilver sword differ in shape as well as in finish;
//   · unique pieces (named drops) add their own effect colour from the built-in effect they carry.
// Icons are painted on a 24x24 art grid with lit ribbons and volumes (light from the north-west, five dithered tones) like the rest of the art.
import { sprite, hash, hex, mixc } from './px.js';
import { ITEMS, ARCH, archOf, tierOf, TIERS } from '../data.js';
import { ball, ramp } from './art.js';

const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const shade = (h, k) => toHex(hex(h).map((v) => v * k));                          // #rrggbb in, #rrggbb out — so the results can be chained and fed to ramp()
const tint = (a, b, t) => toHex(mixc(hex(a), hex(b), t));
const tintHex = tint;
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LV = (() => { const l = [-0.55, -0.75], n = Math.hypot(...l); return l.map((c) => c / n); })();
const pick = (R, t, x, y) => R[Math.max(0, Math.min(4, Math.round(t * 4 + (BAY[(x & 3) + (y & 3) * 4] / 16 - 0.5) * 0.45)))];

// ── the material of each tier ──────────────────────────────────────────────────
// base: the metal; acc: the glow / inlay colour; acc2: a second accent; trim: the secondary metal (guards, rims); leather: grips and straps
export const THEMES = {
  iron:       { base: '#8c959f', acc: '#c9d1d9', acc2: '#6f7882', trim: '#a67546', leather: '#6a4528', motif: 'plain',    crest: 'none',    particle: 'none',   rank: 0 },
  steel:      { base: '#aec2dc', acc: '#e8f2ff', acc2: '#7a90b8', trim: '#c8d0d8', leather: '#4a5a78', motif: 'fuller',   crest: 'plume',   particle: 'glint',  rank: 1 },
  hollow:     { base: '#5e4c94', acc: '#b890ff', acc2: '#2e2250', trim: '#3a2a6a', leather: '#2a2040', motif: 'wisp',     crest: 'horns',   particle: 'shadow', rank: 2 },
  sun:        { base: '#d8b040', acc: '#fff0a8', acc2: '#a07a1e', trim: '#fff0a8', leather: '#8a5a1e', motif: 'rays',     crest: 'sunburst', particle: 'spark', rank: 3 },
  moon:       { base: '#aebfdc', acc: '#ffffff', acc2: '#6a8ac0', trim: '#e8f2ff', leather: '#3a4a70', motif: 'crescent', crest: 'crescent', particle: 'mote',  rank: 4 },
  cinder:     { base: '#7a3a26', acc: '#ff8a2e', acc2: '#3a1810', trim: '#2a2020', leather: '#3a2a20', motif: 'cracks',   crest: 'flame',   particle: 'ember',  rank: 5 },
  aether:     { base: '#2fa890', acc: '#9af8e0', acc2: '#176a5a', trim: '#d8fff0', leather: '#1c5a4e', motif: 'runes',    crest: 'gem',     particle: 'mote',   rank: 6 },
  voidglass:  { base: '#2a2038', acc: '#b070ff', acc2: '#120c1c', trim: '#6a4aa0', leather: '#1c1428', motif: 'facets',   crest: 'shards',  particle: 'void',   rank: 7 },
  drakesteel: { base: '#8c3a2c', acc: '#ffb060', acc2: '#4a1a14', trim: '#c8a060', leather: '#3a1c14', motif: 'scales',   crest: 'dragon',  particle: 'ember',  rank: 8 },
  celestine:  { base: '#d4dcf8', acc: '#fff6c0', acc2: '#8a9ad0', trim: '#ffffff', leather: '#6a78a8', motif: 'stars',    crest: 'wings',   particle: 'star',   rank: 9 },
  eternium:   { base: '#d8bc54', acc: '#fff4b0', acc2: '#8a6a20', trim: '#fff4b0', leather: '#6a4a1e', motif: 'filigree', crest: 'crown',   particle: 'spark',  rank: 10 },
  nullsteel:  { base: '#454e60', acc: '#5af0f0', acc2: '#1e2430', trim: '#8a96aa', leather: '#242a38', motif: 'glitch',   crest: 'antenna', particle: 'glitch', rank: 11 },
  solarite:   { base: '#f0a038', acc: '#fff080', acc2: '#a85a14', trim: '#fff0a0', leather: '#7a3a14', motif: 'sunburst', crest: 'corona',  particle: 'spark',  rank: 12 },
  mythril:    { base: '#7ad8a8', acc: '#d8fff0', acc2: '#3a9a70', trim: '#e8f8f0', leather: '#2a6a4a', motif: 'leaf',     crest: 'leaf',    particle: 'leaf',   rank: 13 },
  worldsteel: { base: '#b09a6e', acc: '#a8e070', acc2: '#6a5a3a', trim: '#e0d0a0', leather: '#5a4a2a', motif: 'strata',   crest: 'antlers', particle: 'leaf',   rank: 14 },
};
// the named effect of a unique piece tints its design
const UX_ACCENT = { bloodsong: '#ff4a5a', frostbrand: '#9ae0ff', stormcall: '#b8c8ff', emberheart: '#ff8a2e', fangbite: '#e0e0a0', manawell: '#6ab0ff', hexbound: '#c070ff', warbound: '#ffb060', deadeye: '#ffd060', thornmail: '#6ad060', lifebloom: '#7af090', fleetfoot: '#a0f0ff', spellweave: '#c8a0ff', oathward: '#fff0a0', gravewalk: '#9aa8b8', titanblood: '#ff6a3a', ironhide: '#c8d0d8', stoneward: '#b0a088', stunfist: '#ffe060' };

const tierKey = (id) => { const t = tierOf(id); return THEMES[t] ? t : 'iron'; };
export function designOf(id) {
  const it = ITEMS[id] ?? {}, ak = archOf(id), A = ARCH[ak] ?? {}, tk = tierKey(id), T = THEMES[tk];
  let seed = 7; for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) | 0; seed = Math.abs(seed);
  const ux = it.ux?.[0], acc = ux && UX_ACCENT[ux] ? UX_ACCENT[ux] : T.acc;
  return { id, slot: it.slot, arch: ak ?? (it.wtype === 'slash' ? 'sword' : it.wtype === 'pierce' ? 'spear' : it.wtype === 'blunt' ? 'mace' : 'staff'), style: A.style, tier: tk, T, rank: T.rank, seed, acc, unique: !!it.unique, ux };
}

// ── drawing primitives on a 24x24 canvas ───────────────────────────────────────
const SZ = 24;
class Canvas { // a pixel layer with a 'metal' mask so motifs can be engraved on the metal only
  constructor(p) { this.p = p; this.metal = new Uint8Array(SZ * SZ); this.col = new Array(SZ * SZ); }
  set(x, y, c, metal = false) { if (x < 0 || y < 0 || x >= SZ || y >= SZ) return; this.p.p(x, y, c); this.col[y * SZ + x] = c; if (metal) this.metal[y * SZ + x] = 1; else this.metal[y * SZ + x] = 0; }
}
// a lit ribbon along a polyline with per-point half-widths: the workhorse for blades, shafts, limbs
function ribbon(C, pts, ws, R, { metal = true, edge = true } = {}) {
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
    let best = 1e9, bs = 0, bw = 0, bnx = 0, bny = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
      let t = ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l2; t = Math.max(0, Math.min(1, t));
      const cx = x0 + dx * t, cy = y0 + dy * t, d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), w = ws[i] + (ws[i + 1] - ws[i]) * t;
      if (d / Math.max(0.01, w) < best) { best = d / Math.max(0.01, w); const l = Math.sqrt(l2), nx = -dy / l, ny = dx / l; bnx = nx; bny = ny; bs = ((x + 0.5 - cx) * nx + (y + 0.5 - cy) * ny) / Math.max(0.01, w); bw = w; }
    }
    if (best > 1) continue;
    const facing = bnx * LV[0] + bny * LV[1];                           // does the +normal side face the light?
    let t = 0.52 + (bs * Math.sign(facing || 1)) * -0.34 * Math.abs(facing) - 0.1 * (best * best);
    if (edge && best > 0.78) t = bs * Math.sign(facing || 1) < 0 ? t + 0.32 : t - 0.2;                  // lit rim / shaded rim
    C.set(x, y, pick(R, t, x, y), metal);
  }
}
const disc = (C, cx, cy, r, R, metal = false) => { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, d2 = dx * dx + dy * dy; if (d2 > 1) continue; const lit = dx * LV[0] + dy * LV[1] + Math.sqrt(1 - d2) * 0.45; C.set(x, y, pick(R, (lit + 0.35) / 1.3, x, y), metal); } };

// ── motifs: engraved onto the metal pixels of the finished icon ─────────────────
function engrave(C, D) {
  const T = D.T, a = D.acc, a2 = T.acc2, m = T.motif, M = C.metal, s = D.seed, set = (x, y, c) => { C.set(x, y, c, true); };
  const each = (fn) => { for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) if (M[y * SZ + x]) fn(x, y, hash(x, y, s)); };
  switch (m) {
    case 'fuller': each((x, y, r) => { if ((x + y) % 7 === 0 && r < 0.6) set(x, y, tint(C.col[y * SZ + x] ? '#ffffff' : a, '#ffffff', 0.2)); }); break;
    case 'wisp': each((x, y, r) => { if (r < 0.1) set(x, y, a); else if (r < 0.2 && (x * 3 + y) % 4 === 0) set(x, y, a2); }); break;
    case 'rays': each((x, y, r) => { if ((x * 2 + y * 3) % 9 === 0) set(x, y, a); }); break;
    case 'crescent': each((x, y, r) => { const dx = x - 12, dy = y - 12, d = Math.hypot(dx, dy); if (Math.abs(d - 7) < 0.55 && dx < 2) set(x, y, a); }); break;
    case 'cracks': { let cx = 4 + (s % 5), cy = 3 + (s % 4); for (let i = 0; i < 18; i++) { if (M[cy * SZ + cx]) set(cx, cy, i % 4 ? a : '#ffe0a0'); cx += hash(i, s, 1) < 0.5 ? 1 : 0; cy += hash(i, s, 2) < 0.7 ? 1 : (hash(i, s, 3) < 0.5 ? 0 : -1); if (cx > 21 || cy > 21 || cy < 1) break; } each((x, y, r) => { if (r > 0.96) set(x, y, a); }); break; }
    case 'runes': each((x, y, r) => { if ((x % 5 === 2 && y % 4 === 1) || (x % 5 === 3 && y % 4 === 1 && r < 0.6)) set(x, y, a); else if (x % 5 === 2 && y % 4 === 2 && r < 0.5) set(x, y, a); }); break;
    case 'facets': each((x, y, r) => { const f = (x + y * 2 + (s % 3)) % 6; if (f === 0) set(x, y, a); else if (f === 3) set(x, y, shade(T.base, 0.6)); else if (r > 0.97) set(x, y, '#ffffff'); }); break;
    case 'scales': each((x, y, r) => { const row = Math.floor(y / 2), off = (row % 2) * 2, c = (x + off) % 4; if (y % 2 === 1 && c < 3) set(x, y, shade(C.col[y * SZ + x] ?? T.base, 0.7)); else if (y % 2 === 0 && c === 1) set(x, y, tint(T.base, a, 0.35)); }); break;
    case 'stars': each((x, y, r) => { if (r > 0.93) set(x, y, '#ffffff'); else if (r > 0.88) set(x, y, a); }); break;
    case 'filigree': each((x, y, r) => { const e = !M[y * SZ + x - 1] || !M[y * SZ + x + 1] || !M[(y - 1) * SZ + x] || !M[(y + 1) * SZ + x]; if (e) set(x, y, a); else if ((x + y) % 5 === 0 && r < 0.7) set(x, y, a); }); break;
    case 'glitch': each((x, y, r) => { if (y % 5 === 2 && x % 7 < 3) set(x, y, a); else if (r > 0.95) set(x, y, '#ffffff'); else if (y % 5 === 3 && x % 7 === 4) set(x, y, shade(T.base, 1.5)); }); break;
    case 'sunburst': each((x, y, r) => { const ang = Math.atan2(y - 12, x - 12), k = Math.floor((ang + 3.1416) / 0.5236); if (k % 2 === 0 && (x + y) % 3 === 0) set(x, y, a); }); break;
    case 'leaf': each((x, y, r) => { const v = (x * 2 + Math.floor(Math.sin(y * 0.8) * 2)) % 6; if (v === 0) set(x, y, a); else if (v === 1 && r < 0.4) set(x, y, shade(a, 0.7)); }); break;
    case 'strata': each((x, y, r) => { if (y % 4 === 0) set(x, y, hash(x, y, 2) < 0.5 ? a2 : shade(T.base, 0.8)); else if (r > 0.96) set(x, y, a); }); break;
    default: break;
  }
}
const LEATHER = (D) => ramp(D.T.leather), METAL = (D) => ramp(D.T.base), TRIM = (D) => ramp(D.T.trim), ACC = (D) => ramp(D.acc);

// ── weapons (the tip points to the upper right) ────────────────────────────────
const DRAW = {};
DRAW.sword = (C, D) => {
  const M = METAL(D), st = D.rank % 5, len = 15 + (D.rank % 3), w0 = 1.9 + (D.rank > 8 ? 0.6 : 0) + (st === 1 ? 0.7 : 0);
  const tip = [20, 3], base = [8, 15], bend = st === 2 ? [15, 6] : [14, 9], pts = st === 2 ? [base, [12, 11], bend, tip] : [base, [14, 9], tip], ws = st === 1 ? [w0, w0 + 0.9, 0.5] : st === 3 ? [w0, w0, w0 * 0.8, 0.5] : st === 4 ? [w0, w0 + 0.4, w0 - 0.2, 0.5] : [w0, w0 - 0.2, 0.5];
  ribbon(C, pts.length === 3 ? pts : pts, pts.length === 3 ? ws.slice(0, 3) : ws.slice(0, pts.length), M, { metal: true });
  for (let i = 0; i < 9; i++) { const t = i / 9, x = Math.round(base[0] + (tip[0] - base[0]) * t), y = Math.round(base[1] + (tip[1] - base[1]) * t); if (st === 3 && i % 2 === 1) C.set(x + 1, y + 1, shade(D.T.base, 0.5), true); }
  const gs = D.seed % 4, gm = TRIM(D);                                                        // the guard: bar, curved quillons, winged, disc
  if (gs === 0) ribbon(C, [[4, 13], [11, 20]], [1.1, 1.1], gm, { metal: false }); else if (gs === 1) ribbon(C, [[4, 12], [8, 16], [11, 21]], [0.8, 1.2, 0.8], gm, { metal: false }); else if (gs === 2) { ribbon(C, [[3, 11], [8, 16], [13, 22]], [0.7, 1.3, 0.7], gm, { metal: false }); C.set(4, 10, D.acc); C.set(14, 22, D.acc); } else disc(C, 8, 16, 2.4, gm);
  ribbon(C, [[8, 16], [4, 20]], [1.2, 1.2], LEATHER(D), { metal: false }); for (const [x, y] of [[7, 17], [6, 18], [5, 19]]) C.set(x, y, shade(D.T.leather, 0.6));
  disc(C, 3, 21, 1.8, gm); C.set(3, 21, D.acc);
};
DRAW.rapier = (C, D) => {
  const M = METAL(D), gm = TRIM(D);
  ribbon(C, [[8, 15], [21, 2]], [1.0, 0.45], M, { metal: true });
  disc(C, 8, 16, 3.6, gm); disc(C, 8, 16, 2.2, ramp(D.T.acc2)); C.set(8, 16, D.acc);                              // a swept cup-hilt
  ribbon(C, [[8, 16], [4, 20]], [0.9, 0.9], LEATHER(D), { metal: false }); disc(C, 3, 21, 1.5, gm);
  if (D.seed % 2) ribbon(C, [[5, 12], [11, 18]], [0.5, 0.5], gm, { metal: false });
};
DRAW.spear = (C, D) => {
  const sh = ramp(D.T.leather); ribbon(C, [[3, 21], [16, 8]], [0.9, 0.9], sh, { metal: false });
  const st = D.rank % 4, M = METAL(D);
  ribbon(C, [[15, 9], [21, 3]], [st === 1 ? 2.8 : 2.2, 0.4], M, { metal: true });                                // the head: a leaf
  if (st === 2) { ribbon(C, [[14, 8], [18, 8]], [0.6, 0.6], M, { metal: true }); ribbon(C, [[14, 8], [14, 12]], [0.6, 0.6], M, { metal: true }); }   // barbs
  ribbon(C, [[13, 11], [16, 8]], [1.1, 1.1], TRIM(D), { metal: false }); C.set(14, 10, D.acc);
  if (st === 3) { C.set(19, 8, D.acc); C.set(20, 9, D.acc); }                                                              // pennant
  for (const [x, y] of [[6, 18], [8, 16]]) C.set(x, y, shade(D.T.leather, 0.6));
};
DRAW.mace = (C, D) => {
  const M = METAL(D); ribbon(C, [[4, 20], [15, 9]], [1.0, 1.0], LEATHER(D), { metal: false });
  const st = D.rank % 3, hx = 17, hy = 7;
  if (st === 0) { disc(C, hx, hy, 4, M, true); for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4], [3, 3], [-3, -3]]) C.set(hx + dx, hy + dy, shade(D.T.base, 0.55), true); }
  else if (st === 1) { ribbon(C, [[14, 10], [20, 4]], [3.2, 3.2], M, { metal: true }); for (let i = 0; i < 4; i++) { const f = i / 3; C.set(Math.round(13 + f * 7) + 1, Math.round(11 - f * 7) - 1, tint(D.T.base, '#ffffff', 0.4), true); C.set(Math.round(13 + f * 7) - 2, Math.round(11 - f * 7) + 2, shade(D.T.base, 0.55), true); } }
  else { disc(C, hx, hy, 3.4, M, true); for (let k = 0; k < 8; k++) { const a = k * 0.785; C.set(Math.round(hx + Math.cos(a) * 4.4), Math.round(hy + Math.sin(a) * 4.4), D.T.acc2, true); } }
  disc(C, 15, 9, 1.6, TRIM(D)); disc(C, 3, 21, 1.4, TRIM(D)); C.set(hx, hy, D.acc);
};
DRAW.hammer = (C, D) => {
  const M = METAL(D); ribbon(C, [[4, 21], [16, 9]], [1.0, 1.0], LEATHER(D), { metal: false });
  ribbon(C, [[10, 4], [21, 8]], [3.4, 3.4], M, { metal: true }); ribbon(C, [[10, 4], [21, 8]], [1.2, 1.2], ramp(D.T.acc2), { metal: false, edge: false });
  ribbon(C, [[13, 5], [13, 11]], [1.0, 1.0], TRIM(D), { metal: false }); C.set(16, 6, D.acc); disc(C, 3, 22, 1.4, TRIM(D));
  if (D.rank % 2) { C.set(21, 6, D.acc); C.set(21, 10, D.acc); }
};
DRAW.staff = (C, D) => {
  ribbon(C, [[3, 22], [15, 8]], [0.95, 0.95], LEATHER(D), { metal: false }); ribbon(C, [[8, 16], [10, 14]], [1.4, 1.4], TRIM(D), { metal: false });
  const st = D.rank % 3, gx = 17, gy = 6;
  ribbon(C, [[13, 11], [16, 8]], [1.6, 1.0], TRIM(D), { metal: true });
  for (const [dx, dy] of st === 0 ? [[-3, 0], [3, -2], [0, -4]] : st === 1 ? [[-2, 2], [-3, -1], [3, 2]] : [[-4, -1], [4, 0], [0, 3]]) ribbon(C, [[15, 9], [gx + dx, gy + dy]], [0.7, 0.4], TRIM(D), { metal: true });   // prongs cradling the orb
  const A = ramp(D.acc); disc(C, gx, gy, 3.3, A); C.set(gx - 1, gy - 1, '#ffffff'); C.set(gx + 1, gy + 1, shade(D.acc, 0.6));
  if (D.rank > 6) for (const [dx, dy] of [[-5, -3], [5, 1], [-2, -6]]) C.set(gx + dx, gy + dy, D.acc);
};
DRAW.wand = (C, D) => {
  ribbon(C, [[5, 20], [17, 8]], [0.9, 0.7], LEATHER(D), { metal: false }); ribbon(C, [[4, 21], [7, 18]], [1.2, 1.2], TRIM(D), { metal: false });
  const st = D.rank % 4, A = ramp(D.acc), cx = 19, cy = 5;
  if (st === 0) { disc(C, cx, cy, 2.6, A); } else if (st === 1) { for (const [dx, dy] of [[0, -3], [3, 0], [0, 3], [-3, 0]]) disc(C, cx + dx * 0.6, cy + dy * 0.6, 1.3, A); disc(C, cx, cy, 1.8, A); } else if (st === 2) { ribbon(C, [[16, 9], [20, 4], [21, 1]], [1.0, 1.6, 0.5], A, { metal: false }); } else { disc(C, cx, cy, 2.2, A); for (let k = 0; k < 8; k++) { const a = k * 0.785; C.set(Math.round(cx + Math.cos(a) * 3.8), Math.round(cy + Math.sin(a) * 3.8), D.acc); } }
  C.set(cx - 1, cy - 1, '#ffffff'); ribbon(C, [[13, 12], [16, 9]], [0.9, 0.9], TRIM(D), { metal: true });
};
DRAW.bow = (C, D) => {
  const M = ramp(tintHex('#8a5a32', D.T.base, D.rank > 4 ? 0.8 : D.rank * 0.12)), st = D.rank % 3, pts = [[6, 3], [14, 6], [19, 12], [16, 18], [9, 21]];
  if (st === 1) pts.splice(2, 0, [18, 9]);
  ribbon(C, pts, pts.map((_, i) => (i === 0 || i === pts.length - 1 ? 0.7 : 1.4)), M, { metal: D.rank > 2 }); disc(C, 6, 3, 1.3, TRIM(D)); disc(C, 9, 21, 1.3, TRIM(D));
  for (let i = 0; i < 17; i++) { const t = i / 16, x = Math.round(7 + (10 - 7) * t), y = Math.round(4 + (20 - 4) * t); C.set(x, y, i % 2 ? tint('#ece4d0', D.acc, 0.35) : '#b8b0a0'); }
  ribbon(C, [[17, 10], [18, 14]], [1.1, 1.1], LEATHER(D), { metal: false }); C.set(18, 12, D.acc);
  if (st === 2) { C.set(5, 2, D.acc); C.set(8, 22, D.acc); }
};
DRAW.pistol = (C, D) => {
  const M = METAL(D); ribbon(C, [[6, 10], [21, 10]], [2.0, 1.7], M, { metal: true }); ribbon(C, [[4, 9], [11, 9]], [3.0, 3.0], TRIM(D), { metal: true });
  ribbon(C, [[8, 13], [5, 22]], [2.2, 2.8], LEATHER(D), { metal: false }); ribbon(C, [[10, 14], [15, 14]], [0.6, 0.6], M, { metal: true });
  disc(C, 9, 11, 3.2, ramp(D.T.acc2), true); for (let k = 0; k < 6; k++) { const a = k * 1.047; C.set(Math.round(9 + Math.cos(a) * 1.8), Math.round(11 + Math.sin(a) * 1.8), '#1c1410'); } C.set(9, 11, D.acc);
  C.set(21, 9, '#1c1410'); C.set(21, 10, '#1c1410'); C.set(17, 7, D.acc); C.set(4, 6, shade(D.T.base, 0.6), true); ribbon(C, [[13, 6], [18, 6]], [0.6, 0.6], M, { metal: true });
};

export function weaponIconPaint(p, D) { const C = new Canvas(p); (DRAW[D.arch] ?? DRAW.sword)(C, D); engrave(C, D); return C; }

// ── armour & jewellery (front view) ────────────────────────────────────────────
// vol: fill pixels where h(x,y) > 0 with a lit volume (the gradient of h is the surface normal)
function vol(C, h, R, { metal = true, k = 1.6, base = 0.5 } = {}) {
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const v = h(x + 0.5, y + 0.5); if (v <= 0) continue; const gx = h(x + 1.5, y + 0.5) - h(x - 0.5, y + 0.5), gy = h(x + 0.5, y + 1.5) - h(x + 0.5, y - 0.5); C.set(x, y, pick(R, base - (gx * LV[0] + gy * LV[1]) * k + (1 - Math.min(1, v * 4)) * -0.12, x, y), metal); }
}
const ell = (cx, cy, rx, ry) => (x, y) => { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; return d > 1 ? 0 : Math.sqrt(1 - d); };
const rectH = (x0, y0, x1, y1, soft = 1.2) => (x, y) => (x < x0 || x > x1 || y < y0 || y > y1 ? 0 : Math.min(1, Math.min(x - x0, x1 - x, y - y0, y1 - y) / soft));
const tri = (ax, ay, bx, by, cx, cy) => (x, y) => { const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), w1 = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d, w2 = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d, w0 = 1 - w1 - w2; return w0 < 0 || w1 < 0 || w2 < 0 ? 0 : Math.min(w0, w1, w2) * 2.5 + 0.05; };
const union = (...fs) => (x, y) => Math.max(...fs.map((f) => f(x, y)));

// crests: shoulder/helm ornaments per material, drawn in trim/accent colours. (cx, top) is where they sit.
function crest(C, D, cx, top, scale = 1) {
  const T = D.T, tr = TRIM(D), A = ramp(D.acc), s = scale, set = (x, y, c) => C.set(Math.round(x), Math.round(y), c, false);
  switch (T.crest) {
    case 'plume': for (let i = 0; i < 6; i++) { set(cx + i * 0.5 * s, top - 3 - Math.sin(i / 5 * 3) * 2 * s, i % 2 ? A[3] : A[2]); set(cx + i * 0.5 * s, top - 2, A[1]); } break;
    case 'horns': for (const d of [-1, 1]) for (let i = 0; i < 6; i++) set(cx + d * (3 + i * 0.8 * s), top - 1 - i * 1.0 * s + (i > 3 ? i - 3 : 0) * 0.5, i < 3 ? tr[3] : tr[4]); break;
    case 'sunburst': for (let k = -3; k <= 3; k++) for (let i = 0; i < 3; i++) set(cx + k * (1.4 + i * 0.3) * s, top - 1 - i * 1.6 * s - Math.abs(k) * 0.2, i === 2 ? A[4] : A[3]); break;
    case 'crescent': for (let a = -1.3; a <= 1.3; a += 0.18) set(cx + Math.sin(a) * 4.2 * s, top - 3 - Math.cos(a) * 3 * s, A[4]); set(cx, top - 6 * s, '#ffffff'); break;
    case 'flame': for (let i = 0; i < 5; i++) for (let j = 0; j < 5 - i; j++) set(cx - 2 + i * 1 + (j % 2) * 0, top - 1 - j * 1.4 * s - (i === 2 ? 2 : 0), j < 2 ? '#ffd060' : j < 4 ? '#ff8a2e' : '#e0561e'); break;
    case 'gem': disc(C, cx, top - 3 * s, 2 * s, A); C.set(Math.round(cx) - 1, Math.round(top - 3.5 * s), '#ffffff'); break;
    case 'shards': for (const [dx, h] of [[-3, 3], [0, 5], [3, 3]]) for (let i = 0; i < h * s; i++) set(cx + dx * s + (dx === 0 ? 0 : dx > 0 ? i * 0.15 : -i * 0.15), top - 1 - i, i > h * s - 2 ? A[4] : ramp(D.T.base)[3 - (dx === 0 ? 0 : 1)]); break;
    case 'dragon': for (const d of [-1, 1]) { for (let i = 0; i < 7; i++) set(cx + d * (2.5 + i * 0.9 * s), top - 1 - i * 0.9 * s + (i > 4 ? (i - 4) * 1.2 : 0), i < 4 ? tr[3] : A[3]); } break;
    case 'wings': for (const d of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) set(cx + d * (3 + i * 1.1 * s), top - 1 - i * 0.7 * s - j * 0.9, j === 0 ? '#ffffff' : j === 1 ? A[4] : A[3]); break;
    case 'crown': for (let k = -3; k <= 3; k += 1.5) { for (let i = 0; i < 3; i++) set(cx + k * s, top - 1 - i, i === 2 ? A[4] : tr[3]); } for (let k = -3; k <= 3; k++) set(cx + k * s, top, tr[2]); break;
    case 'antenna': set(cx + 2, top - 5, A[4]); for (let i = 0; i < 5; i++) set(cx + 2, top - i, tr[3]); for (let i = 0; i < 4; i++) set(cx - 3 + (i % 2), top - 1 - i, tr[2]); set(cx - 3, top - 5, A[3]); break;
    case 'corona': for (let a = -1.4; a <= 1.4; a += 0.28) { const r = 4.6 * s; for (let i = 0; i < 2; i++) set(cx + Math.sin(a) * (r + i * 1.4), top - 2 - Math.cos(a) * (r * 0.8 + i * 1.2), i ? A[4] : A[3]); } break;
    case 'leaf': for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { set(cx + d * (2 + i * 1.2 * s), top - 1 - i * 1.1, i % 2 ? A[3] : '#7ad8a8'); set(cx + d * (2.6 + i * 1.2 * s), top - 2 - i * 1.1, A[2]); } break;
    case 'antlers': for (const d of [-1, 1]) { for (let i = 0; i < 6; i++) set(cx + d * (2.5 + i * 0.5), top - 1 - i * 1.2 * s, tr[3]); for (const [bx, by] of [[3, 3], [4, 5]]) for (let i = 0; i < 3; i++) set(cx + d * (bx + i * 0.9), top - by - i * 0.8, tr[2]); } break;
    default: break;
  }
}
const gemAt = (C, D, x, y, r = 1.6) => { const A = ramp(D.acc); disc(C, x, y, r, A); C.set(Math.round(x - 0.5), Math.round(y - 0.5), '#ffffff'); };

DRAW.cowl = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.5)); vol(C, union(ell(12, 11, 7, 8.5), tri(5, 18, 19, 18, 12, 3)), R, { metal: false }); vol(C, ell(12, 13, 4.2, 4.6), ramp('#1c1424'), { metal: false, k: 0.2 }); for (const [x, y] of [[10, 12], [14, 12]]) C.set(x, y, D.acc); vol(C, rectH(4, 17, 20, 21, 1.5), R, { metal: false }); C.set(12, 20, D.acc); crest(C, D, 12, 4, 0.9); };
DRAW.cap = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.3)); vol(C, ell(12, 12, 7.5, 6.5), R, { metal: false }); vol(C, rectH(3, 14, 21, 17, 1.2), ramp(D.T.leather), { metal: false }); vol(C, rectH(4, 12, 20, 14, 1), TRIM(D), { metal: true }); gemAt(C, D, 12, 13, 1.3); for (let i = 0; i < 5; i++) C.set(10 + i, 8 + (i % 2), tint('#ffffff', D.T.base, 0.4)); crest(C, D, 12, 6, 0.8); };
DRAW.helm = (C, D) => { const R = METAL(D); vol(C, union(ell(12, 11, 7.4, 8), rectH(5, 11, 19, 20, 1.6)), R, { k: 1.8 }); vol(C, rectH(11, 8, 13, 17, 0.8), TRIM(D)); vol(C, rectH(8, 13, 16, 16, 1), ramp('#1c1428'), { metal: false, k: 0.1 }); vol(C, rectH(4, 15, 8, 21, 1), TRIM(D)); vol(C, rectH(16, 15, 20, 21, 1), TRIM(D)); for (const [x, y] of [[6, 8], [18, 8]]) C.set(x, y, D.acc); crest(C, D, 12, 4, 1); };
DRAW.greathelm = (C, D) => { const R = METAL(D); vol(C, union(ell(12, 9, 8, 7.5), rectH(4, 9, 20, 22, 1.8)), R, { k: 1.9 }); vol(C, rectH(6, 11, 18, 13, 0.6), ramp('#100a18'), { metal: false, k: 0.1 }); for (let i = 0; i < 5; i++) C.set(8 + i * 2, 11, D.acc); vol(C, rectH(11, 5, 13, 22, 0.8), TRIM(D)); vol(C, rectH(7, 15, 17, 21, 1), TRIM(D)); for (let i = 0; i < 4; i++) C.set(9 + i * 2, 17 + (i % 2), '#100a18'); crest(C, D, 12, 3, 1.05); };

DRAW.robe = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.55)); vol(C, union(tri(4, 21, 20, 21, 12, 4), rectH(4, 5, 20, 12, 1.5)), R, { metal: false, k: 1.4 }); vol(C, rectH(10, 5, 14, 21, 0.8), TRIM(D)); vol(C, rectH(4, 12, 20, 14, 0.8), ramp(D.T.acc2), { metal: false }); gemAt(C, D, 12, 13, 1.5); for (let i = 0; i < 4; i++) C.set(7 + i * 3, 19 + (i % 2), TRIM(D)[3]); vol(C, ell(5, 7, 2.6, 3), TRIM(D)); vol(C, ell(19, 7, 2.6, 3), TRIM(D)); crest(C, D, 12, 6, 0.8); };
DRAW.coat = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.25)); vol(C, union(rectH(5, 4, 19, 21, 1.5), rectH(2, 5, 6, 14, 1.2), rectH(18, 5, 22, 14, 1.2)), R, { metal: false, k: 1.4 }); vol(C, rectH(11, 4, 13, 21, 0.6), ramp('#1c1410'), { metal: false, k: 0.1 }); vol(C, rectH(5, 14, 19, 16, 0.8), ramp(D.T.trim), { metal: true }); gemAt(C, D, 12, 15, 1.2); for (const y of [7, 10]) { C.set(10, y, TRIM(D)[3]); C.set(14, y, TRIM(D)[3]); } vol(C, tri(5, 4, 11, 4, 8, 10), TRIM(D)); vol(C, tri(13, 4, 19, 4, 16, 10), TRIM(D)); crest(C, D, 12, 3, 0.7); };
DRAW.mail = (C, D) => { const R = METAL(D); vol(C, union(rectH(5, 4, 19, 19, 1.4), rectH(2, 5, 6, 13, 1.2), rectH(18, 5, 22, 13, 1.2)), R, { k: 1.5 }); for (let y = 5; y < 19; y += 2) for (let x = 6 + (y % 4 ? 1 : 0); x < 19; x += 2) C.set(x, y, tint(D.T.base, '#ffffff', 0.35), true); vol(C, rectH(5, 16, 19, 19, 0.8), TRIM(D)); for (let x = 5; x < 19; x += 2) C.set(x, 20, D.T.acc2, true); vol(C, ell(5, 6, 3, 2.6), TRIM(D)); vol(C, ell(19, 6, 3, 2.6), TRIM(D)); gemAt(C, D, 12, 10, 1.4); crest(C, D, 12, 3, 0.8); };
DRAW.plate = (C, D) => { const R = METAL(D); vol(C, union(rectH(6, 4, 18, 20, 1.8), ell(12, 12, 7.5, 9)), R, { k: 1.9 }); vol(C, ell(4.5, 6, 3.8, 3.4), R, { k: 1.9 }); vol(C, ell(19.5, 6, 3.8, 3.4), R, { k: 1.9 }); vol(C, rectH(6, 12, 18, 13.6, 0.5), TRIM(D)); vol(C, rectH(6, 17, 18, 18.6, 0.5), TRIM(D)); vol(C, tri(12, 6, 16, 11, 8, 11), TRIM(D)); gemAt(C, D, 12, 9.5, 1.5); for (const x of [4, 20]) C.set(x, 4, D.acc); crest(C, D, 12, 3, 1); crest(C, D, 4.5, 3, 0.55); crest(C, D, 19.5, 3, 0.55); };

DRAW.wraps = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.45)); for (const cx of [8, 16]) { vol(C, rectH(cx - 3.2, 3, cx + 3.2, 21, 1.4), R, { metal: false }); for (let y = 6; y < 21; y += 3) for (let x = cx - 3; x < cx + 3; x++) C.set(x, y + ((x + cx) % 2), shade(tint(D.T.leather, D.T.base, 0.45), 0.7)); } vol(C, rectH(4, 3, 20, 6, 1), ramp(D.T.trim), { metal: true }); gemAt(C, D, 12, 4.5, 1.2); };
DRAW.leggings = (C, D) => { const R = ramp(tint(D.T.leather, D.T.base, 0.25)); for (const cx of [8, 16]) { vol(C, rectH(cx - 3.6, 3, cx + 3.6, 21, 1.4), R, { metal: false }); vol(C, ell(cx, 12, 3.2, 2.2), TRIM(D)); gemAt(C, D, cx, 12, 0.9); } vol(C, rectH(4, 3, 20, 6, 1), LEATHER(D), { metal: false }); vol(C, rectH(10.5, 3, 13.5, 6, 0.5), TRIM(D)); C.set(12, 4, D.acc); };
DRAW.chausses = (C, D) => { const R = METAL(D); for (const cx of [8, 16]) { vol(C, rectH(cx - 3.6, 3, cx + 3.6, 21, 1.4), R, { k: 1.5 }); for (let y = 5; y < 21; y += 2) for (let x = cx - 3; x < cx + 3; x += 2) C.set(x + (y % 4 ? 1 : 0), y, tint(D.T.base, '#ffffff', 0.35), true); vol(C, ell(cx, 12, 3.3, 2.4), TRIM(D)); } vol(C, rectH(4, 3, 20, 6, 1), TRIM(D)); gemAt(C, D, 12, 4.5, 1.2); };
DRAW.greaves = (C, D) => { const R = METAL(D); for (const cx of [8, 16]) { vol(C, rectH(cx - 3.6, 3, cx + 3.6, 21, 1.6), R, { k: 1.9 }); vol(C, ell(cx, 11, 3.8, 3), R, { k: 1.9 }); vol(C, rectH(cx - 3.2, 15, cx + 3.2, 16.4, 0.4), TRIM(D)); vol(C, rectH(cx - 0.8, 5, cx + 0.8, 20, 0.4), TRIM(D)); C.set(cx, 11, D.acc); } vol(C, rectH(4, 3, 20, 6, 1), TRIM(D)); gemAt(C, D, 12, 4.5, 1.3); crest(C, D, 8, 12, 0.3); crest(C, D, 16, 12, 0.3); };

const bootBase = (C, D, R, { cuff = true, toe = 0, metal = false } = {}) => { for (const [cx, face] of [[7, 1], [17, -1]]) { vol(C, union(rectH(cx - 3, 4, cx + 3, 17, 1.4), ell(cx + face * (-1 + toe), 18, 5.2 + toe, 3.2)), R, { metal, k: 1.6 }); if (cuff) vol(C, rectH(cx - 3.6, 3, cx + 3.6, 7, 0.9), TRIM(D)); vol(C, rectH(cx - 4, 19.6, cx + 5, 21.2, 0.4), ramp(D.T.acc2), { metal: false }); } };
DRAW.slippers = (C, D) => { bootBase(C, D, ramp(tint(D.T.leather, D.T.base, 0.55)), { cuff: false, toe: 1.8 }); for (const cx of [7, 17]) { gemAt(C, D, cx, 8, 1.1); C.set(cx, 4, D.acc); } crest(C, D, 7, 9, 0.5); crest(C, D, 17, 9, 0.5); };
DRAW.boots = (C, D) => { bootBase(C, D, ramp(tint(D.T.leather, D.T.base, 0.2)), { cuff: true }); for (const cx of [7, 17]) { for (const y of [9, 12]) C.set(cx, y, TRIM(D)[3]); C.set(cx, 5, D.acc); } crest(C, D, 7, 9, 0.5); crest(C, D, 17, 9, 0.5); };
DRAW.warboots = (C, D) => { bootBase(C, D, METAL(D), { cuff: true, metal: true }); for (const cx of [7, 17]) { for (let y = 8; y < 17; y += 2) for (let x = cx - 2; x < cx + 3; x += 2) C.set(x + (y % 4 ? 1 : 0), y, tint(D.T.base, '#ffffff', 0.35), true); C.set(cx, 5, D.acc); } crest(C, D, 7, 9, 0.5); crest(C, D, 17, 9, 0.5); };
DRAW.sabatons = (C, D) => { bootBase(C, D, METAL(D), { cuff: true, toe: 1.2, metal: true }); for (const cx of [7, 17]) { vol(C, rectH(cx - 3, 12, cx + 3, 13.4, 0.4), TRIM(D)); vol(C, rectH(cx - 3, 15, cx + 3, 16.4, 0.4), TRIM(D)); C.set(cx, 5, D.acc); C.set(cx + (cx < 12 ? -4 : 4), 18, D.acc); } crest(C, D, 7, 9, 0.5); crest(C, D, 17, 9, 0.5); };

const band = (C, D, R) => { vol(C, (x, y) => { const d = ((x - 12) / 8.2) ** 2 + ((y - 14) / 7.2) ** 2; return d > 1 || d < 0.52 ? 0 : 1 - Math.abs(d - 0.76) * 3; }, R, { k: 1.8 }); };
DRAW.signet = (C, D) => { band(C, D, TRIM(D)); vol(C, rectH(7, 3, 17, 10, 1.4), METAL(D), { k: 1.6 }); const m = D.T.motif; for (let i = 0; i < 4; i++) C.set(9 + i * 2, 6 + (i % 2), D.acc); C.set(12, 4, '#ffffff'); engrave(C, D); };
DRAW.wardring = (C, D) => { band(C, D, METAL(D)); for (const [x, y] of [[12, 5], [7, 8], [17, 8]]) { vol(C, tri(x - 2, y + 2, x + 2, y + 2, x, y - 2), TRIM(D)); } gemAt(C, D, 12, 8, 1.8); };
DRAW.sagering = (C, D) => { band(C, D, TRIM(D)); gemAt(C, D, 12, 6, 2.8); for (const [x, y] of [[6, 3], [18, 3], [12, 1], [4, 7], [20, 7]]) C.set(x, y, D.acc); };
DRAW.galering = (C, D) => { band(C, D, METAL(D)); for (const d of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) C.set(Math.round(12 + d * (3 + i * 1.6)), 8 - i - j * 1, j ? ramp(D.acc)[4] : ramp(D.acc)[2]); gemAt(C, D, 12, 8, 1.7); };
DRAW.locket = (C, D) => { for (let a = 0.4; a < 2.75; a += 0.16) C.set(Math.round(12 + Math.cos(a) * 9), Math.round(2 + Math.sin(a) * 9), TRIM(D)[3]); vol(C, ell(12, 15, 6, 7.2), TRIM(D), { k: 1.8 }); vol(C, ell(12, 15, 4.2, 5.4), METAL(D), { k: 1.4 }); gemAt(C, D, 12, 15, 2.4); C.set(12, 8, TRIM(D)[4]); C.set(11, 9, TRIM(D)[2]); for (const [x, y] of [[7, 12], [17, 12], [7, 18], [17, 18]]) C.set(x, y, D.acc); };
DRAW.band = (C, D) => { vol(C, (x, y) => { const d = ((x - 12) / 9.5) ** 2 + ((y - 13) / 6) ** 2; return d > 1 || d < 0.45 ? 0 : 1 - Math.abs(d - 0.72) * 2.4; }, METAL(D), { k: 1.8 }); gemAt(C, D, 12, 8, 2); for (const x of [5, 8, 16, 19]) C.set(x, 11 + Math.abs(x - 12) / 4, D.acc); engrave(C, D); };
DRAW.forgecharm = (C, D) => { C.set(12, 1, TRIM(D)[3]); C.set(12, 2, TRIM(D)[3]); ribbon(C, [[12, 3], [12, 11]], [1.0, 1.0], LEATHER(D), { metal: false }); vol(C, rectH(5, 10, 19, 15, 1.2), METAL(D), { k: 1.7 }); vol(C, rectH(8, 15, 16, 20, 1), ramp(D.T.acc2), { k: 1.2 }); vol(C, rectH(7, 6, 17, 10, 1), TRIM(D)); for (let i = 0; i < 4; i++) C.set(9 + i * 2, 4 + (i % 2) * 1, ramp('#ff8a2e')[3 - (i % 2)]); gemAt(C, D, 12, 12, 1.6); };

export function gearPaint(p, D) { const C = new Canvas(p); (DRAW[D.arch] ?? DRAW.signet)(C, D); if (!['signet', 'band'].includes(D.arch)) engrave(C, D); return C; }
export function gearArt(id) { const D = designOf(id); return sprite(24, 24, (p) => { if (D.slot === 'weapon') weaponIconPaint(p, D); else gearPaint(p, D); }); }

// ── worn on the body (the 16x26 person, see sprites.js person()) ───────────────
// Each piece is built from its own design: archetype silhouette, the tier's material, motif accent and crest. `W` = { p } a pen in body coordinates.
const adapter = (p) => ({ set: (x, y, c) => p.p(x, y, c), p });
const rr = (p, x, y, w, h, c) => p.r(x, y, w, h, c);
function motifSpark(p, D, x, y, w, h) {                                    // a few pixels of the tier's motif on a worn surface
  const a = D.acc, T = D.T, s = D.seed, at = (dx, dy, c) => p.p(x + dx, y + dy, c);
  switch (T.motif) {
    case 'cracks': at(1, 0, a); at(1, 1, a); at(2, 2, a); at(2, 3, '#ffe0a0'); if (w > 4) { at(5, 1, a); at(5, 2, a); } break;
    case 'runes': at(1, 1, a); at(2, 1, a); at(2, 2, a); if (w > 4) { at(5, 1, a); at(5, 3, a); at(6, 3, a); } break;
    case 'facets': at(0, 1, a); at(1, 2, a); at(2, 3, '#ffffff'); if (w > 4) at(5, 1, a); break;
    case 'scales': for (let i = 0; i < Math.min(w, 6); i += 2) at(i, 1 + (i % 4 ? 1 : 0), shade(T.base, 0.7)); break;
    case 'glitch': at(0, 1, a); at(1, 1, a); at(3, 2, a); if (w > 4) at(5, 0, '#ffffff'); break;
    case 'stars': at(1, 0, '#ffffff'); at(3, 2, a); if (w > 4) at(5, 1, '#ffffff'); break;
    case 'rays': case 'sunburst': at(Math.floor(w / 2), 0, a); at(Math.floor(w / 2) - 1, 1, a); at(Math.floor(w / 2) + 1, 1, a); break;
    case 'filigree': for (let i = 0; i < w; i += 2) at(i, 0, a); break;
    case 'leaf': at(1, 1, a); at(2, 0, a); at(3, 2, shade(a, 0.7)); break;
    case 'strata': for (let i = 0; i < w; i += 3) at(i, 1, a); break;
    case 'wisp': at(1, 1, a); at(2, 2, T.acc2); break;
    case 'crescent': at(1, 1, a); at(2, 0, a); at(2, 2, a); break;
    default: break;
  }
}
const lit = (c) => tint(c, '#ffffff', 0.32), dim = (c) => shade(c, 0.66);
export function wornHead(p, D, hx, oy, side, back, skin) {
  const R = ramp(D.T.base), L = ramp(tint(D.T.leather, D.T.base, 0.45)), A = D.arch, A2 = ramp(D.acc), C = adapter(p);
  const metal = A === 'helm' || A === 'greathelm', col = metal ? R : L, top = oy - 2;
  if (A === 'cowl') { rr(p, hx - 1, top, 10, 5, col[2]); rr(p, hx, top - 1, 8, 1, col[3]); rr(p, hx - 1, oy + 3, 2, 6, col[2]); rr(p, hx + 7, oy + 3, 2, 6, col[1]); rr(p, hx, top, 8, 1, col[4]); if (!back) { rr(p, hx + 1, oy + 3, 6, 5, skin); rr(p, hx + 1, oy + 3, 6, 1, col[0]); p.p(hx + 3, oy + 2, D.acc); } else rr(p, hx, oy + 3, 8, 6, col[1]); }
  else if (A === 'cap') { rr(p, hx, top, 8, 4, col[2]); rr(p, hx, top, 8, 1, col[4]); rr(p, hx - 1, oy + 1, 10, 2, ramp(D.T.leather)[2]); rr(p, hx - 1, oy + 1, 10, 1, ramp(D.T.leather)[3]); rr(p, hx, oy, 8, 1, TRIM(D)[3]); if (!back) p.p(hx + 4, oy, D.acc); }
  else if (A === 'helm') { rr(p, hx - 1, top, 10, 5, R[2]); rr(p, hx, top - 1, 8, 1, R[3]); rr(p, hx, top, 8, 1, R[4]); rr(p, hx - 1, oy + 3, 2, 5, R[1]); rr(p, hx + 7, oy + 3, 2, 5, R[0]); rr(p, hx, oy + 2, 8, 1, TRIM(D)[3]); if (!back) { rr(p, hx + 3, oy + 2, 2, 5, R[3]); p.p(hx + 1, oy + 3, '#1c1428'); } else rr(p, hx, oy + 3, 8, 5, R[1]); }
  else { rr(p, hx - 1, top, 10, 11, R[2]); rr(p, hx - 1, top, 10, 1, R[4]); rr(p, hx - 1, top, 1, 11, R[3]); rr(p, hx + 8, top, 1, 11, R[0]); rr(p, hx, oy + 8, 8, 1, R[0]); rr(p, hx - 1, oy + 2, 10, 1, TRIM(D)[3]); if (!back) { rr(p, hx + 1, oy + 3, 6, 1, '#100a18'); p.p(hx + 2, oy + 3, D.acc); p.p(hx + 5, oy + 3, D.acc); for (const x of [hx + 2, hx + 4, hx + 6]) p.p(x, oy + 5, '#100a18'); rr(p, hx + 3, top, 2, 11, TRIM(D)[2]); } else rr(p, hx, oy + 3, 8, 6, R[1]); }
  crest(C, D, hx + 4, top, 0.8);
  if (metal) motifSpark(p, D, hx, top + 1, 8, 3);
  void A2;
}
export function wornChest(p, D, tx, tw, oy, side, back, main) {
  const R = ramp(D.T.base), L = ramp(tint(D.T.leather, D.T.base, D.arch === 'robe' ? 0.55 : 0.25)), A = D.arch, C = adapter(p), y0 = oy + 8, y1 = oy + 16;
  if (A === 'robe') { rr(p, tx, y0, tw, 9, L[2]); rr(p, tx, y0, tw, 1, L[4]); rr(p, tx - 1, oy + 16, tw + 2, 5, L[2]); rr(p, tx - 1, oy + 20, tw + 2, 1, L[0]); rr(p, tx - 1, oy + 16, tw + 2, 1, TRIM(D)[3]); rr(p, tx, oy + 12, tw, 1, ramp(D.T.acc2)[2]); if (!side && !back) { rr(p, tx + 3, y0, 2, 12, TRIM(D)[2]); p.p(tx + 3, oy + 12, D.acc); } p.p(tx - 1, y0 + 1, TRIM(D)[3]); p.p(tx + tw, y0 + 1, TRIM(D)[3]); }
  else if (A === 'coat') { rr(p, tx, y0, tw, 8, L[2]); rr(p, tx, y0, tw, 1, L[4]); rr(p, tx, oy + 14, tw, 1, TRIM(D)[2]); if (!side && !back) { rr(p, tx + 3, y0, 2, 7, ramp('#1c1410')[1]); for (const y of [oy + 10, oy + 12]) { p.p(tx + 2, y, TRIM(D)[3]); p.p(tx + 5, y, TRIM(D)[3]); } rr(p, tx, y0, 3, 2, TRIM(D)[3]); rr(p, tx + 5, y0, 3, 2, TRIM(D)[2]); p.p(tx + 3, oy + 14, D.acc); } }
  else if (A === 'mail') { rr(p, tx, y0, tw, 8, R[2]); rr(p, tx, y0, tw, 1, R[4]); for (let y = y0 + 1; y < y1 - 1; y += 2) for (let x = tx + (y % 4 ? 1 : 0); x < tx + tw; x += 2) p.p(x, y, R[3]); rr(p, tx, y1 - 1, tw, 1, TRIM(D)[2]); for (let x = tx; x < tx + tw; x += 2) p.p(x, y1, R[1]); rr(p, tx - 1, y0, 2, 2, TRIM(D)[3]); rr(p, tx + tw - 1, y0, 2, 2, TRIM(D)[2]); if (!side && !back) p.p(tx + 3, oy + 11, D.acc); }
  else { rr(p, tx, y0, tw, 8, R[2]); rr(p, tx, y0, tw, 2, R[4]); rr(p, tx, y0 + 2, 1, 6, R[3]); rr(p, tx + tw - 1, y0 + 2, 1, 6, R[0]); rr(p, tx, oy + 12, tw, 1, TRIM(D)[2]); rr(p, tx, oy + 15, tw, 1, TRIM(D)[2]); if (!side && !back) { rr(p, tx + 2, oy + 10, 4, 3, R[3]); rr(p, tx + 3, oy + 11, 2, 1, D.acc); } rr(p, tx - 2, y0, 3, 3, R[3]); rr(p, tx + tw - 1, y0, 3, 3, R[1]); rr(p, tx - 2, y0, 3, 1, R[4]); crest(C, D, tx - 1, y0 - 1, 0.28); crest(C, D, tx + tw, y0 - 1, 0.28); }
  if (!back) motifSpark(p, D, tx + 1, y0 + 2, tw - 2, 4); else motifSpark(p, D, tx + 1, y0 + 3, tw - 2, 4);
}
export function legColors(D) {                                                                 // [pants, highlight, knee/accent]
  const metal = D.arch === 'chausses' || D.arch === 'greaves', R = metal ? ramp(D.T.base) : ramp(tint(D.T.leather, D.T.base, D.arch === 'wraps' ? 0.45 : 0.25));
  return { c: R[2], hi: R[4], lo: R[0], trim: TRIM(D)[3], acc: D.acc, kind: D.arch };
}
export function bootColors(D) { const metal = D.arch === 'warboots' || D.arch === 'sabatons', R = metal ? ramp(D.T.base) : ramp(tint(D.T.leather, D.T.base, D.arch === 'slippers' ? 0.55 : 0.2)); return { c: R[2], hi: R[4], lo: R[0], trim: TRIM(D)[3], acc: D.acc, kind: D.arch, crest: D.T.crest }; }
export function wornLegs(p, D, x, y0, len) { const k = legColors(D); p.r(x, y0, 3, len, k.c); p.r(x, y0, 1, len, k.hi); p.r(x + 2, y0, 1, len, k.lo); if (k.kind === 'wraps') for (let y = y0 + 1; y < y0 + len; y += 2) p.p(x + 1, y, k.lo); else if (k.kind === 'leggings') { p.p(x + 1, y0 + Math.floor(len / 2), k.trim); } else if (k.kind === 'chausses') { for (let y = y0; y < y0 + len; y += 2) p.p(x + 1, y, k.hi); } else { p.r(x, y0 + Math.floor(len / 2), 3, 1, k.trim); p.p(x + 1, y0 + 1, k.acc); } }
export function wornBoot(p, D, x, y, dirSide, front) { const k = bootColors(D); p.r(x, y, 3, 2, k.c); p.r(x, y, 3, 1, k.hi); if (k.kind === 'slippers') p.p(x + (dirSide ? 3 : (front ? 0 : 3)), y + 1, k.c); else if (k.kind === 'boots') p.r(x, y - 1, 3, 1, k.trim); else if (k.kind === 'warboots') { p.p(x, y, k.trim); p.p(x + 2, y, k.trim); p.r(x, y - 1, 3, 1, k.hi); } else { p.r(x, y - 1, 3, 1, k.trim); p.p(x + 1, y - 1, k.acc); p.p(x + (dirSide ? 3 : 2), y + 1, k.hi); } if (k.crest === 'wings') { p.p(x - 1, y - 1, '#ffffff'); p.p(x + 3, y - 1, '#ffffff'); } else if (k.crest === 'flame') { p.p(x + 1, y - 2, '#ff8a2e'); p.p(x + 1, y - 3, '#ffd060'); } else if (k.crest === 'gem' || k.crest === 'corona') p.p(x + 1, y - 1, k.acc); }

// the weapon in hand, drawn upright from the hand at (wx, wy) with its tip pointing up
// `view` is the way the wearer faces: 's' in profile (the weapon seen from the side), 'f' facing you, 'b' facing away. Most weapons look the same from every side; the bow and the pistol do not.
export function wornWeapon(p, D, wx, wy, view = 's') {
  const R = ramp(D.T.base), G = TRIM(D), Lh = ramp(D.T.leather), A = D.arch, a = D.acc, AR = ramp(a), st = D.rank % 5;
  wx -= 1;                                                                                         // the weapon is two pixels wide: lit left, shaded right
  const blade = (len, w = 2) => { for (let i = 0; i < len; i++) { const y = wy - 3 - i, tw = i > len - 3 ? 1 : w; p.r(wx, y, 1, 1, i % 3 === 1 ? R[4] : R[3]); if (tw > 1) p.r(wx + 1, y, 1, 1, R[1]); } p.p(wx, wy - 3 - len, '#ffffff'); p.p(wx + 1, wy - 4 - len, a); };
  const grip = () => { p.r(wx, wy - 2, 2, 3, Lh[2]); p.p(wx, wy - 2, Lh[3]); p.p(wx + 1, wy + 1, G[3]); p.p(wx, wy + 1, G[2]); };
  switch (A) {
    case 'sword': blade(9 + (D.rank % 3), st === 1 ? 2 : 2); p.r(wx - 1, wy - 3, 4, 1, G[3]); if (D.seed % 2) { p.p(wx - 1, wy - 4, G[3]); p.p(wx + 2, wy - 4, G[3]); } grip(); p.p(wx, wy - 6, a); p.p(wx + 1, wy - 8, a); break;
    case 'rapier': blade(11, 1); p.r(wx - 1, wy - 3, 4, 1, G[3]); p.p(wx - 1, wy - 2, G[2]); p.p(wx + 2, wy - 2, G[1]); grip(); p.p(wx, wy - 9, a); break;
    case 'spear': p.r(wx, wy - 15, 1, 19, Lh[2]); p.r(wx, wy - 15, 1, 1, Lh[3]); p.r(wx, wy - 19, 2, 4, R[3]); p.r(wx, wy - 19, 1, 4, R[4]); p.p(wx - 1, wy - 16, R[3]); p.p(wx + 2, wy - 16, R[1]); p.p(wx, wy - 20, '#ffffff'); p.p(wx + 1, wy - 14, a); p.p(wx - 1, wy - 14, a); break;
    case 'mace': p.r(wx, wy - 7, 1, 10, Lh[2]); p.r(wx - 1, wy - 12, 4, 5, R[3]); p.r(wx - 1, wy - 12, 4, 1, R[4]); p.r(wx + 2, wy - 11, 1, 4, R[1]); p.p(wx - 2, wy - 10, G[3]); p.p(wx + 3, wy - 10, G[3]); p.p(wx, wy - 13, G[3]); p.p(wx + 1, wy - 10, a); break;
    case 'hammer': p.r(wx, wy - 7, 1, 10, Lh[2]); p.r(wx - 2, wy - 12, 6, 5, R[3]); p.r(wx - 2, wy - 12, 6, 1, R[4]); p.r(wx + 3, wy - 11, 1, 4, R[1]); p.p(wx, wy - 10, a); p.p(wx + 1, wy - 10, a); break;
    case 'staff': p.r(wx, wy - 12, 1, 16, Lh[2]); p.r(wx - 1, wy - 16, 4, 4, AR[2]); p.r(wx, wy - 17, 2, 1, AR[3]); p.p(wx - 1, wy - 16, '#ffffff'); p.p(wx, wy - 15, AR[4]); p.p(wx - 2, wy - 13, G[3]); p.p(wx + 3, wy - 13, G[3]); p.p(wx + 3, wy - 18, a); p.p(wx - 2, wy - 18, a); break;
    case 'wand': p.r(wx, wy - 5, 1, 8, Lh[2]); p.r(wx - 1, wy - 8, 3, 3, AR[3]); p.p(wx, wy - 9, '#ffffff'); p.p(wx - 1, wy - 8, '#ffffff'); p.p(wx + 2, wy - 10, a); break;
    case 'bow': {   // held with the string toward the archer and the curve of the limbs pointing the way they face (outward when seen from the front or the back); the grip is the middle of the limb, in the hand
      const amp = view === 's' ? 3 : 1, dir = view === 'b' ? -1 : 1, base = wx - dir * amp, wood = ramp(tintHex('#8a5a32', D.T.base, 0.4));
      for (let i = 0; i < 14; i++) { const y = wy - 12 + i, x = base + dir * Math.round(Math.sin((i / 13) * Math.PI) * amp); p.p(x, y, i < 2 || i > 11 ? G[3] : wood[i % 3 ? 2 : 3]); p.p(x - dir, y, wood[1]); }
      for (let i = 0; i < 13; i++) p.p(base, wy - 11 + i, '#ece4d0'); p.p(wx, wy - 5, a); break; }
    case 'pistol':
      if (view === 's') { p.r(wx - 1, wy - 3, 5, 3, R[2]); p.r(wx - 1, wy - 3, 5, 1, R[4]); p.r(wx - 1, wy - 1, 2, 4, Lh[2]); p.p(wx + 3, wy - 3, a); p.p(wx + 4, wy - 3, '#1c1410'); p.p(wx + 1, wy - 2, a); }
      else {   // pointing at you ('f': you see the muzzle) or away from you ('b': you see the back of the gun, its hammer and rear sight)
        p.r(wx - 1, wy - 4, 3, 3, R[2]); p.r(wx - 1, wy - 4, 3, 1, R[4]); p.r(wx - 1, wy - 2, 3, 1, R[1]); p.r(wx, wy - 1, 2, 4, Lh[2]); p.p(wx, wy, Lh[3]);
        if (view === 'f') { p.p(wx, wy - 3, '#1c1410'); p.p(wx, wy - 5, a); p.p(wx - 1, wy - 3, R[0]); p.p(wx + 1, wy - 3, R[0]); } else { p.p(wx, wy - 3, R[0]); p.p(wx, wy - 5, G[3]); p.p(wx + 1, wy - 4, a); }
      } break;
    default: break;
  }
}
// per-item visual effects used by the renderer: glow colour, trail colour and the particle style
export function fxOf(D) { return { col: D.acc, base: D.T.base, particle: D.T.particle, rank: D.rank, ux: D.ux }; }

// the colour of the body under a worn piece: cloth/leather for robes and coats, the metal itself for mail and plate
export function bodyColor(D) { return D.arch === 'robe' ? tint(D.T.leather, D.T.base, 0.55) : D.arch === 'coat' ? tint(D.T.leather, D.T.base, 0.25) : D.T.base; }

// colours for the swung weapon (see fx.js drawSwing) and the particle effects around a wearer (see worldview.js)
export function swingColors(D) { const R = ramp(D.T.base), G = TRIM(D), Lh = ramp(D.T.leather); return { blade: R[3], hi: R[4], edge: R[1], guard: G[3], haft: Lh[2], haftHi: Lh[3], head: R[2], headHi: R[4], orb: D.acc, acc: D.acc, rank: D.rank, particle: D.T.particle, arch: D.arch }; }
