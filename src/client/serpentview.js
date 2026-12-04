// SEGMENTED GIANTS, drawn: the great worms, serpents and wyrmlords of the raids. Every part of the body is its own piece of pixel art sorted into the world with everything else, so a raider
// can stand in the coils of it. Each boss has its own skin and head (molten plates, glacier crystal, solar gold, tide scales, abyssal barnacles) and its own animations: it undulates as it
// slithers, rears its head to spit, bursts along its body, climbs out of sight and falls back down. Pure drawing: the server (src/server/serpent.js) decides what happens.
import { G } from './state.js';
import { TS } from '../world.js';
import { ENEMIES } from '../data.js';
import { elementOf } from '../elements.js';
import { C, q, cellAt, pdisc, pring, pline, shade, tint, drawTag } from './px.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k);
const seeded = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const DIM = { worm: { rb: 0.85, rt: 0.45, rh: 1.15 }, serpent: { rb: 0.72, rt: 0.35, rh: 1.0 }, wyrmlord: { rb: 1.1, rt: 0.55, rh: 1.55 } };
// each boss's skin: body, light, dark, glow (and an accent for fins / crystals / plates)
const SKIN = {
  wc_cinderfang: { id: 'magma', base: '#4a2a22', light: '#8a4a34', dark: '#1c0c0a', glow: '#ff8a2a', hot: '#ffe08a', acc: '#2a1612', belly: '#b8643c' },
  wc_frostmaw:   { id: 'glacier', base: '#7aa8d0', light: '#d8f0ff', dark: '#2a4a78', glow: '#bfe8ff', hot: '#ffffff', acc: '#e8f8ff', belly: '#c8e4f4' },
  wc_aurelian:   { id: 'solar', base: '#d8a838', light: '#fff0a0', dark: '#6a4a10', glow: '#fff6c0', hot: '#ffffff', acc: '#fffbe8', belly: '#f4dc88' },
  lv_nerissa:    { id: 'tide', base: '#25a098', light: '#9af0e0', dark: '#0c4a52', glow: '#7affe8', hot: '#e8fffa', acc: '#e0487a', belly: '#bff4e8' },
  lv_leviathan:  { id: 'abyss', base: '#1a4a88', light: '#4a88c8', dark: '#081a3a', glow: '#40e0ff', hot: '#c8faff', acc: '#6a7a8a', belly: '#4a78b0' },
};
const skinOf = (mb, d) => SKIN[mb.k] ?? { id: 'plain', base: d.color, light: tint(d.color, '#ffffff', 0.4), dark: shade(d.color, 0.4), glow: tint(d.color, '#ffffff', 0.5), hot: '#ffffff', acc: shade(d.color, 0.6), belly: tint(d.color, '#ffffff', 0.25) };

// ── small pixel helpers ──
function ell(g, cx, cy, rx, ry, a, col, dither = 0) {
  g.fillStyle = col; const R = Math.max(rx, ry), ca = Math.cos(a), sa = Math.sin(a);
  for (let y = q(cy - R); y <= cy + R; y += C) for (let x = q(cx - R); x <= cx + R; x += C) { const dx = x + 1 - cx, dy = y + 1 - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca; if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) { if (dither && (((x / C) + (y / C)) & 1)) continue; g.fillRect(x, y, C, C); } }
}
function poly(g, pts, col) {
  g.fillStyle = col; let y0 = 1e9, y1 = -1e9; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let y = q(y0); y <= y1; y += C) { const yy = y + 1; let a = 1e9, b = -1e9; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) { const x = ax + ((yy - ay) / (by - ay)) * (bx - ax); a = Math.min(a, x); b = Math.max(b, x); } } if (b > a) g.fillRect(q(a), y, Math.max(C, q(b) - q(a)), C); }
}
const loc = (x, y, a, fx, fy) => [x + fx * Math.cos(a) - fy * Math.sin(a), y + fx * Math.sin(a) + fy * Math.cos(a)];
const P = (x, y, a, pts) => pts.map(([fx, fy]) => loc(x, y, a, fx, fy));

