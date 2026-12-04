// Boss hazards on the floor, in the game's own pixel art: a warning that fills up (ordered-dither fills and dashed pixel outlines), then a bright strike. Nothing here is a smooth vector shape:
// every fill is a scanline of art pixels in a Bayer dither, every outline is a stepped pixel line, and each element dresses the danger in its own little pixels (embers, frost glints, bubbles,
// sparks, dust, void motes, stars). Everything is drawn from the server's hazard records and the server clock, so what you see is exactly what will hurt (src/server/bosses.js has the geometry).
import { TS } from '../world.js';
import { ELEMENT_COLOR, orbPos } from '../server/bosses.js';
import { C, q, cellAt, pdisc, pline, parc } from './px.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seeded = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], PAT = new Map();
// a 4x4 ordered-dither tile in `col` with `lvl` (0..1) of its pixels lit, as a fill style
function pat(g, col, lvl) {
  if (lvl >= 0.97) return col; const n = Math.round(clamp(lvl, 0, 1) * 16), k = `${col}|${n}`; let p = PAT.get(k);
  if (!p) { const c = document.createElement('canvas'); c.width = c.height = 4 * C; const cg = c.getContext('2d'); cg.fillStyle = col; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (BAYER[y * 4 + x] < n) cg.fillRect(x * C, y * C, C, C); p = g.createPattern(c, 'repeat'); PAT.set(k, p); }
  return p;
}
const row = (g, y, x0, x1) => { const a = q(x0), b = q(x1); if (b > a) g.fillRect(a, y, b - a, C); };
// a filled disc / ring, one scanline of art pixels at a time
function disc(g, cx, cy, r, col, lvl = 1, r0 = 0) {
  if (r <= 0) return; g.fillStyle = pat(g, col, lvl);
  for (let y = q(cy - r); y <= cy + r; y += C) { const dy = y + 1 - cy; if (Math.abs(dy) > r) continue; const dx = Math.sqrt(r * r - dy * dy);
    if (r0 > 0 && Math.abs(dy) < r0) { const ix = Math.sqrt(r0 * r0 - dy * dy); row(g, y, cx - dx, cx - ix); row(g, y, cx + ix, cx + dx); } else row(g, y, cx - dx, cx + dx); }
}
// a convex polygon (rectangles, wedges), scanline filled
function poly(g, pts, col, lvl = 1) {
  g.fillStyle = pat(g, col, lvl); let y0 = 1e9, y1 = -1e9; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let y = q(y0); y <= y1; y += C) { const yy = y + 1; let a = 1e9, b = -1e9;
    for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) { const x = ax + ((yy - ay) / (by - ay)) * (bx - ax); a = Math.min(a, x); b = Math.max(b, x); } }
    if (b > a) row(g, y, a, b); }
}
// stepped pixel outline (dashed while it is only a warning)
function outline(g, pts, col, dashed, shift = 0, close = true) {
  g.fillStyle = col; const n = pts.length;
  for (let i = 0; i < (close ? n : n - 1); i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n], L = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(L / (C * 3))); for (let s = 0; s < steps; s++) { if (dashed && ((s + shift) & 1)) continue; const f0 = s / steps, f1 = (s + 1) / steps; pline(g, ax + (bx - ax) * f0, ay + (by - ay) * f0, ax + (bx - ax) * f1, ay + (by - ay) * f1, col); } }
}
function ringLine(g, cx, cy, r, col, thick, dashed, shift = 0) {
  if (!dashed) { parc(g, cx, cy, r, 0, TAU, thick, col); return; }
  const N = Math.max(8, Math.round((TAU * r) / (C * 7))); for (let i = 0; i < N; i += 2) parc(g, cx, cy, r, ((i + shift) / N) * TAU, ((i + 1 + shift) / N) * TAU, thick, col);
}
const rot = (x, y, a, lx, ly) => [x + lx * Math.cos(a) - ly * Math.sin(a), y + lx * Math.sin(a) + ly * Math.cos(a)];
const rectPts = (x, y, a, x0, x1, y0, y1) => [rot(x, y, a, x0, y0), rot(x, y, a, x1, y0), rot(x, y, a, x1, y1), rot(x, y, a, x0, y1)];

