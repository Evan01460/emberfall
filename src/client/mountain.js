// MOUNTAIN RELIEF. A rock tile of an outdoor map is part of a mountain, and a mountain is drawn as terrain, not as objects: every tile has a HEIGHT (its distance from
// the foot of the range, with ridged noise), and every art pixel is shaded by the slope it faces (light from the north-west).
// It is drawn in the same pixel-art language as the sprites: a handful of FLAT tones per stone (no smooth gradients), crisp crest and gully lines, strata in the
// sedimentary stones, a dark outline round the whole mass, a cast shadow on the ground to the south-east and a grass-stained (or dust-covered) foot.
// Every region has its own stone family (rockstyle.js: slate, red mesa, black basalt, amethyst ...) and its own range: ridge direction, length, height, steepness,
// where the snow begins - so no two ranges look alike. Tiles are rendered in chunks of 8x8 tiles, on demand, and cached.
import { T } from '../world.js';
import { PAL } from './sprites.js';
import { hash, hex } from './px.js';
import { rockFamily, rangeShape } from '../rockstyle.js';

const CH = 8, TILE = 16, M = 4;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LUSH = new Set(['main', 'swamp', 'fungal', 'coral', 'snow']);
const SNOW = [[250, 253, 255], [226, 238, 250], [190, 210, 238], [150, 174, 214]];       // lit · light · mid · shade (a blue-white, never grey)
const idHash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
export class MountainLayer {
  constructor(map) {
    this.m = map; this.chunks = new Map(); const w = map.w, h = map.h, d = new Uint8Array(w * h), q = [];
    const seed = map.seed ?? idHash(map.id ?? 'x'); this.fam = rockFamily(map.rock); this.sh = rangeShape(seed); this.seed = seed % 997;
    const isRock = (x, y) => map.tiles[y * w + x] === T.ROCK;
    for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.ROCK) { const x = i % w, y = (i / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isRock(x + dx, y + dy))) { d[i] = 1; q.push(i); } }
    for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= 14) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (!d[j] && map.tiles[j] === T.ROCK) { d[j] = d[i] + 1; q.push(j); } } }
    let hf = new Float32Array(w * h); for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.ROCK) hf[i] = Math.min(d[i] || 14, 14) * 1.2 * this.sh.tall + (hash(i % w, (i / w) | 0, 5) - 0.5) * 0.5;
    for (let pass = 0; pass < 2; pass++) { const nf = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let sum = 0, wt = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1; sum += hf[ny * w + nx] * k; wt += k; } nf[y * w + x] = map.tiles[y * w + x] === T.ROCK ? sum / wt : 0; } hf = nf; }
    this.hf = hf; this.d = d;
    const th = map.theme, F = this.fam, sh = this.sh;
    this.tone = F.tones.map((c) => hex(c)); this.moss = hex(F.moss); this.mossDim = this.moss.map((v) => Math.round(v * 0.72)); this.glow = F.glow ? hex(F.glow) : null;
    this.snowH = !F.snow ? 1e9 : th === 'snow' ? 6.5 + sh.snowLine * 3.5 : (th === 'main' || th === 'astral') ? 9 + sh.snowLine * 9 : 1e9;
    const P = PAL[th] ?? PAL.main; this.grass = P.grass.map((c) => hex(c)); this.lush = LUSH.has(th);
    this.cs = Math.cos(sh.ang); this.sn = Math.sin(sh.ang);
  }
  // smooth value noise (period in art pixels)
  vn(px, py, period, seed) {
    const fx = px / period, fy = py / period, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed), top = a + (b - a) * sx;
    return top + (c + (d - c) * sx - top) * sy;
  }
  // height at an art-pixel position: bilinear between tile centres, plus ridged noise stretched along this range's own direction (real spines and gullies)
  height(px, py) {
    const { hf, sh } = this, w = this.m.w, h = this.m.h, fx = (px - TILE / 2) / TILE, fy = (py - TILE / 2) / TILE, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : hf[y * w + x]);
    const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx, bot = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx, base = top * (1 - ty) + bot * ty;
    if (base <= 0.02) return Math.max(0, base);
    const u = (px * this.cs + py * this.sn) / sh.stretch, v = -px * this.sn + py * this.cs, s0 = this.seed;
    const rg = (per, sd) => 1 - Math.abs(this.vn(u, v, per, sd + s0) * 2 - 1), k = Math.min(1, base / 4);
    return Math.max(0, base + k * (rg(sh.ridge1, 11) * sh.amp + rg(sh.ridge2, 12) * sh.amp * 0.3 + (this.vn(px, py, 8, 13 + s0) - 0.5) * 0.45));
  }
  chunk(cx, cy) {
    const key = cx * 4096 + cy; let c = this.chunks.get(key); if (c !== undefined) return c;
    const m = this.m, x0 = cx * CH, y0 = cy * CH, tw = Math.min(CH, m.w - x0), th = Math.min(CH, m.h - y0); let any = false;
    for (let j = -1; j <= th && !any; j++) for (let i = -1; i <= tw; i++) { const x = x0 + i, y = y0 + j; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.tiles[y * m.w + x] === T.ROCK) { any = true; break; } }
    if (!any) { this.chunks.set(key, null); return null; }
    const W = tw * TILE, H = th * TILE, GW = W + M * 2, GH = H + M * 2, grid = new Float32Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j * GW + i] = this.height(x0 * TILE + i - M, y0 * TILE + j - M);
    const hAt = (i, j) => grid[(j + M) * GW + i + M];
    c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), img = g.createImageData(W, H), px = img.data;
    const tone = this.tone, deep = tone[5], moss = this.moss, sh = this.sh, F = this.fam, EDGE = 0.55, gain = 1.45 + sh.crack * 0.4;
    const put = (o, rgb, a = 255) => { px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; px[o + 3] = a; };
    const FOOT = (t) => t === T.GRASS || t === T.SAND || t === T.ROCK || t === T.PATH || t === T.COBBLE;
    const tileAt = (i, j) => { const tx = x0 + Math.floor(i / TILE), ty = y0 + Math.floor(j / TILE); return tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? T.WALL : m.tiles[ty * m.w + tx]; };
    // is this pixel part of the mass? (the same test is used for the outline and the shadow, so they agree with the fill)
    const mass = (i, j) => { const hh = hAt(i, j); if (hh <= 0.02) return false; const t = tileAt(i, j); if (t === T.ROCK) return hh >= EDGE * 0.8; return FOOT(t) && t !== T.PATH && t !== T.COBBLE && hh >= EDGE + BAYER[(i & 3) + (j & 3) * 4] / 16 * 0.25; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4, X = x0 * TILE + i, Y = y0 * TILE + j, t = tileAt(i, j);
      if (!FOOT(t) || t === T.PATH || t === T.COBBLE) continue;
      if (!mass(i, j)) {                                                          // not mountain: a cast shadow falls on the ground to the south-east
        if (t === T.ROCK) continue; let sd = 0; for (let k = 1; k <= 3; k++) if (mass(i - k, j - k) || mass(i - k, j - k + 1) || mass(i - k + 1, j - k)) { sd = 4 - k; break; }
        if (sd) put(o, [14, 10, 28], 38 + sd * 16); continue;
      }
      const hgt = hAt(i, j), bay = BAYER[(i & 3) + (j & 3) * 4] / 16, r = hash(X, Y, 21);
      const hx = (hAt(i + 1, j) - hAt(i - 1, j)) * 0.5, hy = (hAt(i, j + 1) - hAt(i, j - 1)) * 0.5, steep = Math.abs(hx) + Math.abs(hy);
      // outline: the edge of the mass, dark; strongest on the shaded south and east sides
      const e = !mass(i - 1, j) || !mass(i, j - 1) || !mass(i + 1, j) || !mass(i, j + 1);
      if (e && hgt < 4) { put(o, !mass(i, j + 1) || !mass(i + 1, j) ? deep : tone[4]); continue; }
      let L = 0.5 + gain * (-(hx + hy) * 0.7071) + (hgt - 9) * 0.012;                 // 0 dark .. 1 lit
      // snow: on the high, not-too-steep ground, broken up by noise, hard-edged
      if (hgt + (this.vn(X, Y, 7, 22) - 0.5) * 2.2 > this.snowH && steep < 1.25) {
        const sl = L + (bay - 0.5) * 0.2, k = sl > 0.62 ? 0 : sl > 0.42 ? 1 : sl > 0.25 ? 2 : 3; put(o, SNOW[k]); continue;
      }
      let lvl = Math.max(0, Math.min(4, 2 + ((1 - L) * 4 - 2) * 0.9 + (bay - 0.5) * 0.22));          // 0 lightest .. 4 darkest
      // strata (sedimentary stones): on the steep faces only, a dark seam between bands and every other band a little lighter
      if (F.strata > 0.2 && steep > 0.5) { const bv = hgt * (0.55 + sh.crack * 0.35), band = Math.floor(bv), fr = bv - band; if (band % 2 === 0) lvl = Math.max(0, lvl - 0.45 * F.strata); if (fr < 0.14 && r < 0.85) lvl = Math.min(4.4, lvl + 0.9 * F.strata); }
      // crest and gully lines (read at a wider step than the shading, so only the real ridges show): the linework of the rock face
      const lap2 = hAt(i - 2, j) + hAt(i + 2, j) + hAt(i, j - 2) + hAt(i, j + 2) - 4 * hgt;
      if (lap2 < -1.7 && steep < 1.2) lvl = Math.max(0, lvl - 1.1); else if (lap2 > 2.1) lvl = Math.min(4.6, lvl + 1.1);
      let col = tone[Math.min(5, Math.round(lvl))];
      // the foot: grass-stained (or dust-covered) low slopes, dithered
      if (hgt < 3.4 && r < (3.4 - hgt) / 3.4 * 0.8) {
        if (this.lush) { const gi = Math.max(0, Math.min(3, Math.round(lvl * 0.7))); col = this.grass[gi === 0 ? 3 : gi === 1 ? 0 : gi === 2 ? 1 : 2]; } else col = tone[Math.min(5, Math.round(lvl) + (r < 0.4 ? 0 : 1))];
      } else if (hgt < 7 && lvl > 1.2 && lvl < 3.2 && hash(X >> 2, Y >> 2, 41) < 0.05) col = this.mossDim;                    // lichen / moss in the cracks
      else if (this.glow && lap2 > 3.2 && r < 0.35) col = this.glow;                                                    // lava glow in the deep gullies
      put(o, col);
    }
    g.putImageData(img, 0, 0); this.chunks.set(key, c); return c;
  }
  warm(camX, camY, vw, vh, TS) {
    const mm = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span) - 1), cy0 = Math.max(0, Math.floor(camY / span) - 1), cx1 = Math.min(Math.ceil(mm.w / CH) - 1, Math.floor((camX + vw) / span) + 1), cy1 = Math.min(Math.ceil(mm.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span) + 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!this.chunks.has(cx * 4096 + cy)) { this.chunk(cx, cy); return true; }
    return false;
  }
  draw(g, camX, camY, vw, vh, TS) {
    const m = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span)), cy0 = Math.max(0, Math.floor(camY / span)), cx1 = Math.min(Math.ceil(m.w / CH) - 1, Math.floor((camX + vw) / span)), cy1 = Math.min(Math.ceil(m.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const c = this.chunk(cx, cy); if (c) g.drawImage(c, cx * span, cy * span, c.width * (TS / TILE), c.height * (TS / TILE)); }
  }
}