// ── one piece of the body ──
function drawSeg(g, x, y, r, i, n, sk, t, flash, seed) {
  const rr = Math.max(2 * C, Math.round(r / C) * C), bob = Math.sin(t / 280 - i * 0.65 + seed) * 2.2 * (1 - i / (n * 1.4)), cy = y - rr * 0.45 + bob, fr = i / (n - 1);
  // shadow on the ground
  g.fillStyle = 'rgba(0,0,0,.28)'; for (let yy = -Math.round(rr * 0.38); yy <= Math.round(rr * 0.38); yy += C) { const w = Math.round(rr * 1.05 * Math.sqrt(Math.max(0, 1 - (yy / (rr * 0.38)) ** 2)) / C) * C; g.fillRect(q(x - w), q(y + 2 + yy), w * 2, C); }
  pdisc(g, x, cy, rr + C, sk.dark); pdisc(g, x, cy, rr, sk.base);
  pdisc(g, x + rr * 0.22, cy + rr * 0.3, rr * 0.78, shade(sk.base, 0.72), 1);                       // shaded underside, dithered
  pdisc(g, x - rr * 0.28, cy - rr * 0.34, rr * 0.46, sk.light); pdisc(g, x - rr * 0.34, cy - rr * 0.42, rr * 0.2, tint(sk.light, '#ffffff', 0.5));
  // plates: curved belly bands across the body
  for (let b = -1; b <= 1; b++) { const by = cy + b * rr * 0.42 + rr * 0.15; g.fillStyle = sk.dark; for (let dx = -Math.round(rr * 0.8); dx <= Math.round(rr * 0.8); dx += C) { const yy = by + Math.round(Math.cos((dx / rr) * 1.2) * 3 / C) * C; if (dx * dx + (yy - cy) ** 2 < (rr - C) ** 2) g.fillRect(q(x + dx), q(yy), C, C); } }
  switch (sk.id) {
    case 'magma': for (let k = 0; k < 7; k++) { const a = seeded(k + i * 3) * TAU, d = seeded(k * 5 + i) * rr * 0.75, pulse = 0.5 + 0.5 * Math.sin(t / 240 + k + i); if (pulse > 0.25) { const px = x + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.9; cellAt(g, px, py, pulse > 0.7 ? sk.hot : sk.glow, 2); cellAt(g, px + 2, py + 2, sk.glow); } }
      for (let k = -1; k <= 1; k++) { const sx = x + k * rr * 0.5; pline(g, sx - 2, cy - rr + 2, sx, cy - rr - 4 - (k === 0 ? 3 : 0), sk.acc, 1); cellAt(g, sx, cy - rr - 5 - (k === 0 ? 3 : 0), sk.glow); } break;
    case 'glacier': for (let k = -1; k <= 1; k++) { const sx = x + k * rr * 0.55, h = (k === 0 ? 11 : 7) + (i % 2) * 2; poly(g, [[sx - 3, cy - rr + 3], [sx, cy - rr - h], [sx + 3, cy - rr + 3]], sk.dark); poly(g, [[sx - 2, cy - rr + 3], [sx, cy - rr - h + 2], [sx + 2, cy - rr + 3]], sk.acc); cellAt(g, sx - 1, cy - rr - h + 3, '#ffffff'); }
      for (let k = 0; k < 4; k++) cellAt(g, x + (seeded(k + i * 7) - 0.5) * rr * 1.4, cy + (seeded(k * 3 + i) - 0.5) * rr, k % 2 ? '#ffffff' : sk.glow); break;
    case 'solar': for (let k = -1; k <= 1; k++) { const sx = x + k * rr * 0.5; poly(g, [[sx - 3, cy - rr + 4], [sx, cy - rr - 8 - (k === 0 ? 4 : 0)], [sx + 3, cy - rr + 4]], sk.dark); poly(g, [[sx - 2, cy - rr + 4], [sx, cy - rr - 6 - (k === 0 ? 4 : 0)], [sx + 2, cy - rr + 4]], sk.light); }
      pdisc(g, x, cy + rr * 0.1, rr * 0.34, sk.belly, 1); if (Math.sin(t / 300 + i * 0.8) > 0.4) cellAt(g, x - rr * 0.3, cy - rr * 0.3, '#ffffff', 2); break;
    case 'tide': { const side = (s) => { const fx = x + s * rr, h = 8 + (i % 3) * 2; poly(g, [[fx, cy - 4], [fx + s * (6 + h), cy - 8 - h * 0.5 + Math.sin(t / 220 + i) * 2], [fx + s * 3, cy + 6]], sk.dark); poly(g, [[fx + s, cy - 3], [fx + s * (5 + h), cy - 7 - h * 0.5 + Math.sin(t / 220 + i) * 2], [fx + s * 3, cy + 4]], sk.acc); }; side(-1); side(1);
      for (let k = 0; k < 5; k++) { const on = Math.sin(t / 400 + k * 2 + i) > 0; cellAt(g, x + (seeded(k + i * 5) - 0.5) * rr * 1.3, cy + (seeded(k * 7 + i) - 0.5) * rr * 1.1, on ? sk.hot : sk.glow); } break; }
    case 'abyss': for (let k = 0; k < 5; k++) { const a = seeded(k + i * 11) * TAU, d = seeded(k * 3 + i) * rr * 0.7, bx = x + Math.cos(a) * d, by = cy + Math.sin(a) * d * 0.9; pdisc(g, bx, by, 3, sk.acc); cellAt(g, bx - 1, by - 1, '#c8d0d8'); }
      for (let k = 0; k < 3; k++) if (Math.sin(t / 500 + k * 2.1 + i) > 0) cellAt(g, x + (k - 1) * rr * 0.55, cy - rr * 0.2, sk.glow, 2); break;
    default: break;
  }
  if (flash) { g.globalAlpha = 0.5; pdisc(g, x, cy, rr, '#ffffff'); g.globalAlpha = 1; }
  void fr;
}

