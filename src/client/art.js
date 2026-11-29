// SHADED PIXEL ART TOOLKIT + the redrawn props and resource nodes. Everything is built from lit volumes - spheres, cylinders and blocks with light from the
// north-west - painted in five tones dithered between neighbours (as the mountains are), with metal bands, rivets, wood grain, moss and glints added on top.
// The sprite() outline then adds the coloured rim and bevel, so props and creatures all share one lighting and one edge style.
import { sprite, hash, shade, tint, hex } from './px.js';
const darkHex = (h, k) => '#' + hex(h).map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LV = (() => { const l = [-0.55, -0.75, 0.42], n = Math.hypot(...l); return l.map((c) => c / n); })();
export const ramp = (c) => [shade(c, 0.46), shade(c, 0.7), c, tint(c, '#ffffff', 0.24), tint(c, '#ffffff', 0.55)];
const pick = (R, t, x, y) => R[Math.max(0, Math.min(4, Math.round(t * 4 + (BAY[(x & 3) + (y & 3) * 4] / 16 - 0.5) * 0.5)))];
export const WOOD = ramp('#8a5a32'), IRON = ramp('#7b858f'), STONE = ramp('#8f8b86'), GOLD = ramp('#e2b84e'), BRICK = ramp('#9a5a44'), LEAF = ramp('#4a9a44'), STRAW = ramp('#d6b455'), CLOTH = ramp('#c9bfa8');

export function ball(p, cx, cy, rx, ry, R) {                    // a lit ellipsoid
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d2 = dx * dx + dy * dy; if (d2 > 1) continue;
    const lit = dx * LV[0] + dy * LV[1] + Math.sqrt(1 - d2) * LV[2]; p.p(x, y, pick(R, (lit + 0.35) / 1.3, x, y));
  }
}
export function cyl(p, x0, y0, w, h, R, cap = true) {           // an upright cylinder, lit from the left, with an optional lit elliptical top
  for (let i = 0; i < w; i++) { const u = ((i + 0.5) / w) * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - u * u)), t = (u * LV[0] + nz * LV[2] + 0.25) / 1.1; for (let y = y0; y < y0 + h; y++) p.p(x0 + i, y, pick(R, t - ((y - y0) / h) * 0.1, x0 + i, y)); }
  if (cap) { const cx = x0 + w / 2, ry = Math.max(1.5, w / 4); for (let y = Math.floor(y0 - ry); y <= y0 + ry; y++) for (let x = x0; x < x0 + w; x++) { const dx = (x + 0.5 - cx) / (w / 2), dy = (y + 0.5 - y0) / ry; if (dx * dx + dy * dy <= 1) p.p(x, y, pick(R, 0.82 - (dx * 0.1 + dy * 0.15), x, y)); } }
}
export function slab(p, x, y, w, h, R, top = 2) {              // a block seen from slightly above: lit left edge, shaded right edge, lit top face
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let t = 0.5 - (j / h) * 0.2; if (i === 0) t += 0.28; else if (i === w - 1) t -= 0.3; else if (i === 1) t += 0.08; p.p(x + i, y + j, pick(R, t, x + i, y + j)); }
  for (let j = 1; j <= top; j++) for (let i = 0; i < w; i++) p.p(x + i, y - j, pick(R, 0.86 + (i === 0 ? 0.1 : 0) - (i === w - 1 ? 0.12 : 0), x + i, y - j));
}
export function hcyl(p, x0, y0, w, h, R, half = false) {        // a cylinder lying along x (a lid, a log): lit along the top
  for (let j = 0; j < h; j++) { const v = half ? -1 + ((j + 0.5) / h) : ((j + 0.5) / h) * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - v * v)), t = (v * LV[1] + nz * LV[2] + 0.3) / 1.2; for (let i = 0; i < w; i++) p.p(x0 + i, y0 + j, pick(R, t + (i === 0 ? 0.08 : i === w - 1 ? -0.12 : 0), x0 + i, y0 + j)); }
}
const planks = (p, x, y, w, h, R, v = 0) => { for (let i = 3 + (v % 2); i < w - 1; i += 4) for (let j = 1; j < h - 1; j++) if (hash(i, j, v) < 0.85) p.p(x + i, y + j, R[1]); for (let k = 0; k < Math.max(1, Math.floor(w * h / 18)); k++) p.p(x + 1 + Math.floor(hash(k, v, 3) * (w - 2)), y + 1 + Math.floor(hash(k, v, 4) * (h - 2)), R[4]); };
const rivet = (p, x, y, R = IRON) => { p.p(x, y, R[4]); p.p(x + 1, y + 1, R[0]); };