// the element's own little pixels, scattered over a danger area
function bits(g, el, x, y, r, t, hot, n = 9, seed = 0) {
  for (let i = 0; i < n; i++) {
    const a = seeded(i + seed) * TAU, rr = Math.sqrt(seeded(i * 3 + seed + 5)) * r * 0.9, ph = ((t / 700 + seeded(i + seed + 9) * 3) % 1), bx = x + Math.cos(a) * rr, by = y + Math.sin(a) * rr * 0.9;
    switch (el) {
      case 'fire': cellAt(g, bx, by - ph * 22, ph < 0.5 ? '#ffe08a' : ph < 0.8 ? '#ff8a2a' : '#a83218', 2); break;
      case 'ice': if (ph < 0.7) { cellAt(g, bx, by, '#ffffff'); if (ph < 0.35) { cellAt(g, bx - 2, by, '#bfe8ff'); cellAt(g, bx + 2, by, '#bfe8ff'); cellAt(g, bx, by - 2, '#bfe8ff'); cellAt(g, bx, by + 2, '#bfe8ff'); } } break;
      case 'poison': { const rr2 = 1 + ph * 3; g.fillStyle = '#d8ffb0'; for (let k = 0; k < 6; k++) { const aa = (k / 6) * TAU; g.fillRect(q(bx + Math.cos(aa) * rr2), q(by - ph * 10 + Math.sin(aa) * rr2), C, C); } break; }
      case 'void': cellAt(g, bx, by, ph < 0.5 ? '#c8a8ff' : '#3a1a68', 2); if (ph < 0.3) cellAt(g, bx, by, '#ffffff'); break;
      case 'storm': if (ph < 0.5) { pline(g, bx, by, bx + 6, by - 4, '#fff6a0'); pline(g, bx + 6, by - 4, bx + 2, by - 6, '#ffe36b'); } break;
      case 'earth': cellAt(g, bx, by - ph * 8 * (1 - ph), ph < 0.6 ? '#a8845a' : '#5a4228', 2); break;
      case 'holy': if (ph < 0.8) { cellAt(g, bx, by - ph * 10, '#fff6c0'); cellAt(g, bx - 2, by - ph * 10, '#ffe36b'); cellAt(g, bx + 2, by - ph * 10, '#ffe36b'); cellAt(g, bx, by - 2 - ph * 10, '#ffe36b'); } break;
      default: cellAt(g, bx, by - ph * 10, hot ? '#ffffff' : '#ffb870');
    }
  }
}

