// MOUNTAIN RELIEF. A rock tile of an outdoor map is part of a mountain, and a mountain is drawn as terrain, not as objects: every tile has a HEIGHT (its distance
// from the foot of the range, with a little noise), the height is sampled smoothly at every art pixel, and the pixel is lit by the slope it faces (light from the
// north-west), banded into strata by contour lines, and capped with snow where it is high and not too steep (lower in snow country). Scree gathers at the foot.
// Tiles are rendered in chunks of 8x8 tiles, on demand, and cached.
import { T } from '../world.js';
import { PAL } from './sprites.js';
import { hash, hex } from './px.js';

const CH = 8, TILE = 16, SNOWLESS = new Set(['desert', 'volcano', 'bonewaste', 'brass', 'swamp', 'fungal']);
export class MountainLayer {
  constructor(map) {
    this.m = map; this.chunks = new Map(); const w = map.w, h = map.h, d = new Uint8Array(w * h), q = [];
    for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.ROCK) { const x = i % w, y = (i / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.tiles[(y + dy) * w + x + dx] !== T.ROCK)) { d[i] = 1; q.push(i); } }
    for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= 14) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (map.tiles[j] === T.ROCK && !d[j]) { d[j] = d[i] + 1; q.push(j); } } }
    let hf = new Float32Array(w * h); for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.ROCK) hf[i] = Math.min(d[i] || 14, 14) * 1.2 + (hash(i % w, (i / w) | 0, 5) - 0.5) * 0.5;   // a steady incline from the foot (0) to the summit (~13)
    for (let pass = 0; pass < 2; pass++) { const nf = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let sum = 0, wt = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = (dx ? 1 : 2) * (dy ? 1 : 2); sum += hf[ny * w + nx] * k; wt += k; } nf[y * w + x] = sum / wt; } hf = nf; }   // blurred: smooth planes, a foot that spreads outward
    this.hf = hf; this.d = d;
    const P = PAL[map.theme] ?? PAL.main; this.col = P.rock.map((c) => hex(c)); this.snowy = !SNOWLESS.has(map.theme); this.snowH = map.theme === 'snow' ? 8 : 15.5; this.desert = map.theme === 'desert'; this.volcano = map.theme === 'volcano';
  }
  // smooth value noise (period in art pixels): the ridges and gullies of the rock face
  vn(px, py, period, seed) {
    const fx = px / period, fy = py / period, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed), top = a + (b - a) * sx;
    return top + (c + (d - c) * sx - top) * sy;
  }
  // height at an art-pixel position (px, py in map art pixels): bilinear between tile centres, plus smooth ridge-and-gully noise
  height(px, py) {
    const { hf } = this, w = this.m.w, h = this.m.h, fx = (px - TILE / 2) / TILE, fy = (py - TILE / 2) / TILE, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : hf[y * w + x]);
    const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx, bot = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx, base = top * (1 - ty) + bot * ty;
    if (base <= 0.02) return Math.max(0, base);
    // ridged noise (1 - |2n - 1|) gives real spines and gullies with smooth, planar flanks either side of them
    const rg = (per, sd) => 1 - Math.abs(this.vn(px, py, per, sd) * 2 - 1), k = Math.min(1, base / 4);
    return Math.max(0, base + k * (rg(34, 11) * 7.5 + rg(17, 12) * 3 + (this.vn(px, py, 8, 13) - 0.5) * 0.7));
  }
  chunk(cx, cy) {
    const key = cx * 4096 + cy; let c = this.chunks.get(key); if (c !== undefined) return c;
    const m = this.m, x0 = cx * CH, y0 = cy * CH, tw = Math.min(CH, m.w - x0), th = Math.min(CH, m.h - y0); let any = false;
    for (let j = -1; j <= th && !any; j++) for (let i = -1; i <= tw; i++) { const x = x0 + i, y = y0 + j; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.tiles[y * m.w + x] === T.ROCK) { any = true; break; } }
    if (!any) { this.chunks.set(key, null); return null; }
    c = document.createElement('canvas'); c.width = tw * TILE; c.height = th * TILE; const g = c.getContext('2d'), img = g.createImageData(c.width, c.height), px = img.data, [c0, c1, c2, c3] = this.col;
    const put = (i, rgb, k = 1) => { px[i] = Math.min(255, rgb[0] * k); px[i + 1] = Math.min(255, rgb[1] * k); px[i + 2] = Math.min(255, rgb[2] * k); px[i + 3] = 255; };
    const TONES = [c2, [(c2[0] + c1[0]) >> 1, (c2[1] + c1[1]) >> 1, (c2[2] + c1[2]) >> 1], c1, c0, [(c0[0] + c3[0]) >> 1, (c0[1] + c3[1]) >> 1, (c0[2] + c3[2]) >> 1], c3];
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    // the foot spreads onto neighbouring open ground (grass, sand) but never over roads, water or buildings
    const FOOT = new Set([T.GRASS, T.TREE, T.SAND, T.ROCK]);
    for (let j = 0; j < th * TILE; j++) for (let i = 0; i < tw * TILE; i++) {
      const X = x0 * TILE + i, Y = y0 * TILE + j, tx = x0 + (i >> 4), ty = y0 + (j >> 4), tt = m.tiles[ty * m.w + tx];
      if (!FOOT.has(tt)) continue;
      const hgt = this.height(X, Y), bay = BAYER[(i & 3) + (j & 3) * 4] / 16, o = (j * c.width + i) * 4;
      if (tt !== T.ROCK) { if (hgt < 0.28 + bay * 0.34) continue; }                                   // feathered (dithered) foot on open ground
      const hx = this.height(X + 1, Y) - this.height(X - 1, Y), hy = this.height(X, Y + 1) - this.height(X, Y - 1);
      const light = 0.5 + 1.9 * (-(hx + hy) * 0.7071) + (hgt - 10) * 0.008, steep = Math.abs(hx) + Math.abs(hy), r = hash(X, Y, 21);
      let col;
      if (this.snowy && hgt + (this.vn(X, Y, 6, 22) - 0.5) * 1.4 > this.snowH && steep < 1.5) { const sl = light + (bay - 0.5) * 0.18; col = sl > 0.6 ? [248, 251, 255] : sl > 0.4 ? [224, 235, 248] : [176, 192, 218]; put(o, col, 0.98 + r * 0.04); continue; }
      const ti = Math.max(0, Math.min(5, light * 5.2 + (bay - 0.5) * 0.9)), tone = TONES[Math.round(ti)];                                   // five tones, dithered between neighbours
      const band = Math.floor(hgt * 1.4), bandL = Math.floor(this.height(X - 1, Y) * 1.4), bandU = Math.floor(this.height(X, Y - 1) * 1.4);   // contour lines = strata
      const k = (band !== bandL || band !== bandU) && r < 0.55 ? 0.84 : 1;
      if (this.desert && band % 2 === 0) { put(o, tone, k * 1.1); continue; }
      if (this.volcano && light < 0.3 && r > 0.99) { put(o, [224, 102, 42]); continue; }
      if (hgt < 0.7) { put(o, c2, 0.86 + r * 0.14); continue; }                                           // scree at the very foot
      put(o, tone, k * (0.97 + r * 0.05));
    }
    g.putImageData(img, 0, 0); this.chunks.set(key, c); return c;
  }
  draw(g, camX, camY, vw, vh, TS) {
    const m = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span)), cy0 = Math.max(0, Math.floor(camY / span)), cx1 = Math.min(Math.ceil(m.w / CH) - 1, Math.floor((camX + vw) / span)), cy1 = Math.min(Math.ceil(m.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const c = this.chunk(cx, cy); if (c) g.drawImage(c, cx * span, cy * span, c.width * (TS / TILE), c.height * (TS / TILE)); }
  }
}