// ── the head: a different one for worm, serpent and wyrmlord ──
function drawHead(g, mb, d, sk, x, y, a, t, flash) {
  const dm = DIM[d.shape] ?? DIM.worm, rr = Math.round((dm.rh * TS) / C) * C, lift = rr * 0.5, cy = y - lift + Math.sin(t / 420) * 1.5, open = (mb._open ?? 0) > performance.now() ? 1 : 0.35 + 0.25 * Math.sin(t / 500);
  const ca = Math.cos(a), sa = Math.sin(a);
  g.fillStyle = 'rgba(0,0,0,.3)'; for (let yy = -Math.round(rr * 0.42); yy <= Math.round(rr * 0.42); yy += C) { const w = Math.round(rr * 1.25 * Math.sqrt(Math.max(0, 1 - (yy / (rr * 0.42)) ** 2)) / C) * C; g.fillRect(q(x - w), q(y + 3 + yy), w * 2, C); }
  const eye = (fx, fy, s = 1) => { const [ex, ey] = loc(x, cy, a, fx * rr, fy * rr); pdisc(g, ex, ey, 3 * s + 1, sk.dark); pdisc(g, ex, ey, 3 * s, sk.glow); cellAt(g, ex - 1, ey - 1, sk.hot); };
  if (d.shape === 'worm') {
    // an armoured ring of plates round a round, toothed maw that faces where it is going
    ell(g, x, cy, rr * 1.05, rr * 1.05, 0, sk.dark); ell(g, x, cy, rr, rr, 0, sk.base); ell(g, x + rr * 0.2, cy + rr * 0.25, rr * 0.8, rr * 0.75, 0, shade(sk.base, 0.7), 1); ell(g, x - rr * 0.3, cy - rr * 0.35, rr * 0.4, rr * 0.3, 0, sk.light);
    const mx = x + ca * rr * 0.3, my = cy + sa * rr * 0.3, mo = 0.78 + open * 0.2;
    ell(g, mx, my, rr * 0.5 * mo, rr * 0.82 * mo, a + Math.PI / 2 * 0 + Math.PI / 2 * 0, sk.dark); ell(g, mx, my, rr * 0.4 * mo, rr * 0.68 * mo, a, '#14060a');
    ell(g, mx + ca * rr * 0.12, my + sa * rr * 0.12, rr * 0.22, rr * 0.4 * mo, a, sk.glow, 1);
    const nT = 12; for (let k = 0; k < nT; k++) { const th = (k / nT) * TAU + t / 4000, [tx, ty] = loc(mx, my, a, Math.cos(th) * rr * 0.38 * mo, Math.sin(th) * rr * 0.68 * mo), [ix, iy] = loc(mx, my, a, Math.cos(th) * rr * 0.22 * mo, Math.sin(th) * rr * 0.4 * mo); pline(g, tx, ty, ix, iy, '#fff6e0', 1); cellAt(g, tx, ty, '#ffffff'); }
    for (const s of [-1, 1]) { const [px, py] = loc(x, cy, a, -rr * 0.5, s * rr * 0.85); poly(g, [[px - 3, py + 4], [px, py - 9], [px + 3, py + 4]], sk.dark); cellAt(g, px, py - 6, sk.glow); }
  } else if (d.shape === 'serpent') {
    // a hooded, finned head with a long jaw, fangs and a flicking tongue
    const hood = P(x, cy, a, [[-0.9, -1.25], [-0.2, -1.5], [0.4, -0.9], [0.4, 0.9], [-0.2, 1.5], [-0.9, 1.25]].map(([u, v]) => [u * rr, v * rr])); poly(g, hood.map(([hx, hy]) => [hx + (hx - x) * 0.08, hy + (hy - cy) * 0.08]), sk.dark); poly(g, hood, sk.acc); poly(g, P(x, cy, a, [[-0.7, -0.9], [-0.1, -1.05], [0.3, -0.6], [0.3, 0.6], [-0.1, 1.05], [-0.7, 0.9]].map(([u, v]) => [u * rr, v * rr])), tint(sk.acc, sk.base, 0.4));
    const skull = P(x, cy, a, [[-0.9, 0], [-0.4, -0.78], [0.5, -0.62], [1.45, -0.28], [1.5, 0.28], [0.5, 0.62], [-0.4, 0.78]].map(([u, v]) => [u * rr, v * rr])); poly(g, skull.map(([hx, hy]) => [hx + (hx - x) * 0.07, hy + (hy - cy) * 0.07]), sk.dark); poly(g, skull, sk.base);
    poly(g, P(x, cy, a, [[-0.5, -0.5], [0.4, -0.45], [1.3, -0.18], [0.4, -0.1], [-0.5, -0.2]].map(([u, v]) => [u * rr, v * rr])), sk.light);
    const jaw = open > 0.6 ? 0.45 : 0.1; poly(g, P(x, cy, a, [[0.2, 0.2 + jaw * 0.2], [1.5, 0.14 + jaw], [1.35, 0.3 + jaw], [0.2, 0.55 + jaw * 0.4]].map(([u, v]) => [u * rr, v * rr])), shade(sk.base, 0.6));
    for (const s of [-1, 1]) { const [fx, fy] = loc(x, cy, a, rr * 1.35, s * rr * (0.12 + jaw * 0.5)), [tx, ty] = loc(x, cy, a, rr * 1.3, s * rr * (0.12 + jaw * 0.5) + s * 7); pline(g, fx, fy, tx, ty, '#ffffff', 1); }
    eye(0.5, -0.4, 1.1); eye(0.5, 0.4, 1.1);
    const fl = Math.sin(t / 120) > 0.2 ? 1 : 0; if (fl) { const [t0x, t0y] = loc(x, cy, a, rr * 1.5, 0), [t1x, t1y] = loc(x, cy, a, rr * 1.95, 0); pline(g, t0x, t0y, t1x, t1y, '#e0487a'); for (const s of [-1, 1]) { const [t2x, t2y] = loc(x, cy, a, rr * 2.15, s * rr * 0.18); pline(g, t1x, t1y, t2x, t2y, '#e0487a'); } }
    if (sk.id === 'tide') { const crown = [-0.7, -0.4, -0.1]; for (const s of [-1, 1]) for (const cu of crown) { const [bx, by] = loc(x, cy, a, cu * rr, s * rr * 0.62), [tx, ty] = loc(x, cy, a, (cu - 0.3) * rr, s * rr * 1.0); pline(g, bx, by, tx, ty, sk.acc, 1); cellAt(g, tx, ty, sk.hot); } }
  } else {
    // wyrmlord: a horned dragon with a mane, heavy jaw and a glow behind its eyes
    for (let k = 0; k < 7; k++) { const s = (k - 3) / 3, [bx, by] = loc(x, cy, a, -rr * 0.7, s * rr * 0.8), [tx, ty] = loc(x, cy, a, -rr * (1.4 + (3 - Math.abs(k - 3)) * 0.15), s * rr * 1.25); poly(g, [[bx - 3, by], [tx, ty], [bx + 3, by + 3]], sk.dark); pline(g, bx, by, tx, ty, sk.acc, 1); }
    for (const s of [-1, 1]) { const [h0x, h0y] = loc(x, cy, a, -rr * 0.1, s * rr * 0.6), [h1x, h1y] = loc(x, cy, a, -rr * 0.9, s * rr * 1.3), [h2x, h2y] = loc(x, cy, a, -rr * 1.6, s * rr * 1.15); pline(g, h0x, h0y, h1x, h1y, '#14101c', 5); pline(g, h1x, h1y, h2x, h2y, '#14101c', 4); pline(g, h0x, h0y, h1x, h1y, sk.acc, 3); pline(g, h1x, h1y, h2x, h2y, sk.light, 2); }
    const skull = P(x, cy, a, [[-0.9, 0], [-0.5, -0.9], [0.5, -0.78], [1.5, -0.4], [1.7, 0.4], [0.5, 0.78], [-0.5, 0.9]].map(([u, v]) => [u * rr, v * rr])); poly(g, skull.map(([hx, hy]) => [hx + (hx - x) * 0.06, hy + (hy - cy) * 0.06]), sk.dark); poly(g, skull, sk.base);
    poly(g, P(x, cy, a, [[-0.6, -0.6], [0.5, -0.5], [1.4, -0.22], [0.5, -0.12], [-0.6, -0.26]].map(([u, v]) => [u * rr, v * rr])), sk.light);
    const jaw = open > 0.6 ? 0.5 : 0.12; poly(g, P(x, cy, a, [[0.1, 0.25], [1.7, 0.2 + jaw], [1.5, 0.45 + jaw], [0.1, 0.7 + jaw * 0.3]].map(([u, v]) => [u * rr, v * rr])), shade(sk.base, 0.55));
    if (jaw > 0.3) { const [fx, fy] = loc(x, cy, a, rr * 1.55, rr * 0.3); pdisc(g, fx, fy, 6 + 3 * Math.sin(t / 60), sk.glow); pdisc(g, fx, fy, 3, sk.hot); }
    for (let k = 0; k < 5; k++) { const [fx, fy] = loc(x, cy, a, rr * (0.6 + k * 0.2), -rr * (0.3 - k * 0.03)), [gx, gy] = loc(x, cy, a, rr * (0.6 + k * 0.2), -rr * (0.3 - k * 0.03) - 5); pline(g, fx, fy, gx, gy, '#ffffff', 1); }
    eye(0.45, -0.45, 1.3); eye(0.45, 0.45, 1.3); for (const s of [-1, 1]) { const [nx, ny] = loc(x, cy, a, rr * 1.55, s * rr * 0.16); cellAt(g, nx, ny, sk.dark); }
  }
  if (flash) { g.globalAlpha = 0.5; pdisc(g, x, cy, rr * 1.1, '#ffffff'); g.globalAlpha = 1; }
  // the weak point: a small reticle on its brow while it is vulnerable (always: the head takes extra damage)
  if (mb.vu) pring(g, x, cy, rr * 1.35, C, '#ff9ad5');
  return cy - rr * 1.7;
}