export function drawHazards(g, haz, now, t) {
  if (!haz?.length) return;
  g.save(); g.imageSmoothingEnabled = false;
  for (const h of haz) {
    if (now < h.ws - 40) continue;
    const col = ELEMENT_COLOR[h.el] ?? '#ff7a3a', warning = now < h.we, p = clamp((now - h.ws) / Math.max(1, h.we - h.ws), 0, 1), x = h.x * TS, y = h.y * TS, flick = (t / 55 + h.id) % 2 < 1 ? 1 : 0.8, shift = Math.floor(t / 160) & 1;
    const fill = warning ? 0.12 + 0.26 * p : 0.78 * flick, edge = warning ? col : '#ffffff', hot = !warning;
    switch (h.k) {
      case 'circle': {
        const R = h.r * TS; disc(g, x, y, R, col, fill);
        if (warning) { disc(g, x, y, R * p, col, 0.34); } else { disc(g, x, y, R * 0.55, '#ffffff', 0.45 * flick); }
        ringLine(g, x, y, R, edge, C, warning, shift); if (warning && !h.tl) ringLine(g, x, y, Math.max(C, R * p), col, C, false);
        bits(g, h.el, x, y, R, t, hot, Math.min(16, 5 + Math.round(h.r * 3)), h.id); break;
      }
      case 'donut': {
        const R = h.r * TS, r0 = h.r0 * TS; disc(g, x, y, R, col, fill, r0); ringLine(g, x, y, R, edge, C, warning, shift); ringLine(g, x, y, r0, warning ? '#8cffaa' : '#4fb86a', C, false);
        if (warning) ringLine(g, x, y, r0 + (R - r0) * p, col, 2 * C, false); bits(g, h.el, x, y, R, t, hot, 18, h.id); break;
      }
      case 'beams': {
        const t0 = (now - h.ws) / 1000, L = h.len * TS, Wd = h.w * TS;
        for (let i = 0; i < h.n; i++) {
          const a = h.a + (i / h.n) * TAU + h.spin * t0, pts = rectPts(x, y, a, 0, L, -Wd / 2, Wd / 2);
          poly(g, pts, col, warning ? 0.1 + 0.16 * p : 0.62 * flick); outline(g, pts, edge, warning, shift);
          if (hot) { const c0 = rot(x, y, a, 0, 0), c1 = rot(x, y, a, L, 0); pline(g, c0[0], c0[1], c1[0], c1[1], '#ffffff', 1); for (let k = 0; k < 7; k++) { const s = (((t / 220 + k / 7) % 1) * L), pp = rot(x, y, a, s, (seeded(k + h.id) - 0.5) * Wd * 0.7); cellAt(g, pp[0], pp[1], k % 2 ? '#ffffff' : col, 2); } }
        }
        pdisc(g, x, y, 14, shade2(col), 0); pdisc(g, x, y, 10, col); pdisc(g, x, y, 5, '#ffffff'); break;
      }
      case 'line': {
        const L = h.len * TS, Wd = h.w * TS, pts = rectPts(x, y, h.a, 0, L, -Wd / 2, Wd / 2);
        poly(g, pts, col, warning ? 0.1 + 0.18 * p : 0.66 * flick); outline(g, pts, edge, warning, shift);
        if (warning) poly(g, rectPts(x, y, h.a, 0, L * p, -Wd / 2, Wd / 2), col, 0.26);
        else { const c0 = rot(x, y, h.a, 0, 0), c1 = rot(x, y, h.a, L, 0); pline(g, c0[0], c0[1], c1[0], c1[1], '#ffffff'); }
        // chevrons running down the lane tell you which way it will come
        for (let k = 0; k < 9; k++) { const s = (((warning ? p * 0.6 : t / 500) + k / 9) % 1) * L, c0 = rot(x, y, h.a, s, 0), a1 = rot(x, y, h.a, s - 8, -7), a2 = rot(x, y, h.a, s - 8, 7); pline(g, a1[0], a1[1], c0[0], c0[1], warning ? col : '#ffffff'); pline(g, a2[0], a2[1], c0[0], c0[1], warning ? col : '#ffffff'); }
        bits(g, h.el, x + Math.cos(h.a) * L * 0.5, y + Math.sin(h.a) * L * 0.5, Math.min(L * 0.5, 200), t, hot, 10, h.id); break;
      }
      case 'cone': {
        const R = h.len * TS, pts = [[x, y]]; for (let i = 0; i <= 12; i++) { const a = h.a - h.arc / 2 + (h.arc * i) / 12; pts.push([x + Math.cos(a) * R, y + Math.sin(a) * R]); }
        poly(g, pts, col, fill); outline(g, pts, edge, warning, shift);
        if (warning) { const p2 = [[x, y]]; for (let i = 0; i <= 12; i++) { const a = h.a - h.arc / 2 + (h.arc * i) / 12; p2.push([x + Math.cos(a) * R * p, y + Math.sin(a) * R * p]); } poly(g, p2, col, 0.3); }
        bits(g, h.el, x + Math.cos(h.a) * R * 0.55, y + Math.sin(h.a) * R * 0.55, R * 0.4, t, hot, 12, h.id); break;
      }
      case 'wall': {
        const run = h.speed * (h.ae - h.we) / 1000, ph = warning ? 0 : h.speed * (now - h.we) / 1000, hs = h.span * TS / 2;
        outline(g, rectPts(x, y, h.a, 0, run * TS, -hs, hs), col, true, shift); poly(g, rectPts(x, y, h.a, 0, run * TS, (h.gapAt - h.gapW / 2) * TS, (h.gapAt + h.gapW / 2) * TS), '#8cffaa', 0.2);
        const wx = ph * TS - h.w * TS / 2, WW = h.w * TS, seg = (a0, a1) => { const pts = rectPts(x, y, h.a, wx, wx + WW, a0 * TS, a1 * TS); poly(g, pts, col, warning ? 0.14 + 0.24 * p : 0.8 * flick); outline(g, pts, edge, warning, shift); if (hot) bits(g, h.el, (pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2, WW * 1.5, t, true, 6, h.id); };
        seg(-h.span / 2, h.gapAt - h.gapW / 2); seg(h.gapAt + h.gapW / 2, h.span / 2); break;
      }
      case 'spots': {
        const R = h.r * TS; g.fillStyle = pat(g, col, warning ? 0.08 + 0.3 * p : 0.6 * flick);
        for (let yy = q(y - R); yy <= y + R; yy += C) { const ivs = []; for (const [sx, sy, sr] of h.safe) { const dy = yy + 1 - sy * TS; if (Math.abs(dy) < sr * TS) { const dx = Math.sqrt((sr * TS) ** 2 - dy * dy); ivs.push([sx * TS - dx, sx * TS + dx]); } } ivs.sort((a, b) => a[0] - b[0]); let cx0 = x - R; for (const [a, b] of ivs) { if (a > cx0) row(g, yy, cx0, a); cx0 = Math.max(cx0, b); } if (cx0 < x + R) row(g, yy, cx0, x + R); }
        for (const [sx, sy, sr] of h.safe) { ringLine(g, sx * TS, sy * TS, sr * TS, shift ? '#b8ffcc' : '#5fe88a', 2 * C, false); disc(g, sx * TS, sy * TS, sr * TS, '#8cffaa', 0.14); }
        break;
      }
      case 'tiles': {
        const S = h.size * TS, X0 = x - (h.cols * S) / 2, Y0 = y - (h.rows * S) / 2;
        for (let cy = 0; cy < h.rows; cy++) for (let cx = 0; cx < h.cols; cx++) { const bad = h.bad.includes(cy * h.cols + cx), px = X0 + cx * S, py = Y0 + cy * S; if (bad) { g.fillStyle = pat(g, col, warning ? 0.1 + 0.3 * p : 0.78 * flick); g.fillRect(q(px) + C, q(py) + C, q(S) - 2 * C, q(S) - 2 * C); g.fillStyle = edge; g.fillRect(q(px), q(py), q(S), C); g.fillRect(q(px), q(py + S) - C, q(S), C); g.fillRect(q(px), q(py), C, q(S)); g.fillRect(q(px + S) - C, q(py), C, q(S)); if (hot) bits(g, h.el, px + S / 2, py + S / 2, S * 0.4, t, true, 3, cx * 7 + cy); } else { g.fillStyle = pat(g, '#8cffaa', 0.1); g.fillRect(q(px) + C, q(py) + C, q(S) - 2 * C, q(S) - 2 * C); } }
        break;
      }
      case 'orb': {
        const o = orbPos(h, now), ox = o.x * TS, oy = o.y * TS, r = h.r * TS;
        if (warning && h.go !== undefined) for (let i = 1; i <= 14; i++) if (i % 2) cellAt(g, ox + Math.cos(h.go) * i * 20, oy + Math.sin(h.go) * i * 20, col);
        pdisc(g, ox, oy, r * 1.5, col, 1); pdisc(g, ox, oy, r * 1.15, '#ffffff', 1); pdisc(g, ox, oy, r * 0.9, col); pdisc(g, ox - 2, oy - 2, Math.max(2, r * 0.4), '#ffffff');
        for (let i = 0; i < 4; i++) { const a = t / 120 + i * 1.57; cellAt(g, ox + Math.cos(a) * r * 1.7, oy + Math.sin(a) * r * 1.7, '#ffffff'); } break;
      }
      case 'ring': {
        if (warning) { ringLine(g, x, y, 1.4 * TS * (0.4 + p), col, 2 * C, false); break; }
        const r = h.speed * (now - h.we) / 1000 * TS; if (r > h.r * TS) break; const w = h.w * TS;
        disc(g, x, y, r + w / 2, col, 0.85 * flick, Math.max(0, r - w / 2)); ringLine(g, x, y, r + w / 2, '#ffffff', C, false); bits(g, h.el, x, y, r, t, true, 10, h.id); break;
      }
      case 'closing': {
        const k = warning ? 0 : clamp((now - h.we) / (h.ae - h.we), 0, 1), r = (h.r + (h.r1 - h.r) * k) * TS, R = 26 * TS;
        g.fillStyle = pat(g, col, warning ? 0.03 + 0.06 * p : 0.2 * flick);
        for (let yy = q(y - R); yy <= y + R; yy += C) { const dy = yy + 1 - y; if (Math.abs(dy) < r) { const dx = Math.sqrt(r * r - dy * dy); row(g, yy, x - R, x - dx); row(g, yy, x + dx, x + R); } else row(g, yy, x - R, x + R); }
        ringLine(g, x, y, r, edge, 2 * C, warning, shift); ringLine(g, x, y, r - 2 * C, col, C, false); break;
      }
      case 'lanecircle': {   // a full circle of danger with one straight SAFE lane through it
        const R = h.r * TS, s = Math.sin(h.a), c = Math.cos(h.a), hw = (h.w * TS) / 2; g.fillStyle = pat(g, col, fill);
        for (let yy = q(y - R); yy <= y + R; yy += C) { const dy = yy + 1 - y; if (Math.abs(dy) > R) continue; const dx = Math.sqrt(R * R - dy * dy); let a0 = -Infinity, b0 = Infinity;
          if (Math.abs(s) < 0.02) { if (Math.abs(dy * c) <= hw) continue; } else { const e1 = (dy * c - hw) / s, e2 = (dy * c + hw) / s; a0 = Math.min(e1, e2); b0 = Math.max(e1, e2); }
          const lo = Math.max(-dx, a0), hi = Math.min(dx, b0); if (a0 === -Infinity) row(g, yy, x - dx, x + dx); else { if (lo > -dx) row(g, yy, x - dx, x + lo); if (hi < dx) row(g, yy, x + hi, x + dx); } }
        ringLine(g, x, y, R, edge, C, warning, shift); const l0 = rot(x, y, h.a, -R, 0), l1 = rot(x, y, h.a, R, 0), sh = shift ? '#b8ffcc' : '#5fe88a';
        poly(g, rectPts(x, y, h.a, -R, R, -hw, hw), '#8cffaa', 0.16); outline(g, rectPts(x, y, h.a, -R, R, -hw, hw), sh, false); void l0; void l1;
        if (warning) ringLine(g, x, y, R * p, col, C, false); bits(g, h.el, x, y, R, t, hot, 14, h.id); break;
      }
      default: break;
    }
  }
  g.restore();
}
const shade2 = (hexc) => { const n = parseInt(hexc.slice(1), 16); return `rgb(${(n >> 16) * 0.5 | 0},${((n >> 8) & 255) * 0.5 | 0},${(n & 255) * 0.5 | 0})`; };