export const NEW_PROPS = {
  chest: (open = 0) => sprite(18, 17, (p) => {
    slab(p, 1, 8, 16, 8, WOOD, 0); planks(p, 1, 8, 16, 8, WOOD, 3);
    if (!open) { hcyl(p, 1, 2, 16, 7, WOOD, true); for (let i = 2; i < 15; i += 4) for (let j = 3; j < 8; j++) p.p(1 + i, j, WOOD[1]); }
    else { slab(p, 2, 1, 14, 5, shadeRamp(WOOD), 0); p.r(3, 2, 12, 3, WOOD[0]); p.r(2, 6, 14, 3, '#1c1410'); for (let i = 0; i < 9; i++) p.p(3 + i + (i % 3), 7 - (i % 2), i % 4 === 0 ? GOLD[4] : GOLD[2]); }
    for (const x of [4, 12]) { p.r(x, open ? 1 : 3, 2, open ? 5 : 6, IRON[2]); p.r(x, 9, 2, 7, IRON[2]); p.p(x, 9, IRON[4]); rivet(p, x, 11); rivet(p, x, 14); }
    p.r(1, 8, 16, 1, IRON[1]); p.p(1, 8, IRON[4]);
    if (!open) { p.r(7, 7, 4, 5, GOLD[2]); p.r(7, 7, 4, 1, GOLD[4]); p.p(7, 8, GOLD[3]); p.r(7, 11, 4, 1, GOLD[0]); p.p(8, 9, '#1c1410'); p.p(8, 10, '#1c1410'); p.p(10, 7, GOLD[4]); }
    else { p.r(7, 8, 4, 2, GOLD[2]); p.p(8, 8, GOLD[4]); }
    p.p(1, 15, IRON[3]); p.p(16, 15, IRON[0]);
  }),
  waystone: (f = 0) => sprite(18, 32, (p) => {
    slab(p, 1, 26, 16, 5, STONE, 1); slab(p, 3, 22, 12, 4, STONE, 1);
    for (let y = 4; y < 22; y++) { const half = 5 - (y < 8 ? (8 - y) * 0.5 : 0), x0 = Math.round(9 - half), x1 = Math.round(9 + half); for (let x = x0; x < x1; x++) { const u = (x - x0) / (x1 - x0 - 1 || 1); p.p(x, y, pick(STONE, u < 0.34 ? 0.78 : u < 0.72 ? 0.52 : 0.28, x, y)); } }
    for (let y = 1; y < 5; y++) { const half = 1 + (y - 1) * 1.2, x0 = Math.round(9 - half), x1 = Math.round(9 + half); for (let x = x0; x < x1; x++) p.p(x, y, x < 9 ? STONE[4 - (y > 2 ? 1 : 0)] : STONE[2]); }
    for (let k = 0; k < 14; k++) p.p(5 + Math.floor(hash(k, 1, 7) * 8), 6 + Math.floor(hash(k, 2, 7) * 15), hash(k, 3, 7) < 0.5 ? STONE[1] : STONE[4]);
    for (const [x, y] of [[4, 25], [5, 25], [4, 24], [14, 26], [13, 26], [6, 29]]) p.p(x, y, hash(x, y, 2) < 0.5 ? '#4f7a3a' : '#628f45');                           // moss
    const g = f ? '#9ad8ff' : '#5aa0e0', g2 = f ? '#e0f6ff' : '#9ad0ff';                                                                                              // the glowing rune
    p.r(8, 9, 2, 8, g); p.r(6, 12, 6, 1, g); p.r(7, 10, 4, 1, g); p.r(7, 15, 4, 1, g); p.p(8, 9, g2); p.p(8, 16, g2); p.p(6, 12, g2); p.p(11, 12, g2);
    if (f) for (const [x, y] of [[7, 8], [10, 8], [5, 12], [12, 12], [7, 17], [10, 17]]) p.p(x, y, '#5aa0e0');
  }),
  campfire: (f = 0) => sprite(20, 22, (p) => {
    p.r(3, 18, 14, 3, '#2a2220'); p.r(5, 17, 10, 1, '#3a302a');
    for (const [x, y] of [[2, 18], [4, 20], [8, 21], [13, 21], [16, 19], [17, 17]]) ball(p, x + 1, y, 2.2, 1.8, STONE);
    hcyl(p, 4, 15, 12, 3, WOOD); hcyl(p, 5, 13, 11, 3, shadeRamp(WOOD)); p.p(4, 16, WOOD[4]); p.p(15, 14, '#1c1410'); p.p(5, 14, '#1c1410');
    const fl = [[[10, 4, 4], [6, 9, 3], [14, 8, 3]], [[10, 3, 4], [7, 8, 3], [13, 9, 3]], [[10, 5, 4], [6, 8, 3], [14, 7, 3]]][f % 3];
    for (const [cx, top, w] of fl) for (let y = top; y < 15; y++) { const k = (y - top) / (15 - top), half = Math.max(0, Math.round(w * Math.sin(Math.min(1, (y - top + 1) / (15 - top) * 1.2) * 1.5) * (1 - k * 0.2))); for (let x = cx - half; x <= cx + half; x++) { const d = Math.abs(x - cx) / (half || 1); p.p(x, y, d < 0.35 && k > 0.35 ? '#fff0a0' : d < 0.7 && k > 0.2 ? '#ffb02e' : k < 0.3 && d > 0.5 ? '#e0561e' : '#ff7a24'); } }
    for (const [x, y] of [[8, 2 + (f % 2)], [14, 4 - (f % 2)], [5, 6]]) p.p(x, y, '#ffd060');
  }),
  anvil: () => sprite(20, 18, (p) => {
    cyl(p, 5, 11, 10, 7, WOOD, true);
    slab(p, 6, 8, 8, 3, IRON, 0); slab(p, 7, 5, 6, 4, IRON, 0);
    for (let y = 2; y < 6; y++) for (let x = 2; x < 18; x++) { const horn = x > 14 && y < 4 + (x - 14) * 0.25 + 1; if (x >= 15 && !(y >= 3 && y <= 5 - Math.floor((x - 15) / 1.5))) continue; const t = y === 2 ? 0.95 : y === 3 ? 0.62 : 0.4; p.p(x, y, pick(IRON, t - (x > 14 ? 0.08 : 0), x, y)); void horn; }
    p.r(2, 2, 12, 1, IRON[4]); p.p(2, 3, IRON[3]); for (let k = 0; k < 6; k++) p.p(3 + Math.floor(hash(k, 1, 5) * 10), 3 + Math.floor(hash(k, 2, 5) * 2), IRON[1]);
    p.r(3, 3, 1, 2, IRON[0]); p.p(16, 4, IRON[3]); p.r(7, 9, 6, 1, IRON[1]);
  }),
  furnace: (f = 0) => sprite(20, 26, (p) => {
    slab(p, 8, 2, 8, 9, BRICK, 1); slab(p, 1, 9, 18, 16, BRICK, 2);
    for (let j = 0; j < 8; j++) { const y = 10 + j * 2; p.r(1, y, 18, 1, BRICK[0]); for (let i = ((j % 2) * 3) + 2; i < 18; i += 6) p.r(i, y + 1, 1, 1, BRICK[0]); }
    for (let k = 0; k < 14; k++) p.p(2 + Math.floor(hash(k, 1, 9) * 16), 10 + Math.floor(hash(k, 2, 9) * 14), hash(k, 5, 9) < 0.5 ? BRICK[3] : BRICK[1]);
    for (let y = 15; y < 25; y++) { const half = y < 17 ? 3 + (y - 15) : 5; for (let x = 10 - half; x < 10 + half; x++) { const k = (y - 15) / 10, hot = Math.abs(x - 10) / half; p.p(x, y, k > 0.55 && hot < 0.6 ? '#ffcf4a' : k > 0.2 ? '#e0561e' : '#7a2a14'); } }
    const fl = [[[7, 5], [10, 7], [13, 5]], [[7, 6], [10, 5], [13, 6]], [[7, 4], [10, 6], [13, 7]]][f % 3]; for (const [x, h] of fl) { p.r(x - 1, 24 - h, 2, h, '#ffb02e'); p.r(x - 1, 24 - h + 1, 2, h - 2, '#fff0a0'); }
    p.r(5, 14, 10, 1, '#1c1410'); p.r(6, 13, 8, 1, '#3a2a20'); for (let i = 0; i < 3; i++) p.p(9 + i, 1 - (f % 2), '#8a8590');
  }),
  cauldron: (f = 0) => sprite(20, 22, (p) => {
    for (let i = 0; i < 3; i++) { p.r(5 + i * 4, 19, 2, 3 - (i + f) % 2, '#ff9a2e'); p.p(5 + i * 4, 19, '#fff0a0'); } p.r(3, 21, 14, 1, '#2a2220');
    p.r(3, 17, 2, 3, IRON[0]); p.r(15, 17, 2, 3, IRON[0]);
    ball(p, 10, 12, 8.5, 7, IRON); p.r(2, 6, 16, 2, IRON[2]); p.r(2, 6, 16, 1, IRON[4]); p.r(2, 8, 16, 1, IRON[0]);
    for (let y = 4; y < 8; y++) for (let x = 3; x < 17; x++) { const dx = (x - 10) / 7, dy = (y - 6) / 2; if (dx * dx + dy * dy <= 1) p.p(x, y, y < 6 ? '#8af07a' : '#4fb84a'); }
    [[7, 4], [11, 3], [13, 5]].forEach(([x, y], i) => { const yy = y - ((f + i) % 3); p.p(x, yy, '#d8ffd0'); if ((f + i) % 3 === 2) p.p(x, yy - 1, '#ffffff'); });
    p.p(5, 11, IRON[4]); p.p(5, 12, IRON[3]); p.p(6, 10, IRON[4]);
  }),
  fountain: (f = 0) => sprite(36, 34, (p) => {
    for (let y = 16; y < 30; y++) for (let x = 1; x < 35; x++) { const dx = (x + 0.5 - 18) / 17, dy = (y + 0.5 - 23) / 7.5; const d = dx * dx + dy * dy; if (d > 1) continue; const rim = d > 0.76; p.p(x, y, rim ? pick(STONE, 0.9 - dy * 0.35 - dx * 0.15, x, y) : pick(STONE, 0.3, x, y)); }
    for (let y = 18; y < 28; y++) for (let x = 4; x < 32; x++) { const dx = (x + 0.5 - 18) / 14, dy = (y + 0.5 - 23) / 5; if (dx * dx + dy * dy > 1) continue; const w = Math.sin(x * 0.7 + y * 1.3 + f * 2.1); p.p(x, y, w > 0.8 ? '#bfe8ff' : w < -0.7 ? '#2f6fb0' : '#4a94d4'); }
    p.r(16, 8, 4, 16, STONE[2]); cyl(p, 15, 8, 6, 14, STONE, true); ball(p, 18, 8, 7, 2.6, STONE); p.r(11, 7, 14, 1, STONE[4]); cyl(p, 17, 2, 2, 6, STONE, false);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 3.14159 + f * 0.4; p.p(18 + Math.round(Math.cos(a) * 3), 4 + (k % 3) * 2 + (f % 2), '#d8f0ff'); p.p(18 - Math.round(Math.cos(a) * 5), 8 + (k % 2) * 2, '#bfe8ff'); }
    for (const [x, y] of [[8, 23 + (f % 2)], [27, 24 - (f % 2)], [14, 21], [22, 26]]) p.p(x, y, '#e8f8ff');
  }),
  well: () => sprite(20, 26, (p) => {
    p.r(2, 4, 2, 14, WOOD[1]); p.r(16, 4, 2, 14, WOOD[1]); p.r(2, 4, 1, 14, WOOD[3]); p.r(16, 4, 1, 14, WOOD[3]);
    slab(p, 1, 1, 18, 2, WOOD, 1); for (let i = 0; i < 18; i += 3) p.p(1 + i, 1, WOOD[0]);
    cyl(p, 2, 14, 16, 9, STONE, true); for (let j = 0; j < 3; j++) { const y = 15 + j * 3; p.r(2, y + 2, 16, 1, STONE[0]); for (let i = (j % 2) * 3 + 1; i < 16; i += 6) p.r(2 + i, y, 1, 3, STONE[0]); }
    for (let y = 11; y < 17; y++) for (let x = 4; x < 16; x++) { const dx = (x + 0.5 - 10) / 6, dy = (y + 0.5 - 14) / 3; if (dx * dx + dy * dy <= 1) p.p(x, y, y < 13 ? '#1f3a5a' : '#2f6fb0'); }
    p.r(10, 3, 1, 8, '#8a7048'); cyl(p, 8, 10, 5, 4, WOOD, true); p.r(8, 10, 5, 1, IRON[2]);
  }),
  lamp: (f = 0) => sprite(12, 32, (p) => {
    cyl(p, 5, 9, 2, 21, IRON, false); slab(p, 3, 28, 6, 3, IRON, 1); slab(p, 4, 24, 4, 4, IRON, 0); p.r(3, 8, 6, 2, IRON[1]); p.r(3, 8, 6, 1, IRON[4]);
    p.r(2, 2, 8, 7, IRON[0]); for (let y = 3; y < 8; y++) for (let x = 3; x < 9; x++) { const k = (y - 3) / 5; p.p(x, y, k < 0.3 ? '#fff6b0' : k < 0.7 ? (f ? '#ffe36b' : '#ffd24a') : '#ffb02e'); }
    p.r(2, 2, 1, 7, IRON[2]); p.r(9, 2, 1, 7, IRON[0]); p.r(1, 1, 10, 2, IRON[2]); p.r(1, 1, 10, 1, IRON[4]); p.r(4, 0, 4, 1, IRON[3]); p.p(4, 4, '#ffffff');
  }),
  barrel: () => sprite(16, 19, (p) => {
    for (let i = 0; i < 14; i++) { const u = ((i + 0.5) / 14) * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - u * u)), t = (u * LV[0] + nz * LV[2] + 0.25) / 1.1; const bulge = 1 - Math.abs(u) * 0.0; for (let y = 3; y < 18; y++) { const edge = (y < 5 || y > 15) ? 1 : 0; if (edge && (i === 0 || i === 13)) continue; p.p(1 + i, y, pick(WOOD, t - (y - 3) / 15 * 0.1, 1 + i, y)); } }
    for (const y of [5, 14]) for (let i = 0; i < 14; i++) { const u = ((i + 0.5) / 14) * 2 - 1; p.p(1 + i, y, pick(IRON, 0.55 - u * 0.3, 1 + i, y)); p.p(1 + i, y + 1, IRON[0]); }
    for (let i = 3; i < 13; i += 3) for (let y = 7; y < 13; y++) p.p(1 + i, y, WOOD[1]);
    for (let y = 1; y < 6; y++) for (let x = 1; x < 15; x++) { const dx = (x + 0.5 - 8) / 7, dy = (y + 0.5 - 3.5) / 2.6; if (dx * dx + dy * dy <= 1) p.p(x, y, pick(WOOD, 0.85 - dy * 0.2, x, y)); }
    p.r(4, 3, 8, 1, WOOD[1]); p.p(2, 7, WOOD[4]);
  }),
  crates: () => sprite(20, 22, (p) => {
    slab(p, 1, 12, 12, 9, WOOD, 3); planks(p, 1, 12, 12, 9, WOOD, 1); slab(p, 9, 5, 10, 9, WOOD, 3); planks(p, 9, 5, 10, 9, WOOD, 2);
    for (const [x, y, w, h] of [[1, 12, 12, 9], [9, 5, 10, 9]]) { p.r(x, y, w, 1, WOOD[0]); p.r(x, y + h - 1, w, 1, WOOD[0]); p.r(x, y, 1, h, WOOD[0]); p.r(x + w - 1, y, 1, h, WOOD[0]); p.line(x + 1, y + 1, x + w - 2, y + h - 2, WOOD[1]); rivet(p, x + 1, y + 1, GOLD); rivet(p, x + w - 3, y + h - 3, GOLD); }
  }),
  table: () => sprite(20, 18, (p) => {
    p.r(2, 8, 2, 10, WOOD[1]); p.r(16, 8, 2, 10, WOOD[1]); p.r(2, 8, 1, 10, WOOD[3]); p.r(16, 8, 1, 10, WOOD[3]); p.r(3, 14, 14, 1, WOOD[0]);
    slab(p, 0, 5, 20, 4, WOOD, 3); planks(p, 0, 5, 20, 4, WOOD, 5); p.r(0, 8, 20, 1, WOOD[0]);
  }),
  bench: () => sprite(20, 15, (p) => {
    p.r(2, 8, 2, 7, WOOD[1]); p.r(16, 8, 2, 7, WOOD[1]); p.r(2, 8, 1, 7, WOOD[3]); slab(p, 0, 5, 20, 3, WOOD, 2); planks(p, 0, 5, 20, 3, WOOD, 7); slab(p, 1, 0, 18, 2, WOOD, 0);
  }),
  stool: () => sprite(10, 12, (p) => { p.r(1, 5, 1, 7, WOOD[1]); p.r(8, 5, 1, 7, WOOD[0]); cyl(p, 0, 3, 10, 3, WOOD, true); }),
  counter: (v = 0) => sprite(18, 18, (p) => { slab(p, 0, 7, 18, 11, WOOD, 3); for (let i = 0; i < 18; i += 6) { p.r(i, 9, 1, 8, WOOD[0]); p.r(i + 1, 9, 4, 1, WOOD[3]); p.r(i + 1, 16, 4, 1, WOOD[0]); } p.r(0, 4, 18, 1, WOOD[4]); if (v % 2) for (const [x, c] of [[3, '#c0392b'], [8, '#e0b24a'], [13, '#3a8a40']]) ball(p, x + 1, 3, 1.8, 1.8, ramp(c)); }),
  sign: () => sprite(18, 26, (p) => {
    cyl(p, 7, 8, 3, 18, WOOD, false); slab(p, 1, 3, 16, 7, WOOD, 1); planks(p, 1, 3, 16, 7, WOOD, 2);
    p.r(3, 6, 8, 1, '#1c1410'); p.r(3, 8, 5, 1, '#1c1410'); p.r(12, 4, 3, 5, WOOD[0]); p.p(3, 4, IRON[4]); p.p(14, 8, IRON[4]); p.p(3, 9, IRON[0]);
  }),
  board: () => sprite(18, 24, (p) => {
    cyl(p, 2, 9, 2, 15, WOOD, false); cyl(p, 14, 9, 2, 15, WOOD, false); slab(p, 0, 2, 18, 3, WOOD, 1); slab(p, 1, 5, 16, 11, shadeRamp(WOOD), 0);
    for (const [x, y, w, h, c] of [[2, 6, 5, 6, '#efe6cc'], [8, 7, 4, 5, '#d8cfae'], [13, 6, 3, 7, '#f2ead2'], [3, 12, 6, 3, '#d8cfae'], [10, 12, 6, 3, '#efe6cc']]) { p.r(x, y, w, h, c); p.r(x, y, w, 1, '#ffffff'); p.r(x + w - 1, y, 1, h, '#b0a888'); for (let l = 2; l < h - 1; l += 2) p.r(x + 1, y + l, w - 3, 1, '#7a7258'); p.p(x + Math.floor(w / 2), y, '#c0392b'); }
  }),
  stall: () => sprite(34, 28, (p) => {
    p.r(2, 9, 2, 19, WOOD[1]); p.r(30, 9, 2, 19, WOOD[1]); p.r(2, 9, 1, 19, WOOD[3]); p.r(30, 9, 1, 19, WOOD[3]);
    for (let i = 0; i < 34; i += 4) for (let y = 0; y < 9; y++) { const red = (i / 4) % 2 === 0, w = Math.min(4, 34 - i); for (let x = i; x < i + w; x++) { const t = 0.7 - y * 0.03 - (x === i ? -0.1 : x === i + w - 1 ? 0.12 : 0); p.p(x, y, pick(red ? ramp('#c0392b') : CLOTH, t, x, y)); } }
    for (let i = 0; i < 34; i += 4) { const red = (i / 4) % 2 === 0; p.r(i, 9, 4, 1, red ? '#8a2418' : '#a89f88'); p.r(i + 1, 10, 2, 1, red ? '#8a2418' : '#a89f88'); }
    slab(p, 1, 17, 32, 10, WOOD, 3); for (let i = 0; i < 32; i += 8) p.r(1 + i, 18, 1, 8, WOOD[0]); p.r(1, 14, 32, 1, WOOD[4]);
    for (const [x, c] of [[5, '#c0392b'], [10, '#e0b24a'], [15, '#3a8a40'], [21, '#c0392b'], [26, '#7a4ac0']]) { ball(p, x + 1, 13, 2.2, 2.2, ramp(c)); }
  }),
  tent: () => sprite(28, 22, (p) => {
    for (let y = 0; y < 18; y++) { const half = 1 + y * 0.78, x0 = Math.round(14 - half), x1 = Math.round(14 + half); for (let x = x0; x < x1; x++) { const u = (x - x0) / (x1 - x0 - 1 || 1), seam = (x - x0) % 5 === 4; p.p(x, 3 + y, seam ? CLOTH[1] : pick(CLOTH, u < 0.45 ? 0.86 - y * 0.012 : u < 0.55 ? 0.5 : 0.28, x, y)); } }
    p.line(14, 3, 14, 20, CLOTH[0]); for (let y = 8; y < 21; y++) { const w = Math.round((y - 8) * 0.38 + 1); p.r(14 - w, y, w * 2, 1, '#2a1c14'); p.r(14 - w, y, 1, 1, '#4a3626'); } p.r(13, 0, 2, 4, WOOD[2]); p.r(14, 0, 4, 2, '#c0392b'); p.r(0, 21, 28, 1, CLOTH[0]);
  }),
  haystack: () => sprite(20, 17, (p) => { ball(p, 10, 10, 9, 6.5, STRAW); for (let i = 0; i < 14; i++) { const x = 2 + Math.floor(hash(i, 1, 6) * 16), y = 5 + Math.floor(hash(i, 2, 6) * 9); p.line(x, y, x + 1 + (i % 2), y - 2, i % 3 ? STRAW[3] : STRAW[1]); } p.r(2, 15, 16, 1, STRAW[0]); }),
  stump: () => sprite(16, 15, (p) => { cyl(p, 1, 6, 14, 8, WOOD, false); for (let y = 2; y < 8; y++) for (let x = 1; x < 15; x++) { const dx = (x + 0.5 - 8) / 7, dy = (y + 0.5 - 5.5) / 3.2, d = dx * dx + dy * dy; if (d > 1) continue; const ring = Math.round(Math.sqrt(d) * 4) % 2; p.p(x, y, pick(WOOD, 0.8 - (ring ? 0.18 : 0) - dy * 0.1, x, y)); } p.p(8, 5, WOOD[0]); for (let i = 2; i < 14; i += 3) p.r(i, 14, 2, 1, WOOD[0]); p.p(3, 13, '#4f7a3a'); p.p(4, 13, '#628f45'); }),
  mushrooms: () => sprite(16, 14, (p) => { for (const [x, y, r, c] of [[4, 9, 3.4, '#c0392b'], [10, 7, 4.2, '#d8503a'], [13, 11, 2.6, '#c0392b']]) { cyl(p, Math.round(x) - 1, Math.round(y), 2, 5, CLOTH, false); ball(p, x, y - 1, r, r * 0.65, ramp(c)); p.p(Math.round(x) - 1, Math.round(y) - 2, '#fff2e0'); p.p(Math.round(x) + 1, Math.round(y) - 1, '#fff2e0'); } }),
  flowers: () => sprite(16, 12, (p) => { for (const [x, h, c] of [[3, 7, '#ffe36b'], [7, 9, '#ff9ac0'], [11, 6, '#9ac0ff'], [13, 8, '#ffffff']]) { p.line(x, 11, x, 11 - h, '#3a7a38'); p.p(x - 1, 11 - Math.floor(h / 2), '#4f9a48'); ball(p, x, 11 - h, 2, 2, ramp(c)); p.p(x, 11 - h, '#e0a020'); } }),
  grave: () => sprite(16, 20, (p) => { slab(p, 2, 3, 12, 15, STONE, 0); for (let y = 0; y < 4; y++) { const half = 6 - (3 - y) * 1.1; for (let x = Math.round(8 - half); x < Math.round(8 + half); x++) p.p(x, y, pick(STONE, x < 8 ? 0.85 : 0.5, x, y)); } p.r(7, 5, 2, 8, STONE[0]); p.r(5, 7, 6, 2, STONE[0]); p.p(7, 5, STONE[4]); for (const [x, y] of [[2, 16], [3, 17], [12, 15], [13, 16], [4, 17]]) p.p(x, y, hash(x, y, 3) < 0.5 ? '#4f7a3a' : '#628f45'); p.r(1, 18, 14, 1, '#3a342e'); p.p(10, 12, STONE[1]); p.p(4, 11, STONE[1]); }),
  pillar: () => sprite(16, 32, (p) => { slab(p, 1, 26, 14, 5, STONE, 1); for (let i = 0; i < 10; i++) { const u = ((i + 0.5) / 10) * 2 - 1, nz = Math.sqrt(1 - u * u), t = (u * LV[0] + nz * LV[2] + 0.25) / 1.1; for (let y = 5; y < 26; y++) p.p(3 + i, y, (i % 3 === 1 && y % 7 !== 0) ? STONE[0] : pick(STONE, t, 3 + i, y)); } slab(p, 1, 2, 14, 3, STONE, 1); slab(p, 2, 4, 12, 2, STONE, 0); p.p(4, 12, STONE[4]); p.p(9, 18, STONE[1]); p.p(3, 23, '#4f7a3a'); p.p(4, 24, '#628f45'); }),
  obelisk: (f = 0) => sprite(14, 32, (p) => { slab(p, 1, 27, 12, 4, ramp('#5a4a82'), 1); const V = ramp('#4a3c72'); for (let y = 3; y < 27; y++) { const half = 4 - (y < 7 ? (7 - y) * 0.5 : 0), x0 = Math.round(7 - half), x1 = Math.round(7 + half); for (let x = x0; x < x1; x++) { const u = (x - x0) / (x1 - x0 - 1 || 1); p.p(x, y, pick(V, u < 0.4 ? 0.78 : u < 0.75 ? 0.45 : 0.22, x, y)); } } for (let y = 0; y < 4; y++) { const half = y * 1.1 + 0.6; for (let x = Math.round(7 - half); x < Math.round(7 + half); x++) p.p(x, y, x < 7 ? V[4] : V[2]); } const g = f ? '#e0b8ff' : '#a984ff'; p.r(6, 9, 2, 9, g); p.r(4, 12, 6, 1, g); p.p(5, 16, g); p.p(8, 16, g); p.p(6, 8, '#ffffff'); }),
  cart: () => sprite(24, 20, (p) => { slab(p, 2, 7, 18, 7, WOOD, 2); planks(p, 2, 7, 18, 7, WOOD, 4); p.r(2, 7, 18, 1, WOOD[4]); for (let i = 0; i < 8; i++) p.line(4 + i * 2, 6, 5 + i * 2, 3, i % 2 ? STRAW[3] : STRAW[1]); p.r(19, 9, 5, 2, WOOD[1]); ball(p, 8, 15, 4.6, 4.6, WOOD); ball(p, 8, 15, 1.6, 1.6, IRON); for (let k = 0; k < 8; k++) { const a = k * 0.785; p.p(8 + Math.round(Math.cos(a) * 3.2), 15 + Math.round(Math.sin(a) * 3.2), WOOD[0]); } p.p(5, 12, WOOD[4]); }),
  boat: () => sprite(30, 16, (p) => { for (let y = 3; y < 14; y++) { const k = (y - 3) / 11, half = 14 - Math.pow(1 - k, 2) * 4 - (y > 11 ? (y - 11) * 2 : 0); for (let x = Math.round(15 - half); x < Math.round(15 + half); x++) p.p(x, y, pick(WOOD, 0.62 - k * 0.3 + (x < 15 ? 0.1 : -0.05), x, y)); } for (let y = 4; y < 8; y++) for (let x = 5; x < 25; x++) p.p(x, y, y === 4 ? WOOD[4] : '#2a1c14'); p.r(4, 3, 22, 1, WOOD[4]); for (let i = 5; i < 25; i += 5) p.r(i, 8, 1, 4, WOOD[0]); p.r(14, 0, 2, 5, WOOD[3]); p.r(11, 5, 8, 1, WOOD[3]); }),
  bones: () => sprite(16, 10, (p) => { ball(p, 5, 5, 3.4, 3, ramp('#e8e0cc')); p.p(4, 5, '#2a2018'); p.p(6, 5, '#2a2018'); p.r(4, 8, 3, 1, '#d0c8b0'); for (const [x, y, l] of [[9, 3, 6], [9, 6, 5], [10, 8, 5]]) { p.r(x, y, l, 1, '#e8e0cc'); p.p(x - 1, y - 1, '#f4efe0'); p.p(x + l, y + 1, '#e8e0cc'); p.r(x, y + 1, l, 1, '#b8b098'); } }),
  coffin: () => sprite(14, 24, (p) => { for (let y = 2; y < 24; y++) { const w = y < 8 ? 3 + (y - 2) * 0.6 : 6.6 - (y - 8) * 0.18, x0 = Math.round(7 - w), x1 = Math.round(7 + w); for (let x = x0; x < x1; x++) { const u = (x - x0) / (x1 - x0 - 1 || 1); p.p(x, y, pick(WOOD, u < 0.3 ? 0.85 : u < 0.8 ? 0.5 : 0.25, x, y)); } } p.r(6, 6, 2, 10, GOLD[2]); p.r(4, 9, 6, 2, GOLD[2]); p.r(6, 6, 1, 10, GOLD[4]); p.r(3, 2, 8, 1, WOOD[4]); }),
};
function shadeRamp(R) { return [R[0], R[0], R[1], R[2], R[3]]; }