// the whole serpent as depth-sorted pieces for the world list: { y, fn }
export function serpentItems(g, mb, d, t) {
  const n = mb.sg.length / 2, sk = skinOf(mb, d), dm = DIM[d.shape] ?? DIM.worm, seed = mb.id * 1.7, items = [];
  mb._sg ??= mb.sg.slice(); for (let i = 0; i < mb._sg.length; i++) mb._sg[i] += (mb.sg[i] - mb._sg[i]) * 0.38;
  const hx = mb.rx * TS, hy = mb.ry * TS, sx0 = mb._sg[0] * TS, sy0 = mb._sg[1] * TS; let a = Math.atan2(hy - sy0, hx - sx0); if (Math.hypot(hx - sx0, hy - sy0) < 3) a = mb.hd ?? 0; mb._a = mb._a === undefined ? a : mb._a + Math.atan2(Math.sin(a - mb._a), Math.cos(a - mb._a)) * 0.4;
  const flash = !!mb.fl;
  if (mb.sm) {   // underground: only the mound of earth over where it travels
    items.push({ y: hy + 40, fn: () => { for (let k = 0; k < 14; k++) { const ph = ((t / 500 + k / 14) % 1), r = 4 + ph * 22; g.globalAlpha = 1 - ph; pring(g, hx + Math.cos(k * 2.4) * 10, hy + Math.sin(k * 2.4) * 6, r, C, k % 2 ? '#a8845a' : '#5a4228'); g.globalAlpha = 1; } pdisc(g, hx, hy, 18, '#1a120c', 1); for (let k = 0; k < 6; k++) cellAt(g, hx + (seeded(k + Math.floor(t / 90)) - 0.5) * 40, hy - seeded(k * 3 + Math.floor(t / 70)) * 22, '#8a6a44', 2); } });
    return { items, top: hy - 40 };
  }
  for (let i = n - 1; i >= 0; i--) { const x = mb._sg[i * 2] * TS, y = mb._sg[i * 2 + 1] * TS, f = i / Math.max(1, n - 1), r = (dm.rb + (dm.rt - dm.rb) * Math.pow(f, 1.6)) * TS; items.push({ y: y + r * 0.4, fn: () => drawSeg(g, x, y, r, i, n, sk, t, flash, seed) }); }
  let top = hy - 60; items.push({ y: hy + 6, fn: () => { top = drawHead(g, mb, d, sk, hx, hy, mb._a, t, flash); } });
  // the name tag over the head
  items.push({ y: hy + 200, fn: () => drawTag(g, `${mb.nm ?? d.name} LV${mb.l}`, hx, hy - (dm.rh * TS) * 1.9 - 10, mb.ch ? '#ff9a8f' : '#e8e0d0') });
  return { items, top };
}

