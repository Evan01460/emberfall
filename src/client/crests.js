// HELMET CRESTS — every metal puts its own small crest on top of the helmet, so a Steel helm and a Celestine helm stop being "a silver blob". The crest is drawn INTO the
// character sprite (sprites.js), on the finished body, in the same hand-shaded style as the armour: three tones lit from the upper left, no flat colour, sitting on the very
// top of the helmet and centred on the head. (Nothing is laid over the body; the higher tiers also shed particles, worldview.js drawGearFx.)
import { ramp } from './art.js';

// rows from the top, 7 columns wide, centred on the head. a = the metal's accent, b = its dark accent, w = white, y/o = fire, g = gold, l = leaf green, t = antler brown
const PAT = {
  plume: ['.....a.', '....aa.', '...aa..'],
  horns: ['a.....a', 'a.....a', 'aa...aa'],
  sunburst: ['a..w..a', '.a.w.a.', '..aaa..'],
  crescent: ['.w...w.', '.ww.ww.', '..www..'],
  flame: ['..y.y..', '.yyoyy.', '..ooo..'],
  gem: ['...w...', '..waa..', '...a...'],
  shards: ['w..a..w', 'w.aaa.w'],
  dragon: ['g.....g', 'a.....a', 'aa...aa'],
  wings: ['w.....w', 'ww...ww', '.ww.ww.'],
  crown: ['g.g.g.g', 'ggggggg'],
  antenna: ['a.....a', 'a.....a', 'b.....b'],
  corona: ['w.w.w.w', '.wwwww.'],
  leaf: ['l.....l', 'll...ll', '.lllll.'],
  antlers: ['t.t.t.t', 'ttttttt', '.t...t.'],
};
const FIXED = { w: '#fff4e0', y: '#ffd060', o: '#ff7a2e', g: '#ffd84a', l: '#6fd870', t: '#8a6a40' };
export const CREST_ROOM = 3;   // rows of headroom the crest needs above the helmet

// `spr`: the finished body sprite (a canvas); `D`: the helmet's design (geardesign.js designOf); `dir`: facing. Returns a taller canvas, bottom-aligned, or `spr` itself.
export function withCrest(spr, D, dir) {
  const rows = D && PAT[D.T.crest]; if (!rows) return spr;
  const W = spr.width, H = spr.height, c = document.createElement('canvas'); c.width = W; c.height = H + CREST_ROOM; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(spr, 0, CREST_ROOM);
  const img = spr.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, mid = Math.floor(W / 2) + (dir === 'r' || dir === 'l' ? 1 : 0), x0 = mid - 3;
  // the highest solid pixel of the helmet inside the crest's columns: the crest rests directly on it
  let top = H; for (let x = Math.max(0, x0 + 1); x < Math.min(W, x0 + 6); x++) for (let y = 0; y < H; y++) if (img[(y * W + x) * 4 + 3] > 200) { if (y < top) top = y; break; }
  if (top >= H) return spr;
  const bottom = top + CREST_ROOM - 1;   // (in the new canvas the helmet top is at top + CREST_ROOM; the crest's last row is the row above it)
  const cols = { a: ramp(D.acc), b: ramp(D.T.acc2) }, R = rows.length, set = (r, k) => rows[r]?.[k] && rows[r][k] !== '.';
  for (let r = 0; r < R; r++) for (let k = 0; k < 7; k++) {
    if (!set(r, k)) continue; const ch = rows[r][k], pal = cols[ch] ?? ramp(FIXED[ch]);
    // three tones, lit from the upper left: bright where nothing is above or to the left, dark where nothing is below or to the right
    const lit = !set(r - 1, k) || !set(r, k - 1), shadow = !set(r + 1, k) || !set(r, k + 1);
    g.fillStyle = lit && !shadow ? pal[4] : shadow && !lit ? pal[1] : lit && shadow ? pal[3] : pal[2]; g.fillRect(x0 + k, top + CREST_ROOM - R + r - 0, 1, 1);
  }
  void bottom; return c;
}
