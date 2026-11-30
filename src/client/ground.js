// GROUND LAYER. Terrain is no longer a grid of tile sprites with hard square edges. The ground (grass, sand, dirt road, water, scree, the Shadowfell's floor) is
// painted per art pixel in chunks of 8x8 tiles: where two kinds of ground meet, the boundary is warped by smooth noise so it runs like a real shoreline or a worn
// path; every kind has large-scale tonal patches (dithered between tones, as pixel art does), its own detail (blades, flowers, ripples, pebbles, worn ruts) and a
// proper edge (wet sand and foam where water meets land, dark rims and tufts along a road). Water is shaded by its depth from the shore and its glints move
// (three animation frames are painted per chunk that has water). Structures (walls, floors, doors, bridges, cobbles, rugs) stay tile sprites on top.
import { T } from '../world.js';
import { PAL } from './sprites.js';
import { hash, hex } from './px.js';

const CH = 8, TILE = 16, M = 5;   // chunk size in tiles, tile size in art px, margin used for edge detection
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// ground kinds
const G_GRASS = 0, G_PATH = 1, G_SAND = 2, G_WATER = 3, G_SCREE = 4, G_HOLLOW = 5, G_VOID = 6, G_CHASM = 7, NONE = 255;
const KIND = { [T.GRASS]: G_GRASS, [T.TREE]: G_GRASS, [T.PATH]: G_PATH, [T.SAND]: G_SAND, [T.WATER]: G_WATER, [T.ROCK]: G_SCREE, [T.HOLLOW]: G_HOLLOW, [T.CRYSTAL]: G_HOLLOW, [T.VOID]: G_VOID, [T.CHASM]: G_CHASM };
export const isGround = (t) => KIND[t] !== undefined;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export class GroundLayer {
  constructor(map) {
    this.m = map; this.chunks = new Map(); const P = PAL[map.theme] ?? PAL.main, w = map.w, h = map.h;
    const c = (a) => a.map((s) => hex(s)); this.pal = { grass: c(P.grass), path: c(P.path), sand: c(P.sand), water: c(P.water), rock: c(P.rock), hollow: c(P.hollow ?? P.grass), void: c(P.void ?? P.grass), chasm: c(P.chasm ?? P.grass) };
    this.lush = map.theme === 'main' || map.theme === 'swamp'; this.theme = map.theme;
    // tiles from the nearest water (1 = a water tile touching land): the depth of the water there
    const d = new Uint8Array(w * h), q = []; for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.WATER) { const x = i % w, y = (i / w) | 0; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < w && ny < h && map.tiles[ny * w + nx] !== T.WATER; })) { d[i] = 1; q.push(i); } }
    for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= 6) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (map.tiles[j] === T.WATER && !d[j]) { d[j] = d[i] + 1; q.push(j); } } }
    for (let i = 0; i < w * h; i++) if (map.tiles[i] === T.WATER && !d[i]) d[i] = 7;
    this.wd = d;
  }
  vn(px, py, period, seed) {
    const fx = px / period, fy = py / period, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed), top = a + (b - a) * sx;
    return top + (c + (d - c) * sx - top) * sy;
  }
  // depth of the water at an art pixel: bilinear between tile centres of the shore-distance field
  depth(X, Y) {
    const m = this.m, fx = (X - TILE / 2) / TILE, fy = (Y - TILE / 2) / TILE, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (x, y) => (x < 0 || y < 0 || x >= m.w || y >= m.h ? 7 : (m.tiles[y * m.w + x] === T.WATER ? this.wd[y * m.w + x] : 0));
    const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx, bot = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx; return top * (1 - ty) + bot * ty;
  }
  kindAt(X, Y) {                                        // the ground kind at an art pixel, with the boundary warped so it runs organically
    const m = this.m, tx0 = X >> 4, ty0 = Y >> 4; if (tx0 < 0 || ty0 < 0 || tx0 >= m.w || ty0 >= m.h) return NONE;
    const own = KIND[m.tiles[ty0 * m.w + tx0]]; if (own === undefined) return NONE;
    const wa = own === G_WATER ? 3 : 6, wx = (this.vn(X, Y, 11, 31) - 0.5) * wa * 2 + (this.vn(X, Y, 5, 32) - 0.5) * 2.4, wy = (this.vn(X, Y, 11, 33) - 0.5) * wa * 2 + (this.vn(X, Y, 5, 34) - 0.5) * 2.4;
    const sx = Math.floor((X + wx) / TILE), sy = Math.floor((Y + wy) / TILE); if (sx < 0 || sy < 0 || sx >= m.w || sy >= m.h) return own;
    const k = KIND[m.tiles[sy * m.w + sx]]; return k === undefined ? own : k;
  }
  chunk(cx, cy, frame) {
    const m = this.m, x0 = cx * CH, y0 = cy * CH, tw = Math.min(CH, m.w - x0), th = Math.min(CH, m.h - y0);
    let hasWater = false, any = false; for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { const t = m.tiles[(y0 + j) * m.w + x0 + i]; if (t === T.WATER) hasWater = true; if (KIND[t] !== undefined) any = true; }
    if (!any) return null; const f = hasWater ? frame : 0, key = (cx * 4096 + cy) * 4 + f, hit = this.chunks.get(key); if (hit !== undefined) return hit;
    const W = tw * TILE, H = th * TILE, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), img = g.createImageData(W, H), px = img.data, pal = this.pal;
    // kind map with a margin, for edge detection
    const KW = W + M * 2, kmap = new Uint8Array(KW * (H + M * 2)); for (let j = -M; j < H + M; j++) for (let i = -M; i < W + M; i++) kmap[(j + M) * KW + i + M] = this.kindAt(x0 * TILE + i, y0 * TILE + j);
    const kAt = (i, j) => kmap[(j + M) * KW + i + M], put = (o, rgb, k = 1) => { px[o] = Math.max(0, Math.min(255, rgb[0] * k)); px[o + 1] = Math.max(0, Math.min(255, rgb[1] * k)); px[o + 2] = Math.max(0, Math.min(255, rgb[2] * k)); px[o + 3] = 255; };
    const near = (i, j, kind, r) => { for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (kAt(i + di, j + dj) === kind) return true; return false; };
    const tri = (t, a, b, cc, bay) => { const u = t * 2 + (bay - 0.5) * 0.7; return u < 1 ? (u < 0.5 ? a : mix(a, b, 0.5)) : (u < 1.5 ? b : cc); };    // three tones, dithered
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const kd = kAt(i, j); if (kd === NONE) continue; const X = x0 * TILE + i, Y = y0 * TILE + j, o = (j * W + i) * 4, bay = BAYER[(i & 3) + (j & 3) * 4] / 16, r = hash(X, Y, 41); let col;
      if (kd === G_GRASS) {
        const [g0, g1, g2, g3] = pal.grass, t = this.vn(X, Y, 26, 51) * 0.55 + this.vn(X, Y, 11, 52) * 0.45;
        col = tri(t, g2, g0, g1, bay);
        const bl = hash(X >> 1, Y, 53); if (bl < 0.035) col = g3; else if (bl > 0.965) col = g2;                                         // blades
        if (hash(X, Y >> 1, 54) < 0.012) col = mix(g3, [255, 255, 255], 0.2);
        if (this.lush && r > 0.9965) col = [[255, 250, 235], [255, 224, 90], [255, 150, 190], [150, 190, 255]][Math.floor(hash(X, Y, 55) * 4)];   // wildflowers
        if (near(i, j, G_PATH, 2) || near(i, j, G_SAND, 1)) col = mix(col, g2, 0.28);                                                     // trodden edge
        if (near(i, j, G_WATER, 2)) col = mix(col, g2, 0.4);
      } else if (kd === G_PATH) {
        const [p0, p1, p2, p3] = pal.path, t = this.vn(X, Y, 14, 56) * 0.6 + this.vn(X, Y, 6, 57) * 0.4; col = tri(t, p1, p0, p3, bay);
        if (hash(X >> 1, Y >> 1, 58) < 0.05) col = p2; else if (hash(X, Y, 59) > 0.985) col = p3;                                          // pebbles and dust
        const rut = Math.abs(this.vn(X, Y, 20, 60) - 0.5) < 0.035; if (rut) col = mix(col, p2, 0.45);                                      // worn ruts
        if (near(i, j, G_GRASS, 1)) col = mix(col, p2, 0.5); else if (near(i, j, G_GRASS, 2) && r < 0.4) col = mix(col, pal.grass[0], 0.55);   // dark rim, grass creeping in
      } else if (kd === G_SAND) {
        const [s0, s1, s2, s3] = pal.sand, t = this.vn(X, Y, 22, 61) * 0.6 + this.vn(X, Y, 9, 62) * 0.4; col = tri(t, s1, s0, s3, bay);
        const rip = Math.sin((X * 0.45 + Y * 0.8) + this.vn(X, Y, 18, 63) * 9); if (rip > 0.86) col = mix(col, s3, 0.55); else if (rip < -0.9) col = mix(col, s2, 0.35);   // wind ripples
        if (hash(X, Y, 64) > 0.992) col = s2;
        if (near(i, j, G_WATER, 6)) { const wet = near(i, j, G_WATER, 2) ? 0.6 : near(i, j, G_WATER, 4) ? 0.35 : 0.18; col = mix(col, s2, wet); }                               // wet sand by the water
      } else if (kd === G_WATER) {
        const [w0, w1, w2, w3] = pal.water, dep = this.depth(X, Y), t = Math.min(1, Math.max(0, (dep - 0.5) / 4.2));
        col = mix(mix(w1, w0, Math.min(1, t * 2)), w2, Math.max(0, t * 2 - 1) * 0.9); col = mix(col, [180, 235, 235], (1 - Math.min(1, dep / 1.6)) * 0.22);                            // shallows are lighter and clearer
        const ph = f * 2.1, wave = Math.sin((X + this.vn(X, Y, 14, 65) * 7) * 0.5 + (Y * 0.9) + ph) * 0.5 + Math.sin(X * 0.21 - Y * 0.37 + ph * 0.7) * 0.5;
        if (wave > 0.78 && (Y & 1) === 0) col = mix(col, w3, 0.55); else if (wave < -0.86) col = mix(col, w2, 0.35);
        if (hash(X + f * 7, Y + f * 3, 66) > 0.9965) col = [255, 255, 255];                                                                   // sparkles that move between frames
        if (near(i, j, G_SAND, 2) || near(i, j, G_GRASS, 2) || near(i, j, G_PATH, 2)) { const edge = near(i, j, G_SAND, 1) || near(i, j, G_GRASS, 1) || near(i, j, G_PATH, 1); const fm = this.vn(X + f * 3, Y, 6, 67); if ((edge && fm > 0.3) || fm > 0.62) col = this.theme === 'swamp' ? [150, 182, 160] : this.theme === 'volcano' ? [255, 206, 110] : [236, 248, 250]; else col = mix(col, w3, 0.4); }     // foam
      } else if (kd === G_SCREE) {
        const [r0, r1, r2, r3] = pal.rock, t = this.vn(X, Y, 8, 68); col = tri(t, r2, r1, r0, bay); if (hash(X, Y, 69) > 0.96) col = r3;
      } else if (kd === G_HOLLOW) {
        const [h0, h1, h2, h3] = pal.hollow, t = this.vn(X, Y, 20, 70) * 0.6 + this.vn(X, Y, 8, 71) * 0.4; col = tri(t, h2, h0, h1, bay);
        if (hash(X, Y, 72) > 0.993) col = mix(h3, [190, 150, 255], 0.5);
      } else if (kd === G_VOID) {
        const [v0, v1, v2] = pal.void, t = this.vn(X, Y, 16, 73); col = tri(t, v2, v0, v1, bay); if (hash(X, Y, 74) > 0.995) col = [190, 160, 255];
      } else {
        const [c0, c1, c2, c3] = pal.chasm, t = this.vn(X, Y, 12, 75); col = tri(t, c2, c0, c1, bay); if (near(i, j, G_HOLLOW, 1) || near(i, j, G_GRASS, 1)) col = c3;
      }
      put(o, col, 0.97 + r * 0.06);
    }
    g.putImageData(img, 0, 0); this.chunks.set(key, c); return c;
  }
  // Build (at most) one chunk that is about to scroll into view, including the other two frames of the water, so walking never has to stop and paint a patch of ground.
  warm(camX, camY, vw, vh, TS) {
    const m = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span) - 1), cy0 = Math.max(0, Math.floor(camY / span) - 1), cx1 = Math.min(Math.ceil(m.w / CH) - 1, Math.floor((camX + vw) / span) + 1), cy1 = Math.min(Math.ceil(m.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span) + 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) for (let f = 0; f < 3; f++) { const key = (cx * 4096 + cy) * 4 + f; if (this.chunks.has(key)) continue; this.chunk(cx, cy, f); if (this.chunks.has(key)) return true; break; }
    return false;
  }
  draw(g, camX, camY, vw, vh, TS, frame) {
    const m = this.m, span = CH * TS, cx0 = Math.max(0, Math.floor(camX / span)), cy0 = Math.max(0, Math.floor(camY / span)), cx1 = Math.min(Math.ceil(m.w / CH) - 1, Math.floor((camX + vw) / span)), cy1 = Math.min(Math.ceil(m.h / CH) - 1, Math.floor((camY + vh + 3 * TS) / span));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const c = this.chunk(cx, cy, frame); if (c) g.drawImage(c, cx * span, cy * span, c.width * (TS / TILE), c.height * (TS / TILE)); }
  }
}
