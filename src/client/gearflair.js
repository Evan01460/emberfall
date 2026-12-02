// GEAR FLAIR — what makes the gear on a player readable from across the screen. The pieces themselves are drawn on the character (geardesign.js), but at this size a Moonsilver
// helm and a Celestine helm are both "a silver blob". So every equipped piece also adds a clear, big, tier-specific SHAPE that you can name at a glance:
//   helmet     a crest above the head that is different for every metal (plume, horns, sunburst, crescent, flame, gem, shards, dragon horns, wings of light, crown, antennae, corona, leaves, antlers)
//   chestplate shoulder guards in the metal's accent colour (bigger and spikier with the tier), and from Cinderforged up a cape; Celestine's is a pair of wings
//   leggings   a belt of tier-coloured light; boots   a coloured spark at the heel
// Each one only draws if that piece is worn, so a mixed set reads piece by piece. The hover plate (worldview.js) names every piece exactly.
import { C, q, cellAt, pline, pdisc, shade, tint } from './px.js';

const cell = (g, x, y, col, s = 1) => cellAt(g, x, y, col, s);
const sym = (g, X, y, dx, col, s = 1) => { cell(g, X - dx - C * s / 2, y, col, s); cell(g, X + dx - C * s / 2, y, col, s); };
// the crest drawn over a head at (X, top)
function crest(g, kind, X, top, acc, acc2, t, rank) {
  const wob = Math.sin(t / 300) * 1;
  switch (kind) {
    case 'plume': for (let i = 0; i < 7; i++) { const a = i / 6; cell(g, X - 5 + a * 8, top - 4 - Math.sin(a * 3.1) * 9, i % 2 ? acc : '#ffffff', 2); cell(g, X - 5 + a * 8, top - 2 - Math.sin(a * 3.1) * 9, acc2); } break;
    case 'horns': for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { cell(g, X + s * (5 + i * 1.4) - 1, top - 2 - i * 2 + (i > 3 ? (i - 3) * 1 : 0), i < 2 ? acc2 : acc, 2); } break;
    case 'sunburst': for (let i = 0; i < 7; i++) { const a = -Math.PI + (i / 6) * Math.PI, L = 12 + (i % 2) * 5; pline(g, X + Math.cos(a) * 4, top - 3 + Math.sin(a) * 4, X + Math.cos(a) * L, top - 3 + Math.sin(a) * L, i % 2 ? '#ffffff' : acc, 2); } break;
    case 'crescent': for (let i = 0; i < 12; i++) { const a = -Math.PI * 0.95 + (i / 11) * Math.PI * 0.9; cell(g, X + Math.cos(a) * 10 - 1, top - 8 + Math.sin(a) * 6, i % 3 ? acc : '#ffffff', 2); } cell(g, X - 1, top - 20, '#ffffff', 2); break;
    case 'flame': for (let i = 0; i < 6; i++) { const f = Math.sin(t / 90 + i * 2) * 2; cell(g, X - 7 + i * 2.6 + f * 0.3, top - 3 - (i % 3) * 3 - 6 - f, i % 2 ? '#ffd060' : '#ff7a2e', 2); cell(g, X - 7 + i * 2.6, top - 4, '#e0451e', 2); } break;
    case 'gem': { const bob = Math.sin(t / 400) * 2; for (const [dx, dy, c2] of [[0, -14, '#ffffff'], [-3, -11, acc], [3, -11, acc], [0, -8, acc2], [-1, -11, '#ffffff']]) cell(g, X + dx - 1, top + dy + bob, c2, 2); break; }
    case 'shards': for (let i = 0; i < 3; i++) { const a = t / 600 + i * 2.1, x = X + Math.cos(a) * 8, y = top - 9 + Math.sin(a) * 3; pline(g, x, y - 5, x + 2, y + 1, acc, 2); cell(g, x - 1, y - 6, '#ffffff', 1); } break;
    case 'dragon': for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) cell(g, X + s * (5 + i * 1.8) - 1, top - 3 - i * 2.2 + (i > 2 ? 2 : 0), i < 2 ? acc2 : acc, 2); cell(g, X + s * 14 - 1, top - 14, '#ffe36b', 1); } break;
    case 'wings': break;   // (drawn behind the body, see flairBack)
    case 'crown': { const gold = '#ffd84a'; for (let i = 0; i < 5; i++) { const x = X - 10 + i * 4, h = i % 2 ? 4 : 8; g.fillStyle = gold; g.fillRect(q(x), q(top - 4 - h), C * 2, h); cell(g, x, top - 6 - h, '#ffffff', 1); } g.fillStyle = shade(gold, 0.6); g.fillRect(q(X - 10), q(top - 4), 20, C * 2); break; }
    case 'antenna': for (const s of [-1, 1]) { pline(g, X + s * 3, top - 2, X + s * 7, top - 16, acc2, 2); cell(g, X + s * 7 - 1, top - 18, Math.floor(t / 250) % 2 ? '#ffffff' : acc, 2); } break;
    case 'corona': for (let i = 0; i < 12; i++) { const a = t / 1200 + (i / 12) * 6.283, L = 10 + (i % 2) * 5; pline(g, X + Math.cos(a) * 8, top - 6 + Math.sin(a) * 8, X + Math.cos(a) * L * 1.1, top - 6 + Math.sin(a) * L * 1.1, i % 2 ? '#fff4b0' : acc, 2); } break;
    case 'leaf': for (const [dx, dy, a] of [[-6, -4, -2.4], [0, -8, -1.57], [6, -4, -0.75]]) { for (let i = 0; i < 4; i++) cell(g, X + dx + Math.cos(a) * i * 2.5 - 1, top + dy + Math.sin(a) * i * 2.5, i % 2 ? acc : '#9af86a', 2); } break;
    case 'antlers': for (const s of [-1, 1]) { pline(g, X + s * 4, top - 1, X + s * 8, top - 12, '#8a6a40', 2); pline(g, X + s * 7, top - 8, X + s * 13, top - 11, '#8a6a40', 2); pline(g, X + s * 6, top - 5, X + s * 11, top - 6, '#8a6a40', 2); cell(g, X + s * 8 - 1, top - 13, acc, 1); cell(g, X + s * 13 - 1, top - 12, '#9af86a', 1); } break;
    default: if (rank > 0) cell(g, X - 1, top - 4 + wob, acc, 2);
  }
}
// what is drawn behind the body: a cape, or wings of light
export function flairBack(g, GL, X, foot, dir, t) {
  const ch = GL.chest; if (!ch || ch.rank < 5 || dir === 'u') return; const wings = ch.T.crest === 'wings' || (GL.head?.T.crest === 'wings'), acc = ch.acc, flap = Math.sin(t / 380) * 2;
  if (wings) { for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) { cell(g, X + s * (6 + i * 3) - 1, foot - 34 + r * 4 - i * 1.5 + flap * (i / 6), (r + i) % 3 ? '#ffffff' : acc, 2); } return; }
  const w = Math.round((14 + Math.min(6, ch.rank - 5) * 1.2) / C) * C, sway = Math.sin(t / 700) * 2; g.fillStyle = shade(ch.T.acc2, 0.7); g.fillRect(q(X - w / 2), q(foot - 31), w, 22); g.fillStyle = shade(acc, 0.55); g.fillRect(q(X - w / 2 + 2), q(foot - 29), w - 4, 18);
  g.fillStyle = acc; g.fillRect(q(X - w / 2), q(foot - 10 + sway * 0.3), w, C); for (let i = 0; i < 3; i++) cell(g, X - w / 2 + 3 + i * (w / 3.2), foot - 8 + sway * 0.3, acc, 1);
}
export function flairFront(g, GL, X, foot, dir, t, bob = 0) {
  const side = dir === 'l' || dir === 'r', top = foot - 43 + bob;
  const ch = GL.chest;
  if (ch) { const r = ch.rank, size = r < 3 ? 1 : r < 8 ? 2 : 3, acc = ch.acc, off = side ? 5 : 11;      // shoulder guards
    const sh = (x) => { g.fillStyle = shade(ch.T.acc2, 0.8); g.fillRect(q(x - C * size), q(foot - 31 - C), C * size * 2 + C, C * (size + 1)); g.fillStyle = acc; g.fillRect(q(x - C * size), q(foot - 31 - C), C * size * 2 + C, C); if (r >= 5) cell(g, x - 1, foot - 31 - C * (size + 2), r >= 9 ? '#ffffff' : acc, 1); if (r >= 8) cell(g, x + (x < X ? -C * size : C * size) - 1, foot - 31 - C * (size + 3), acc, 1); };
    if (side) sh(X + (dir === 'l' ? -off : off) * 0.7); else { sh(X - off); sh(X + off); } }
  const hd = GL.head; if (hd && hd.T.crest !== 'none' && hd.T.crest !== 'wings') crest(g, hd.T.crest, X, top, hd.acc, hd.T.acc2, t, hd.rank);
  const lg = GL.legs; if (lg && lg.rank >= 1) { g.fillStyle = lg.acc; g.fillRect(q(X - 7), q(foot - 19), 14, C); if (Math.floor(t / 400) % 2) cell(g, X - 1, foot - 19, '#ffffff', 1); }
  const bt = GL.feet; if (bt && bt.rank >= 1) { const k = (t / 350) % 1; if (k < 0.7) { cell(g, X - 5 - k * 3, foot - 1 - k * 2, bt.acc, 1); cell(g, X + 3 + k * 3, foot - 1 - k * 2, bt.acc, 1); } }
  void tint;
}