// ── effects: sgfx events (dive, rise, rush, vents, shiver wave, breath, climb, crash, spray) and the death ──
const dirtCols = ['#a8845a', '#6a4a2e', '#3a2a1c', '#c8a878'];
export function ingestSg(e, now, list, shake) {
  if (e.t === 'sgdeath') { list.push({ ...e, k: 'sgd', key: e.k, t0: now, dur: 3400 }); shake?.(1.2); return; }
  const m = G.mobs.get(e.id);
  if (e.k === 'spit' || e.k === 'breath') { if (m) m._open = now + 1400; }
  list.push({ ...e, k: 'sgfx', ek: e.k, t0: now, dur: { emerge: 1500, dive: 1300, rush: 800, vent: 2300, wave: 2600, breath: 3300, climb: 1700, crash: 1900, spit: 1000 }[e.k] ?? 1000 });
  if (e.k === 'emerge') shake?.(0.9); else if (e.k === 'crash') shake?.(1.3); else if (e.k === 'rush') shake?.(0.4);
}
export function drawSgFx(g, e, k, wall) {
  if (e.k === 'sgd') return drawDeath(g, e, k, wall);
  const m = G.mobs.get(e.id), d = m ? ENEMIES[m.k] : null, sk = m && d ? skinOf(m, d) : { glow: '#ffb870', hot: '#ffffff', base: '#6a4a2e', acc: '#c8a878', dark: '#1a120c' }, x = (e.x ?? m?.rx ?? 0) * TS, y = (e.y ?? m?.ry ?? 0) * TS, kind = e.ek;
  const dust = (n, r0, up) => { for (let i = 0; i < n; i++) { const a = seeded(i + 3) * TAU, v = (0.4 + seeded(i * 3)) * r0; g.globalAlpha = 1 - k; cellAt(g, x + Math.cos(a) * v * ease(k), y + Math.sin(a) * v * 0.5 * ease(k) - up * ease(k) * (0.4 + seeded(i + 9)) + 30 * k * k, dirtCols[i % 4], i % 3 ? 2 : 3); } g.globalAlpha = 1; };
  switch (kind) {
    case 'emerge': { if (k < 0.2) pdisc(g, x, y, 34 * (1 - k * 5), '#14060a'); for (let r = 0; r < 4; r++) { g.globalAlpha = (1 - k) * 0.8; pring(g, x, y, (10 + r * 14) * ease(Math.min(1, k * 1.3)), r ? C : 2 * C, r % 2 ? dirtCols[0] : sk.glow); } g.globalAlpha = 1; dust(30, 80, 70);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, L = 40 * ease(Math.min(1, k * 2.2)); g.globalAlpha = 1 - k; pline(g, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.5, sk.glow); g.globalAlpha = 1; } break; }
    case 'dive': { const ph = ease(Math.min(1, k * 1.6)); pdisc(g, x, y, 26 * (1 - ph * 0.5), '#14060a'); for (let r = 0; r < 3; r++) { g.globalAlpha = 1 - k; pring(g, x, y, (8 + r * 12) * ph + 6, C, dirtCols[r]); g.globalAlpha = 1; } dust(18, 60, 50); break; }
    case 'rush': { const a = e.a ?? 0, ca = Math.cos(a), sa = Math.sin(a); for (let i = 0; i < 12; i++) { const off = (seeded(i) - 0.5) * 60, L = 50 + seeded(i + 4) * 70, s0 = -10 - k * 160; g.globalAlpha = (1 - k) * 0.8; pline(g, x + sa * off + ca * s0, y - ca * off + sa * s0, x + sa * off + ca * (s0 - L), y - ca * off + sa * (s0 - L), i % 2 ? sk.glow : '#ffffff'); g.globalAlpha = 1; } break; }
    case 'vent': { if (!m?._sg) break; for (const i of e.idx ?? []) { const px = m._sg[i * 2] * TS, py = m._sg[i * 2 + 1] * TS, f = seg2(k, 0.3, 0.55), fade = 1 - seg2(k, 0.55, 1);
      if (k < 0.3) { g.globalAlpha = 0.5 + 0.5 * Math.sin(wall / 60); pring(g, px, py, 14 + 6 * Math.sin(wall / 90), C, sk.glow); g.globalAlpha = 1; }
      for (let r = 0; r < 70 * f; r += C) { const w2 = (1 - r / 90) * 14 + 2; for (let s = -w2; s <= w2; s += C) if ((((s + r) / C) | 0) % 2 === 0 || r < 18) { g.globalAlpha = fade; cellAt(g, px + s + Math.sin(r * 0.15 + wall / 80) * 3, py - r, Math.abs(s) < w2 * 0.35 ? sk.hot : Math.abs(s) < w2 * 0.7 ? sk.glow : sk.base); } } g.globalAlpha = 1; } break; }
    case 'wave': { if (!m?._sg) break; const n = m._sg.length / 2, gap = e.gap ?? 140, t = (wall - e.t0) - 600; for (let i = -1; i < n; i++) { const lt = t - (i + 1) * gap; if (lt < 0 || lt > 700) continue; const px = (i < 0 ? m.rx : m._sg[i * 2]) * TS, py = (i < 0 ? m.ry : m._sg[i * 2 + 1]) * TS, f = lt / 700; g.globalAlpha = 1 - f; pring(g, px, py, 6 + 26 * ease(f), 2 * C, sk.hot); pring(g, px, py, 4 + 18 * ease(f), C, sk.glow); g.globalAlpha = 1; } break; }
    case 'breath': case 'spit': { const a = e.a ?? 0, ca = Math.cos(a), sa = Math.sin(a), hx = (m?.rx ?? e.x) * TS, hy = (m?.ry ?? e.y) * TS; for (let i = 0; i < 26; i++) { const s = ((wall / 360 + i / 26) % 1), L = s * 300, sp = (seeded(i) - 0.5) * 0.7 * s; g.globalAlpha = 1 - s * 0.7; cellAt(g, hx + Math.cos(a + sp) * L, hy - 12 + Math.sin(a + sp) * L * 0.8, i % 3 ? sk.glow : sk.hot, i % 4 ? 2 : 3); } g.globalAlpha = 1; pdisc(g, hx + ca * 26, hy - 12 + sa * 20, 8 + 3 * Math.sin(wall / 50), sk.glow); break; }
    case 'climb': { const f = ease(Math.min(1, k * 1.4)); for (let r = 0; r < 120 * f; r += C) { const w2 = 18 * (1 - r / 160); for (let s = -w2; s <= w2; s += C) if (((s + r) / C) % 3 === 0) { g.globalAlpha = 1 - k; cellAt(g, x + s + Math.sin(r * 0.1 + wall / 100) * 3, y - r, dirtCols[(s + r) & 3] ?? '#a8845a'); } } g.globalAlpha = 1; dust(20, 70, 90); break; }
    case 'crash': { if (k < 0.14) pdisc(g, x, y, 90 * (1 - k * 7), '#ffffff'); for (let r = 0; r < 4; r++) { g.globalAlpha = (1 - k) * 0.9; pring(g, x, y, (14 + r * 18) * ease(Math.min(1, k * 1.6)) * 2, r ? C : 3 * C, r % 2 ? dirtCols[0] : sk.glow); } g.globalAlpha = 1; dust(40, 150, 120); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, L = 120 * ease(Math.min(1, k * 2)); g.globalAlpha = 1 - k; pline(g, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.55, sk.glow); g.globalAlpha = 1; } break; }
    default: break;
  }
}
const seg2 = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
// the body coming apart from the head to the tail, chunk by chunk, in a chain of bursts
function drawDeath(g, e, k, wall) {
  const key = e.key, d = ENEMIES[key] ?? null, sk = SKIN[key] ?? { glow: '#ffb870', hot: '#ffffff', base: d?.color ?? '#886', dark: '#1a120c', light: '#ccc', acc: '#aaa', id: 'plain' }, n = e.p.length / 2, t = (wall - e.t0);
  for (let i = n - 1; i >= 0; i--) {
    const lt = t - i * 90, x = e.p[i * 2] * TS, y = e.p[i * 2 + 1] * TS, r = (e.r[i] ?? 0.6) * TS;
    if (lt < 0) { if (i > 0) drawSeg(g, x, y, r, i, n, sk, wall, false, 0); else pdisc(g, x, y - r * 0.5, r, sk.base); continue; }
    const f = clamp(lt / 900, 0, 1); if (f < 0.25) { g.globalAlpha = 1 - f * 4; pdisc(g, x, y - r * 0.5, r * (1 + f * 3), sk.hot); g.globalAlpha = 1; }
    g.globalAlpha = 1 - f; pring(g, x, y - r * 0.4, r * (0.8 + 2.4 * ease(f)), 2 * C, sk.glow); g.globalAlpha = 1;
    for (let j = 0; j < 7; j++) { const a = seeded(i * 7 + j) * TAU, v = 20 + seeded(i + j * 3) * 60; g.globalAlpha = 1 - f; cellAt(g, x + Math.cos(a) * v * f, y - r * 0.4 + Math.sin(a) * v * f * 0.7 + 50 * f * f, j % 3 ? sk.base : sk.glow, 3); } g.globalAlpha = 1;
  }
}
