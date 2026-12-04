// BOSS PRESENCE — how the raid bosses look and move. A raid boss is MASSIVE (its sprite is drawn `big` times larger), stands in an aura of its element, rises out of the
// ground when it first appears, has a different body animation for every kind of attack it winds up (rear up and slam, crouch and lunge, levitate and charge, lean back and spit),
// a casting pose with a ring of runes, a shield bubble, a reflect glow, an enrage flicker, cracks when it is exposed, flashes and shockwaves at every phase, beams between
// twins, a blackout veil, roots round the raiders it holds, and a death sequence of its own. Everything is pure drawing: the server decides what happens.
import { G } from './state.js';
import { TS } from '../world.js';
import { ENEMIES } from '../data.js';
import { C, q, cellAt, pdisc, pring, pline, hash, shade } from './px.js';
import { monsterSprite } from './sprites.js';
import { elementOf, ELEMENT_COLOR } from '../elements.js';

const ease = (k) => k * k * (3 - 2 * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FLOAT = new Set(['wisp', 'comet', 'stormcloud', 'seraph', 'wyvern', 'owl', 'harpy', 'jelly', 'lantern', 'bat', 'moth', 'unwritten', 'mirror', 'phoenix']);
const SLAM = new Set(['smash', 'slam', 'stomp', 'colossus_stomp', 'world_slam', 'void_slam', 'root_lash']), LUNGE = new Set(['lunge', 'bite', 'claw', 'gore', 'flick']);
const bossCol = (d) => ELEMENT_COLOR[elementOf(d.color)] ?? '#ffd870';
// a filled, flat ellipse in whole art pixels (shadows, ground glows)
function pellipse(g, cx, cy, rx, ry, col) { g.fillStyle = col; for (let y = -ry; y <= ry; y += C) { const w = Math.round((rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2))) / C) * C; if (w > 0) g.fillRect(q(cx - w), q(cy + y), w * 2, C); } }
const rgba = (hexc, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hexc); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(255,255,255,${a})`; };

// ═══ the body ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// Draws the boss `mb` (a snapshot entry) standing at its feet; returns the y of the top of its head (for the name tag). `shake(m)` shakes the screen, `pushFx(e)` adds an effect.
export function drawBoss(g, mb, d, t, shake, pushFx) {
  const S = d.big ?? 1, col = bossCol(d), el = elementOf(d.color), now = performance.now(), moving = Math.abs(mb.vx ?? 0) + Math.abs(mb.vy ?? 0) > 0.004;
  const X = q(mb.rx * TS), Y = q(mb.ry * TS) + 8, fr = Math.floor(t / (moving ? 170 : 420)) % 2, seed = mb.id * 7.13;
  mb._born ??= now; const age = now - mb._born, ent = clamp(age / 2600, 0, 1), entering = ent < 1 && mb.bo !== 0;
  let base = monsterSprite(d.shape, d.color, fr, false); if ((mb.face ?? 1) < 0) base = flipped(base);
  const W0 = base.width * C * S, H0 = base.height * C * S;
  // ── pose: idle breathing, and a different move for every kind of wind-up ──
  let sx = 1 + 0.012 * Math.sin(t / 700 + seed), sy = 1 - 0.02 * Math.sin(t / 700 + seed), lift = FLOAT.has(d.shape) ? 10 * S + Math.sin(t / 600 + seed) * 4 * S : 0, ox = 0, glow = 0, jitter = 0;
  const w = mb.w; let antic = 0, strike = 0, kind = '';
  if (w) { kind = w.k; const p = clamp(w.p, 0, 1); antic = ease(clamp(p / 0.72, 0, 1)); strike = p >= 0.72 ? (p - 0.72) / 0.28 : 0;
    if (SLAM.has(kind)) { sy += 0.16 * antic - 0.34 * ease(strike); sx += -0.06 * antic + 0.14 * ease(strike); lift += antic * 9 * S * (1 - strike); }
    else if (LUNGE.has(kind)) { sy -= 0.10 * antic; sx += 0.08 * antic; ox = Math.cos(w.a ?? 0) * 16 * S * ease(strike) * (strike < 1 ? 1 : 0); }
    else { lift += antic * 12 * S * (1 - strike * 0.6); sy += 0.06 * antic; sx -= 0.03 * antic; }
    glow = antic * (0.35 + 0.25 * Math.sin(t / 60)); if (strike > 0 && !mb._struck) { mb._struck = true; shake?.(0.5 + S * 0.15); if (SLAM.has(kind)) pushFx({ k: 'bfx', kind: 'slam', t0: now, dur: 900, x: mb.rx, y: mb.ry, c: col }); } if (strike === 0) mb._struck = false; }
  else mb._struck = false;
  if (mb.ca) { lift += 8 * S + Math.sin(t / 240) * 3 * S; glow = Math.max(glow, 0.3 + 0.2 * Math.sin(t / 90)); }
  if (mb.en) jitter = 1.5;
  if (mb.sn) { sx *= 0.96; ox += Math.sin(t / 50) * 2; }
  // ── movement: a leap goes up in an arc (or off into the sky and comes down on the mark), a charge leans into the run, a blink fades back in ──
  let sk = 1, gone = false, alpha = 1; const charging = !!mb.dh, fdir = (mb.face ?? 1) < 0 ? -1 : 1;
  if (mb.lp != null) { const L = clamp(mb.lp, 0, 1);
    if (mb.lh === 'drop') { const up = L < 0.4, h = up ? ease(L / 0.4) : 1 - ease((L - 0.4) / 0.6);   // up and out of sight (0..0.4), then it falls on the marked ground
      lift += h * (H0 + 140); sy += 0.16 * h; sx -= 0.07 * h; sk = 1 - 0.7 * h; gone = h > 0.985;
      if (L < 0.12) { const c = 1 - L / 0.12; sy -= 0.2 * c; sx += 0.1 * c; }                          // the crouch before it springs
      if (!up && L > 0.9) { const s2 = (L - 0.9) / 0.1; sy -= 0.22 * s2; sx += 0.14 * s2; } }         // and the squash as it lands
    else { const h = Math.sin(L * Math.PI); lift += h * 48 * S; sk = 1 - 0.3 * h; sy += 0.07 * h; sx -= 0.03 * h;   // an arc across the room
      if (L < 0.16) { const c = 1 - L / 0.16; sy -= 0.16 * c; sx += 0.08 * c; } else if (L > 0.86) { const s2 = (L - 0.86) / 0.14; sy -= 0.16 * s2; sx += 0.1 * s2; } } }
  if (charging) { sx += 0.09; sy -= 0.07; ox += fdir * 5 * S; if (!FLOAT.has(d.shape)) lift += Math.abs(Math.sin(t / 60)) * 3 * S; }
  if (mb._blinkAt) { const ba = (now - mb._blinkAt) / 460; if (ba < 1) { alpha = ease(clamp(ba * 1.3, 0, 1)); const kk = 1 - ease(ba); sy += 0.28 * kk; sx -= 0.22 * kk; } else mb._blinkAt = 0; }
  const dw = Math.round(W0 * sx), dh = Math.round(H0 * sy), px = q(X + ox - dw / 2) + (jitter ? Math.round((Math.random() - 0.5) * 2 * jitter) * C : 0), py = q(Y - dh - lift);
  // ── ground: shadow, aura, runes ──
  pellipse(g, X, Y - 2, W0 * 0.42 * sk, 10 * S * sk, 'rgba(0,0,0,.32)'); pellipse(g, X, Y - 2, W0 * 0.34 * sk, 7 * S * sk, 'rgba(0,0,0,.25)');
  const pulse = 0.5 + 0.5 * Math.sin(t / 500 + seed);
  pellipse(g, X, Y - 2, W0 * (0.62 + 0.04 * pulse), 12 * S, rgba(col, 0.10 + 0.05 * pulse)); pellipse(g, X, Y - 2, W0 * 0.5, 9 * S, rgba(col, 0.10));
  for (let i = 0; i < 3; i++) { const k = ((t / 1800 + i / 3) % 1); g.globalAlpha = (1 - k) * 0.6; pring(g, X, Y - 2, Math.round((W0 * 0.45 + k * W0 * 0.55) / C) * C, C, col); g.globalAlpha = 1; }
  const runes = mb.ca ? 10 : 6; for (let i = 0; i < runes; i++) { const a = t / (mb.ca ? 500 : 1800) + (i / runes) * 6.283; cellAt(g, X + Math.cos(a) * W0 * 0.56, Y - 2 + Math.sin(a) * 11 * S * 0.8, i % 2 ? col : shade(col, 0.6), 2); }
  // ── back effects ──
  if (el === 'holy') for (let i = 0; i < 8; i++) { const a = t / 3000 + (i / 8) * 6.283; g.globalAlpha = 0.22; pline(g, X, Y - dh * 0.55 - lift, X + Math.cos(a) * W0 * 1.3, Y - dh * 0.55 - lift + Math.sin(a) * H0 * 0.8, col, 3); g.globalAlpha = 1; }
  if (el === 'void') { for (let r = 3; r >= 1; r--) { g.globalAlpha = 0.16; pdisc(g, X, Y - dh * 0.5 - lift, Math.round(W0 * 0.28 * r / C) * C, shade(col, 0.4 + r * 0.1), 1); g.globalAlpha = 1; } }
  // ── the body (with the rise from the ground on the way in) ──
  if (entering) {
    if (age < 120 && !mb._intro) { mb._intro = true; shake?.(0.9); pushFx({ k: 'bfx', kind: 'intro', t0: now, dur: 1600, x: mb.rx, y: mb.ry, c: col, s: S }); }
    const rev = ease(ent); if (rev < 0.02) { return Y - 10; }
    const sh = Math.max(1, Math.round(base.height * rev)), srcY = base.height - sh, drawH = Math.round(dh * rev);
    g.drawImage(base, 0, srcY, base.width, sh, px, q(Y - drawH), dw, drawH);
    for (let i = 0; i < 16; i++) { const k = ((age / 900 + hash(i, 3, 1)) % 1), sx2 = X + (hash(i, 9, 2) - 0.5) * W0 * 0.9, sy2 = Y - k * 70 * S * 0.4; g.globalAlpha = (1 - k) * (1 - ent); cellAt(g, sx2, sy2, i % 3 ? '#8a7a6a' : '#c8b8a0', 2); g.globalAlpha = 1; }
  } else {
    if (charging) { const mx = mb.vx ?? 0, my = mb.vy ?? 0, n = Math.hypot(mx, my) || 1, tb = tintOf(base, col);   // it is running: afterimages smeared behind it and dust kicked up at its feet
      for (let i = 3; i >= 1; i--) { g.globalAlpha = 0.34 - i * 0.07; g.drawImage(i % 2 ? tb : base, px - Math.round(mx / n * i * 11 * S / C) * C, py - Math.round(my / n * i * 7 * S / C) * C, dw, dh); } g.globalAlpha = 1;
      if (!FLOAT.has(d.shape)) for (let i = 0; i < 9; i++) { const k2 = ((t / 380 + hash(i, 5, 2)) % 1); g.globalAlpha = (1 - k2) * 0.75; cellAt(g, X - mx / n * (6 + k2 * 40) * S + (hash(i, 6, 2) - 0.5) * 14 * S, Y - 2 - k2 * 16 * S, i % 2 ? '#b8a88c' : '#8a7a66', 2 + (i % 3 ? 0 : 1)); g.globalAlpha = 1; } }
    if (mb.lp != null && (mb.lh === 'arc' || mb.lh === 'drop')) { const L = clamp(mb.lp, 0, 1), edge = mb.lh === 'drop' ? (L > 0.9 ? (L - 0.9) / 0.1 : 0) : (L < 0.2 ? 1 - L / 0.2 : L > 0.84 ? (L - 0.84) / 0.16 : 0);   // dust ring where it takes off and lands
      if (edge > 0) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = (0.2 + edge * 0.5 + (mb.lh === 'drop' && L > 0.9 ? (L - 0.9) * 6 : 0)) * W0 * 0.5; g.globalAlpha = 0.7 * edge; cellAt(g, X + Math.cos(a) * r, Y - 2 + Math.sin(a) * r * 0.35 - edge * 4, i % 2 ? '#c8b8a0' : '#8a7a6a', 3); g.globalAlpha = 1; }
      if (mb.lh === 'drop' && L > 0.45 && L < 0.9) for (let i = 0; i < 6; i++) { const k2 = (t / 260 + hash(i, 7, 3)) % 1; g.globalAlpha = 0.5 * (1 - k2); pline(g, X + (hash(i, 8, 3) - 0.5) * W0 * 0.7, Y - 2 - 40 * S - k2 * (H0 + 60) * 0.5 * (1 - L) * 3, X + (hash(i, 8, 3) - 0.5) * W0 * 0.7, Y - 2 - 40 * S - k2 * (H0 + 60) * 0.5 * (1 - L) * 3 - 26 * S, col, 2); g.globalAlpha = 1; } }
    if (!gone) { g.globalAlpha = alpha; g.drawImage(base, px, py, dw, dh); g.globalAlpha = 1; }
    if (mb.fl) { g.globalAlpha = 0.5; g.drawImage(monsterSprite(d.shape, d.color, fr, true), px, py, dw, dh); g.globalAlpha = 1; }
    if (glow > 0.02) { g.globalAlpha = Math.min(0.7, glow); g.drawImage(monsterSprite(d.shape, d.color, fr, true), px, py, dw, dh); g.globalAlpha = 1; }
    if (mb.en) { g.globalAlpha = 0.18 + 0.12 * Math.sin(t / 70); g.fillStyle = '#ff2a1a'; g.drawImage(tintOf(base, '#ff2a1a'), px, py, dw, dh); g.globalAlpha = 1; }
  }
  const top = py;
  // adornments that set a boss apart from the others of its shape: a crown for the kings, a halo for the angelic
  if (d.adorn && !entering) { const hx = X + ox, hy = py + 2 * S, wv = Math.round(W0 * 0.26 / C) * C;
    if (d.adorn === 'crown') { const gold = d.color === '#ffffff' ? '#ffffff' : '#ffd84a'; g.fillStyle = shade(gold, 0.6); g.fillRect(q(hx - wv / 2), q(hy - 3 * C * S / 2), wv, 3 * C * S / 2); g.fillStyle = gold; g.fillRect(q(hx - wv / 2), q(hy - 3 * C * S / 2), wv, C); for (let i = 0; i < 5; i++) { const sx2 = hx - wv / 2 + (i / 4) * (wv - C * 2), hh = (i % 2 ? 4 : 7) * S; g.fillStyle = gold; g.fillRect(q(sx2), q(hy - 3 * C * S / 2 - hh), C * 2, hh); cellAt(g, sx2, hy - 3 * C * S / 2 - hh - C, '#ffffff'); } g.globalAlpha = 0.25 + 0.15 * Math.sin(t / 200); pdisc(g, hx, hy - 8 * S, Math.round(wv * 0.9 / C) * C, gold, 1); g.globalAlpha = 1; }
    else if (d.adorn === 'halo') { const r = Math.round(W0 * 0.2 / C) * C, hy2 = hy - 10 * S + Math.sin(t / 500) * 3; g.globalAlpha = 0.35; pring(g, hx, hy2, r + C * 2, C * 3, '#fff0a0'); g.globalAlpha = 1; pring(g, hx, hy2, r, C * 2, '#fff8c8'); for (let i = 0; i < 6; i++) { const a = t / 700 + (i / 6) * 6.283; cellAt(g, hx + Math.cos(a) * (r + C), hy2 + Math.sin(a) * (r + C) * 0.45, '#ffffff', 1); } } }
  // ── front effects: element particles ──
  const cx = X + ox, cy = Y - dh * 0.5 - lift, N = 12 + 3 * S;
  for (let i = 0; i < N; i++) {
    const ph = ((t / (el === 'storm' ? 700 : 1500) + hash(i, 1, 5)) % 1), rx = (hash(i, 2, 5) - 0.5) * W0 * 0.95;
    if (el === 'fire') { g.globalAlpha = 1 - ph; cellAt(g, cx + rx * (1 - ph * 0.4), Y - lift - ph * H0 * 1.05, ph < 0.4 ? '#ffe36b' : ph < 0.7 ? '#ff9a2e' : '#e0451e', i % 3 ? 2 : 3); g.globalAlpha = 1; }
    else if (el === 'ice') { g.globalAlpha = 1 - ph * 0.6; cellAt(g, cx + rx + Math.sin(t / 400 + i) * 6, Y - lift - H0 * 1.15 + ph * H0 * 1.2, i % 2 ? '#ffffff' : '#bfe8ff', i % 3 ? 2 : 3); g.globalAlpha = 1; }
    else if (el === 'void') { const a = t / 700 + (i / N) * 6.283 * 2, r = (1 - ph) * W0 * 0.75; g.globalAlpha = ph < 0.2 ? ph * 5 : 1 - ph * 0.5; cellAt(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, i % 2 ? col : '#e0d0ff', 2); g.globalAlpha = 1; }
    else if (el === 'storm') { if (i < 3) { const bt = Math.floor(t / 420) + i * 7, bx = cx + (hash(bt, i, 3) - 0.5) * W0 * 1.2, k = (t % 420) / 420; if (k < 0.5) { let lx = bx + (hash(bt, 4, 4) - 0.5) * 20, ly = Y - H0 * 1.6; for (let sgm = 0; sgm < 7; sgm++) { const nx = lx + (hash(bt, sgm, 6) - 0.5) * 18, ny = ly + (H0 * 1.6) / 7; pline(g, lx, ly, nx, ny, sgm % 2 ? '#ffffff' : col, 2); lx = nx; ly = ny; } } } }
    else if (el === 'earth') { const a = t / 1200 + (i / N) * 6.283; cellAt(g, cx + Math.cos(a) * W0 * 0.65, Y - lift - 10 - (Math.sin(a * 2 + i) * 0.5 + 0.5) * H0 * 0.5, i % 2 ? '#8a7050' : '#c8a060', 3); }
    else if (el === 'poison') { g.globalAlpha = 1 - ph; pring(g, cx + rx, Y - lift - ph * H0 * 1.0, 2 + Math.round(ph * 4) * C / 2, C, i % 2 ? '#7aff6a' : '#d8ff9a'); g.globalAlpha = 1; }
    else { g.globalAlpha = 1 - ph; cellAt(g, cx + rx, Y - lift - ph * H0 * 1.1, i % 2 ? '#fff4b0' : '#ffffff', 2); g.globalAlpha = 1; }
  }
  // converging charge during a wind-up
  if (w && antic > 0.05 && strike === 0) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + t / 300, r = (1 - antic) * W0 * 0.8 + 6; g.globalAlpha = antic; cellAt(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, i % 2 ? col : '#ffffff', 2); g.globalAlpha = 1; }
  // shield bubble, reflect spikes, exposed cracks
  if (mb.im) { for (let r = 0; r < 3; r++) { g.globalAlpha = 0.5 - r * 0.12; pring(g, cx, cy, Math.round((W0 * 0.55 + r * 6 + Math.sin(t / 300 + r) * 3) / C) * C, C, r % 2 ? '#bfe8ff' : '#7fb8ff'); } g.globalAlpha = 0.08; pdisc(g, cx, cy, Math.round(W0 * 0.55 / C) * C, '#9ad8ff', 1); g.globalAlpha = 1; for (let i = 0; i < 8; i++) { const a = t / 600 + (i / 8) * 6.283; cellAt(g, cx + Math.cos(a) * W0 * 0.57, cy + Math.sin(a) * W0 * 0.57, '#ffffff', 2); } }
  if (mb.rf) for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + t / 900, r0 = W0 * 0.5, r1 = W0 * (0.62 + 0.08 * Math.sin(t / 90 + i)); pline(g, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.9, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.9, i % 2 ? '#ffb0b0' : '#ff5a5a', 2); }
  if (mb.vu) for (let i = 0; i < 5; i++) { const a = i * 1.26 + seed, r = W0 * 0.2 * (1 + hash(i, 4, 1)), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8, k = 0.6 + 0.4 * Math.sin(t / 110 + i); g.globalAlpha = k; for (let j = 0; j < 4; j++) pline(g, x, y, x + Math.cos(j * 1.57 + t / 500) * 9, y + Math.sin(j * 1.57 + t / 500) * 9, '#ff9ad5', 2); pdisc(g, x, y, C * 2, '#ffffff'); g.globalAlpha = 1; }
  return top - 4;
}
const flips = new Map(), tints = new Map();
function flipped(spr) { let f = flips.get(spr); if (!f) { f = document.createElement('canvas'); f.width = spr.width; f.height = spr.height; const c = f.getContext('2d'); c.imageSmoothingEnabled = false; c.translate(spr.width, 0); c.scale(-1, 1); c.drawImage(spr, 0, 0); flips.set(spr, f); } return f; }
function tintOf(spr, color) { const key = `${color}`; let m = tints.get(spr); if (!m) tints.set(spr, (m = new Map())); let f = m.get(key); if (!f) { f = document.createElement('canvas'); f.width = spr.width; f.height = spr.height; const c = f.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(spr, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, f.width, f.height); m.set(key, f); } return f; }

// ═══ effects (drawn above everything by fx.js) ═════════════════════════════════════════════════════════════════════════════════════════════
const bossColor = (e) => e.c ?? (() => { const m = G.mobs.get(e.id); const d = m && ENEMIES[m.k]; return d ? bossCol(d) : '#ffd870'; })();

// ── the signature attacks' own effects: the same few shapes, dressed in each boss's materials (stone and sparks, embers, frost, spores, rot, brine, ink, sand, gold, gears, starlight...) ──
const TH = { stone: ['#8a8478', '#c8c0b0', '#4a463e', '#ffe9a8'], flame: ['#ff8a2a', '#ffe08a', '#7a2a10', '#ffffff'], ice: ['#bfe8ff', '#ffffff', '#4a78b8', '#8ac8ff'], void: ['#a060ff', '#e0c8ff', '#3a1a6a', '#ff9ad5'], web: ['#d8d8e8', '#ffffff', '#6a6a88', '#8a5aa8'], storm: ['#ffe36b', '#ffffff', '#6a5a1a', '#8ac8ff'],
  bone: ['#e8e0d0', '#ffffff', '#7a705a', '#9ae06a'], leaf: ['#5fae4a', '#bfe88a', '#2a5a22', '#c89a4a'], spore: ['#c89ad8', '#f0d8ff', '#5a3a6a', '#9ae06a'], rot: ['#8a9a3a', '#cfe06a', '#3a4a1a', '#6a4a2a'], brine: ['#4aa8b8', '#bff4f0', '#1a4a5a', '#e8d8a0'],
  wave: ['#3ac8e0', '#e0ffff', '#1a5a8a', '#ff9ad5'], ink: ['#6a4aa8', '#c8b0ff', '#0a0814', '#ffffff'], crystal: ['#8ad8ff', '#ffffff', '#3a6aa8', '#e0a0ff'], sand: ['#d8b868', '#fff0b0', '#7a5a28', '#c8402f'], gold: ['#ffd36a', '#fff8d0', '#8a5a10', '#ffffff'],
  gear: ['#c89a5a', '#fff0c8', '#5a4228', '#8ac8ff'], star: ['#ffe9a8', '#ffffff', '#6a5ab8', '#b08aff'], coral: ['#ff8a9a', '#ffe0e8', '#8a3a4a', '#40d0e0'] };
function drawSig(g, e, k, wall) {
  const c = TH[e.th] ?? TH.stone, x = (e.x ?? 0) * TS, y = (e.y ?? 0) * TS + 4, f = 1 - k, ek = ease(Math.min(1, k * 1.5)), bit = (px, py, i, s2 = 2) => { g.globalAlpha = f; cellAt(g, px, py, c[i % 4 === 3 ? 3 : i % 3], s2); g.globalAlpha = 1; };
  switch (e.sh) {
    case 'crater': { if (k < 0.16) pdisc(g, x, y, 70 * (1 - k * 6), c[1], 1); for (let r = 0; r < 3; r++) { g.globalAlpha = f * 0.85; pring(g, x, y, (10 + r * 16) * ek * 1.7, r ? C : 2 * C, r % 2 ? c[0] : c[1]); g.globalAlpha = 1; }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + hash(i, 3, 1), L = (24 + hash(i, 5, 2) * 40) * ek; g.globalAlpha = f; pline(g, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.6, c[2]); g.globalAlpha = 1; }
      for (let i = 0; i < 22; i++) { const a = hash(i, 7, 3) * 6.283, v = (30 + hash(i, 9, 4) * 70) * ek; bit(x + Math.cos(a) * v, y + Math.sin(a) * v * 0.6 - Math.sin(k * 3.14) * (20 + hash(i, 2, 5) * 50), i, i % 4 ? 2 : 4); } break; }
    case 'rush': { for (let i = 0; i < 16; i++) { const off = (hash(i, 1, 6) - 0.5) * 50, L = 30 + hash(i, 2, 7) * 60; g.globalAlpha = f * 0.8; pline(g, x - 60 * ek + off * 0.3, y + off, x - 60 * ek - L, y + off, i % 2 ? c[1] : c[0]); g.globalAlpha = 1; } for (let i = 0; i < 14; i++) bit(x + (hash(i, 3, 8) - 0.5) * 50, y - hash(i, 4, 9) * 40 * ek, i); break; }
    case 'row': { for (let i = 0; i < 18; i++) { const dx = (i - 9) * 7, h = Math.sin(Math.min(1, k * 2) * 3.14) * (14 + hash(i, 1, 1) * 18); g.globalAlpha = f; pline(g, x + dx, y, x + dx, y - h, i % 2 ? c[1] : c[0], 2); bit(x + dx, y - h - 3, i); } break; }
    case 'spiral': { for (let r = 0; r < 24; r++) { const a = r * 0.55 + wall / 400, d = (4 + r * 3) * ek; bit(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, r, r % 3 ? 2 : 4); } pring(g, x, y, 12 * ek, C, c[0]); break; }
    case 'column': { for (let i = 0; i < 26; i++) { const a = hash(i, 2, 1) * 6.283, d = hash(i, 3, 2) * 10, rise = (((k * 1.4 + hash(i, 5, 3)) % 1)) * 70; bit(x + Math.cos(a) * d, y - rise, i, i % 3 ? 2 : 4); } g.globalAlpha = f * 0.7; for (let yy = 0; yy < 64 * Math.min(1, k * 4); yy += C) { const w2 = 5 - yy / 14; if (w2 > 0) { g.fillStyle = c[1]; g.fillRect(q(x - w2), q(y - yy), Math.round(w2 * 2 / C) * C, C); } } g.globalAlpha = 1; pring(g, x, y, 10 + 14 * ek, C, c[0]); break; }
    case 'fan': { for (let i = 0; i < 16; i++) { const a = -1.2 + i * 0.16 + Math.sin(wall / 300) * 0.05, L = 30 + 60 * ek; g.globalAlpha = f * 0.8; pline(g, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.6, i % 2 ? c[1] : c[0]); g.globalAlpha = 1; } break; }
    default: { for (let r = 0; r < 2; r++) { g.globalAlpha = f * 0.9; pring(g, x, y, (8 + r * 12) * ek * 1.6, r ? C : 2 * C, r ? c[0] : c[1]); g.globalAlpha = 1; } for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, v = 34 * ek * (0.5 + hash(i, 1, 2)); bit(x + Math.cos(a) * v, y + Math.sin(a) * v * 0.7 - 10 * k, i); } break; }
  }
}
export function drawBossEffect(g, e, k, wall) {
  const x = (e.x ?? 0) * TS, y = (e.y ?? 0) * TS + 8;
  if (e.k === 'bfx' && e.kind === 'sig') return drawSig(g, e, k, wall);
  if (e.k === 'bfx') {
    const col = bossColor(e);
    switch (e.kind) {
      case 'phase': { for (let i = 0; i < 3; i++) { const kk = clamp(k * 1.25 - i * 0.14, 0, 1); if (kk <= 0 || kk >= 1) continue; g.globalAlpha = (1 - kk) * 0.9; pring(g, x, y, Math.round((kk * 14 * TS) / C) * C, C * 2, i % 2 ? '#ffffff' : col); g.globalAlpha = 1; }
        for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + k, r0 = k * 3 * TS, r1 = (k * 9 + 1.5) * TS; g.globalAlpha = (1 - k) * 0.8; pline(g, x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.8, x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.8, i % 2 ? col : '#ffffff', 2); g.globalAlpha = 1; }
        if (k < 0.2) { g.fillStyle = `rgba(255,255,255,${(0.2 - k) * 2.2})`; g.fillRect(G.pos.x * TS - 1400, G.pos.y * TS - 900, 2800, 1800); } break; }
      case 'slam': case 'intro': { const R = e.kind === 'intro' ? 11 : 6; for (let i = 0; i < 2; i++) { const kk = clamp(k * 1.2 - i * 0.18, 0, 1); if (kk <= 0 || kk >= 1) continue; g.globalAlpha = (1 - kk) * 0.8; pring(g, x, y, Math.round((kk * R * TS) / C) * C, C * 2, i ? col : '#e8d8c0'); g.globalAlpha = 1; }
        for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, r = (0.3 + k * R * 0.8) * TS, h = Math.sin(k * 3.14) * 22; g.globalAlpha = 1 - k; cellAt(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8 - h, i % 2 ? '#a89880' : '#d8c8b0', 3); g.globalAlpha = 1; }
        if (e.kind === 'intro') for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + hash(i, 1, 1), L = (1.5 + hash(i, 2, 2) * 3.5) * TS * Math.min(1, k * 3); g.globalAlpha = 1 - k; pline(g, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.8, '#1a1018', 3); g.globalAlpha = 1; } break; }
      case 'blinkout': case 'blinkin': { const out = e.kind === 'blinkout', el = e.el ?? 'none', R = (e.s ?? 1) * 30, f = out ? k : 1 - k;   // it vanishes into (or steps out of) a burst of its own element
        g.globalAlpha = (1 - f) * 0.7; pdisc(g, x, y - R * 0.8, Math.round(R * (out ? 1.1 - f * 0.9 : 0.3 + f * 0.6) / C) * C, '#ffffff', 1); g.globalAlpha = 1;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + hash(i, 3, 3), r = (out ? f : 1 - f) * R * (1.1 + hash(i, 4, 4)), rise = f * R * (el === 'fire' || el === 'holy' || el === 'poison' ? 1.3 : el === 'ice' || el === 'earth' ? -0.2 : 0.3), cc = el === 'fire' ? (i % 3 ? '#ff9a2e' : '#ffe36b') : el === 'ice' ? (i % 2 ? '#ffffff' : '#bfe8ff') : el === 'poison' ? (i % 2 ? '#7aff6a' : '#d8ff9a') : el === 'earth' ? (i % 2 ? '#8a7050' : '#c8a060') : el === 'holy' ? (i % 2 ? '#fff4b0' : '#ffffff') : (i % 2 ? col : '#e0d0ff');
          g.globalAlpha = 1 - f; cellAt(g, x + Math.cos(a) * r, y - R * 0.7 + Math.sin(a) * r * 0.7 - rise, cc, i % 3 ? 2 : 3); g.globalAlpha = 1; }
        if (el === 'storm') for (let i = 0; i < 3; i++) { g.globalAlpha = 1 - f; pline(g, x, y - R * 2, x + (hash(i, 5, 5) - 0.5) * R, y, i % 2 ? '#ffffff' : col, 2); g.globalAlpha = 1; }
        if (el === 'void') { g.globalAlpha = (1 - f) * 0.6; pring(g, x, y - R * 0.7, Math.round(R * (out ? 1.4 - f : f + 0.2) / C) * C, C * 2, col); g.globalAlpha = 1; }
        pellipse(g, x, y - 2, R * (out ? 1 - f : f) * 1.1, 6, rgba(col, 0.35 * (1 - f))); break; }
      case 'suck': for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + k * 2, r = (1 - k) * 8 * TS; g.globalAlpha = k < 0.2 ? k * 5 : 1 - k * 0.3; cellAt(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, i % 2 ? col : '#ffffff', 2); g.globalAlpha = 1; } break;
      case 'flare': { const R = (1 - Math.pow(1 - k, 2)) * 3 * TS; g.globalAlpha = 1 - k; pdisc(g, x, y - 20, Math.round(R / C) * C, '#ffffff', 1); pring(g, x, y - 20, Math.round(R * 1.4 / C) * C, C, col); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + k * 2; pline(g, x, y - 20, x + Math.cos(a) * R * 1.8, y - 20 + Math.sin(a) * R * 1.8, col, 2); } g.globalAlpha = 1; break; }
      case 'exposed': { g.globalAlpha = 1 - k; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, r = k * 5 * TS; pline(g, x + Math.cos(a) * r * 0.4, y - 30 + Math.sin(a) * r * 0.4, x + Math.cos(a) * r, y - 30 + Math.sin(a) * r, '#ff9ad5', 3); } pring(g, x, y - 30, Math.round(k * 4 * TS / C) * C, C * 2, '#ffffff'); g.globalAlpha = 1; break; }
      case 'rewind': for (let i = 0; i < 3; i++) { g.globalAlpha = (1 - k) * 0.7; pring(g, x, y - 20, Math.round(((1 - k) * 8 - i) * TS / C) * C, C, i % 2 ? '#ffffff' : col); g.globalAlpha = 1; } for (let i = 0; i < 12; i++) { const a = -k * 12 + (i / 12) * 6.283; g.globalAlpha = 1 - k; pline(g, x, y - 20, x + Math.cos(a) * 3 * TS, y - 20 + Math.sin(a) * 3 * TS, i % 3 ? col : '#ffffff', 2); g.globalAlpha = 1; } break;
      default: break;
    }
  } else if (e.k === 'beam') {
    const x2 = e.x2 * TS, y2 = e.y2 * TS + 8, y1 = (e.y1 ?? e.y) * TS + 8, x1 = e.x1 * TS, a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(4, Math.round(L / 18)), fade = k < 0.7 ? 1 : (1 - k) / 0.3;
    for (const [wdt, c2, al] of [[(e.w ?? 2) * 4, e.c, 0.25], [(e.w ?? 2) * 2, e.c, 0.6], [1, '#ffffff', 1]]) { g.globalAlpha = al * fade; let px = x1, py = y1; for (let i = 1; i <= n; i++) { const f = i / n, jx = i < n ? Math.sin(wall / 60 + i * 2.1) * 5 : 0, jy = i < n ? Math.cos(wall / 70 + i * 1.7) * 5 : 0, nx = x1 + (x2 - x1) * f - Math.sin(a) * jx, ny = y1 + (y2 - y1) * f + Math.cos(a) * jy; pline(g, px, py, nx, ny, c2, Math.max(1, Math.round(wdt / 2))); px = nx; py = ny; } }
    g.globalAlpha = 1; pdisc(g, x1, y1, C * 3, '#ffffff', 1); pdisc(g, x2, y2, C * 3, '#ffffff', 1);
  } else if (e.k === 'veil') {
    const fadeIn = clamp((k * e.ms) / 700, 0, 1), fadeOut = clamp(((1 - k) * e.ms) / 800, 0, 1), a = Math.min(fadeIn, fadeOut);
    if (e.flash) { g.fillStyle = `rgba(255,255,255,${(1 - k) * 0.8})`; g.fillRect(G.pos.x * TS - 1400, G.pos.y * TS - 900, 2800, 1800); return; }
    const cx = G.pos.x * TS, cy = G.pos.y * TS - 10, r = e.r ?? 150, gr = g.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.5);
    gr.addColorStop(0, 'rgba(4,2,10,0)'); gr.addColorStop(1, `rgba(4,2,10,${0.95 * a})`); g.fillStyle = gr; g.fillRect(cx - 1500, cy - 1000, 3000, 2000);
    g.fillStyle = `rgba(4,2,10,${0.5 * a})`; g.fillRect(cx - 1500, cy - 1000, 3000, 2000);
    g.strokeStyle = rgba(e.c ?? '#a984ff', 0.35 * a); g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.stroke();
  } else if (e.k === 'bind') {
    const p = e.who === G.id ? { x: G.pos.x, y: G.pos.y } : (() => { const o = G.players.get(e.who); return o ? { x: o.rx ?? o.x, y: o.ry ?? o.y } : null; })(); if (!p) return;
    const bx = p.x * TS, by = p.y * TS + 8, grow = Math.min(1, k * e.ms / 400), fade = k > 0.9 ? (1 - k) * 10 : 1; g.globalAlpha = fade;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, r = 15, h = (16 + hash(i, 5, 5) * 14) * grow; pline(g, bx + Math.cos(a) * r, by + Math.sin(a) * r * 0.5, bx + Math.cos(a) * (r - 3), by + Math.sin(a) * r * 0.5 - h, e.c, 3); cellAt(g, bx + Math.cos(a) * (r - 3), by + Math.sin(a) * r * 0.5 - h, '#ffffff', 1); }
    pring(g, bx, by, 14, C, e.c); g.globalAlpha = 1;
  } else if (e.k === 'bdeath') drawBossDeath(g, e, k, wall);
}
// the death sequence: the body shakes and flashes, explosions run through it, it rises and breaks apart in one great burst
function drawBossDeath(g, e, k, wall) {
  const d = ENEMIES[e.key]; if (!d) return; const S = e.big, col = bossCol(d), x = e.x * TS, y = e.y * TS + 8, spr = monsterSprite(d.shape, d.color, 0, false), flash = monsterSprite(d.shape, d.color, 0, true);
  const W0 = spr.width * C * S, H0 = spr.height * C * S, shake = k < 0.72 ? (1 - k) * 7 : 0, rise = k > 0.72 ? (k - 0.72) / 0.28 : 0;
  const ox = (Math.random() - 0.5) * shake * 2, oy = (Math.random() - 0.5) * shake;
  if (k < 0.78) { const a = k < 0.72 ? 1 : 1 - (k - 0.72) / 0.06, dw = Math.round(W0 * (1 + k * 0.05)), dh = Math.round(H0 * (1 - rise * 0.2));
    g.globalAlpha = Math.max(0, a); g.drawImage(spr, q(x + ox - dw / 2), q(y + oy - dh), dw, dh); if (Math.floor(wall / (160 - 100 * k)) % 2) { g.globalAlpha = 0.55 * a; g.drawImage(flash, q(x + ox - dw / 2), q(y + oy - dh), dw, dh); } g.globalAlpha = 1;
    for (let i = 0; i < 5; i++) { const ek = Math.floor(k * 22) * 5 + i, ex = x + (hash(ek, 1, 1) - 0.5) * W0 * 0.8, ey = y - hash(ek, 2, 2) * H0 * 0.9, kk = (k * 22) % 1; if (i > Math.floor(k * 6) + 1) continue; g.globalAlpha = 1 - kk; pdisc(g, ex, ey, Math.round((4 + kk * 16 * S / 3) / C) * C, kk < 0.4 ? '#ffffff' : col, 1); pring(g, ex, ey, Math.round((6 + kk * 24 * S / 3) / C) * C, C, col); g.globalAlpha = 1; } }
  if (k >= 0.72) { const bk = (k - 0.72) / 0.28; g.globalAlpha = 1 - bk; pring(g, x, y - H0 * 0.5, Math.round(bk * 16 * TS / C) * C, C * 3, '#ffffff'); pring(g, x, y - H0 * 0.5, Math.round(bk * 11 * TS / C) * C, C * 2, col); g.globalAlpha = 1;
    for (let i = 0; i < 40; i++) { const a = hash(i, 1, 9) * 6.283, sp = (0.4 + hash(i, 2, 9)) * 9 * TS * bk, ry = y - H0 * 0.5 + Math.sin(a) * sp * 0.8 - rise * 30; g.globalAlpha = 1 - bk; cellAt(g, x + Math.cos(a) * sp, ry, i % 3 ? col : '#ffffff', i % 4 ? 2 : 3); g.globalAlpha = 1; }
    if (bk < 0.25) { g.fillStyle = `rgba(255,255,255,${(0.25 - bk) * 3.2})`; g.fillRect(G.pos.x * TS - 1400, G.pos.y * TS - 900, 2800, 1800); } }
}
export const bossFxHooks = {
  // called by fx.js for the events 'bossfx' / 'beam' / 'veil' / 'bind' / 'mobdeath' (big)
  ingest(e, now, list, shake) {
    switch (e.t) {
      case 'bossfx': list.push({ ...e, k: 'bfx', kind: e.k, t0: now, dur: e.k === 'phase' ? 1500 : e.k === 'intro' ? 1700 : e.k === 'slam' ? 900 : e.k === 'rewind' ? 1000 : e.k === 'sig' ? 1100 : 800 }); if (e.k === 'phase') shake?.(1.2); else if (e.k === 'slam') shake?.(0.7); break;
      case 'blink': { const m = G.mobs.get(e.id), d = m && ENEMIES[m.k], c = d ? bossCol(d) : '#ffd870', el = d ? elementOf(d.color) : 'none', s2 = d?.big ?? 1;   // a teleporting boss dissolves where it was and steps out where it lands (no sliding across the room)
        list.push({ k: 'bfx', kind: 'blinkout', t0: now, dur: 520, x: e.x0, y: e.y0, c, el, s: s2 }, { k: 'bfx', kind: 'blinkin', t0: now, dur: 520, x: e.x1, y: e.y1, c, el, s: s2 }); if (m) { m.rx = e.x1; m.ry = e.y1; m._blinkAt = now; } break; }
      case 'beam': list.push({ ...e, k: 'beam', t0: now, dur: e.ms ?? 420 }); break;
      case 'veil': list.push({ ...e, k: 'veil', t0: now, dur: e.ms }); break;
      case 'bind': list.push({ ...e, k: 'bind', t0: now, dur: e.ms }); break;
      case 'mobdeath': list.push({ k: 'bdeath', t0: now, dur: 2900, key: e.k, x: e.x, y: e.y, big: e.big }); shake?.(1.6); break;
      default: break;
    }
  },
};
