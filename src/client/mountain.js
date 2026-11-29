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
    for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= 12) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (map.tiles[j] === T.ROCK && !d[j]) { d[j] = d[i] + 1; q.push(j); } } }
    this.hf = new Float32Array(w * h); for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.ROCK) this.hf[i] = (d[i] || 12) * 0.9 + hash(i % w, (i / w) | 0, 5) * 0.9; // 0 at the foot, up to ~11 on a summit
    this.d = d;
    const P = PAL[map.theme] ?? PAL.main; this.col = P.rock.map((c) => hex(c)); this.snowy = !SNOWLESS.has(map.theme); this.snowH = map.theme === 'snow' ? 3.2 : 8.2; this.desert = map.theme === 'desert'; this.volcano = map.theme === 'volcano';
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
    if (base <= 0) return 0;
    const n = (this.vn(px, py, 18, 11) - 0.5) * 3.4 + (this.vn(px, py, 9, 12) - 0.5) * 1.5 + (this.vn(px, py, 4.5, 13) - 0.5) * 0.5;
    return Math.max(0.01, base + n * Math.min(1, base * 0.6));
  }
  chunk(cx, cy) {
    const key = cx * 4096 + cy; let c = this.chunks.get(key); if (c !== undefined) return c;
    const m = this.m, x0 = cx * CH, y0 = cy * CH, tw = Math.min(CH, m.w - x0), th = Math.min(CH, m.h - y0); let any = false;
    for (let j = 0; j < th && !any; j++) for (let i = 0; i < tw; i++) if (m.tiles[(y0 + j) * m.w + x0 + i] === T.ROCK) { any = true; break; }
    if (!any) { this.chunks.set(key, null); return null; }
    c = document.createElement('canvas'); c.width = tw * TILE; c.height = th * TILE; const g = c.getContext('2d'), img = g.createImageData(c.width, c.height), px = img.data, [c0, c1, c2, c3] = this.col;
    const put = (i, rgb, k = 1) => { px[i] = Math.min(255, rgb[0] * k); px[i + 1] = Math.min(255, rgb[1] * k); px[i + 2] = Math.min(255, rgb[2] * k); px[i + 3] = 255; };
    for (let j = 0; j < th * TILE; j++) for (let i = 0; i < tw * TILE; i++) {
      const X = x0 * TILE + i, Y = y0 * TILE + j, tx = x0 + (i >> 4), ty = y0 + (j >> 4);
      if (m.tiles[ty * m.w + tx] !== T.ROCK) continue;
      const hgt = this.height(X, Y), hx = this.height(X + 1, Y) - this.height(X - 1, Y), hy = this.height(X, Y + 1) - this.height(X, Y - 1);
      const light = 0.5 + 0.95 * (-(hx + hy) * 0.7071) + (hgt - 5) * 0.018, steep = Math.abs(hx) + Math.abs(hy), r = hash(X, Y, 21), o = (j * c.width + i) * 4;
      let col;
      if (this.snowy && hgt + (hash(X >> 1, Y >> 1, 22) - 0.5) * 1.2 > this.snowH && steep < 0.9) col = light > 0.6 ? [248, 251, 255] : light > 0.38 ? [222, 234, 247] : [170, 186, 214];
      else {
        col = light > 0.64 ? c3 : light > 0.5 ? c0 : light > 0.34 ? c1 : c2;
        const band = Math.floor(hgt * 1.7), bandL = Math.floor(this.height(X - 1, Y) * 1.7), bandU = Math.floor(this.height(X, Y - 1) * 1.7);   // contour lines = rock strata
        const k = (band !== bandL || band !== bandU) && r < 0.7 ? 0.8 : 1;
        if (this.desert && band % 2 === 0) { put(o, col, k * 1.1); continue; }
        if (this.volcano && light < 0.34 && r > 0.988) { put(o, [224, 102, 42]); continue; }
        if (hgt < 0.9) { put(o, c2, 0.85 + r * 0.2); continue; }                                  // scree at the foot
        put(o, col, k * (0.96 + r * 0.08)); continue;
      }
      put(o, col, 0.97 + r * 0.06);
    }
    g.putImageData(img, 0, 0); this.chunks.set(key, c); return c;
  }
  draw(g, camX, camY, vw, vh, TS) {
    const m = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span)), cy0 = Math.max(0, Math.floor(camY / span)), cx1 = Math.min(Math.ceil(m.w / CH) - 1, Math.floor((camX + vw) / span)), cy1 = Math.min(Math.ceil(m.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const c = this.chunk(cx, cy); if (c) g.drawImage(c, cx * span, cy * span, c.width * (TS / TILE), c.height * (TS / TILE)); }
  }
}