// ── resource nodes ──────────────────────────────────────────────────────────
const vein = (p, cx, cy, R, n, seed) => { for (let i = 0; i < n; i++) { const x = Math.round(cx - 4 + hash(i, seed, 3) * 8), y = Math.round(cy - 3 + hash(i, seed, 4) * 5); p.p(x, y, R[3]); p.p(x + 1, y, R[2]); p.p(x, y + 1, R[0]); p.p(x - 1, y - 1, R[4]); } };
export const NEW_NODES = {
  ore: (d) => sprite(18, 16, (p) => { const S = d ? ramp('#5f5b58') : STONE; ball(p, 6, 10, 5.5, 4.6, S); ball(p, 12, 9, 4.6, 4.2, S); ball(p, 9, 7, 5, 4.4, S); if (!d) { vein(p, 9, 9, ramp('#d8864a'), 7, 1); vein(p, 11, 10, ramp('#cfd6de'), 4, 2); p.p(8, 5, '#ffffff'); p.p(12, 8, '#ffe0b0'); } p.r(2, 14, 14, 1, '#2a2622'); }),
  coal: (d) => sprite(18, 15, (p) => { const C = ramp(d ? '#2f2f36' : '#1f1f26'); for (const [x, y, rx, ry] of [[5, 10, 4, 3.5], [11, 10, 4.6, 3.8], [8, 6.5, 4.4, 3.6], [14, 8, 3, 2.8]]) ball(p, x, y, rx, ry, C); if (!d) for (const [x, y] of [[4, 8], [9, 4], [12, 8], [7, 11]]) { p.p(x, y, '#9aa0b0'); p.p(x + 1, y, '#5a6070'); } p.r(2, 13, 14, 1, '#14141a'); }),
  herb: (d) => sprite(18, 16, (p) => { if (d) { p.r(6, 12, 6, 2, '#5a4a30'); p.p(8, 10, '#7a6a40'); p.p(10, 9, '#7a6a40'); return; } for (const [x, h, c] of [[5, 8, '#3a8a40'], [9, 11, '#4a9a46'], [13, 7, '#3a8a40'], [7, 6, '#5ab050']]) { p.line(x, 14, x + (x < 9 ? -1 : 1), 14 - h, '#2f6a30'); for (let k = 0; k < 3; k++) { ball(p, x + (k % 2 ? 2 : -2), 12 - k * 3, 2.4, 1.6, ramp(c)); } } for (const [x, y, c] of [[9, 3, '#ffe36b'], [4, 6, '#ff9ac0'], [14, 5, '#9ac0ff']]) { ball(p, x, y, 1.6, 1.6, ramp(c)); } p.r(3, 14, 12, 1, '#2a4a24'); }),
  hide: (d) => sprite(18, 14, (p) => { const H = ramp(d ? '#5a4634' : '#9a6a44'); ball(p, 9, 8, 8, 4.6, H); ball(p, 6, 7, 4, 2.6, shadeRamp2(H)); for (const [x, y] of [[3, 6], [14, 6], [4, 11], [14, 11]]) { p.r(x, y, 2, 2, H[1]); } if (!d) for (let i = 0; i < 6; i++) p.p(4 + Math.floor(hash(i, 1, 2) * 10), 6 + Math.floor(hash(i, 2, 2) * 4), H[4]); p.r(2, 12, 14, 1, '#2a1c14'); }),
};
function shadeRamp2(R) { return [R[1], R[2], R[3], R[4], R[4]]; }
const shard = (p, cx, base, h, w, R) => { for (let y = 0; y < h; y++) { const ww = Math.max(1, Math.round(w * (1 - (y / h) * 0.9))), x0 = cx - Math.floor(ww / 2); for (let i = 0; i < ww; i++) { const u = ww === 1 ? 0.3 : i / (ww - 1); p.p(x0 + i, base - y, pick(R, u < 0.35 ? 0.92 : u < 0.7 ? 0.6 : 0.3, x0 + i, base - y)); } } p.p(cx - Math.floor(w / 2) + 1, base - Math.floor(h * 0.6), R[4]); p.p(cx, base - h + 1, '#ffffff'); };
export const tierNode = (ore3) => (d) => sprite(20, 20, (p) => {
  const rock = ramp(d ? '#4a4642' : '#6e6a66'); ball(p, 6, 16, 5, 3.4, rock); ball(p, 14, 16, 5, 3.4, rock); ball(p, 10, 15, 6, 3.6, rock);
  const C = ramp(d ? darkHex(ore3[0], 0.55) : ore3[0]), C2 = ramp(d ? darkHex(ore3[1] ?? ore3[0], 0.55) : (ore3[1] ?? ore3[0]));
  if (d) { shard(p, 9, 15, 4, 3, C); return; }
  shard(p, 6, 15, 8, 4, C); shard(p, 13, 15, 10, 5, C2); shard(p, 10, 15, 14, 6, C);
});

Object.assign(NEW_NODES, { moonsilver: tierNode(['#7a90a8', '#cfe2f6']), cinder: tierNode(['#c0501e', '#ffb04a']), aether: tierNode(['#2fa890', '#8af0d8']), sunsteel: tierNode(['#c8a24a', '#fff0a0']) });
