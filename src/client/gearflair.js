// GEAR FLAIR — a small, clean mark that sits right on top of the helmet so you can tell the metal at a glance. At this size a Moonsilver helm and a Celestine helm are
// both "a silver blob", so every metal gets its own little crest (a few pixels tall, in the metal's own colours, resting on the helmet): plume, horns, sunburst, crescent,
// flame, gem, shards, dragon horns, wings, crown, antennae, corona, leaves, antlers. Nothing else is drawn over the body (the pieces themselves come from geardesign.js, the
// higher tiers also shed particles, worldview.js drawGearFx), and the hover plate (gearplate.js) names every piece exactly.
import { C, cellAt } from './px.js';

// rows from the top; every pattern is 7 cells wide. a = the metal's accent, b = its dark accent, w = white, y/o = fire, g = gold, l = leaf green, t = antler brown
const PAT = {
  plume: ['.....a.', '....aw.', '...aa..'],
  horns: ['a.....a', 'aa...aa'],
  sunburst: ['a..w..a', '.a.w.a.', '..aaa..'],
  crescent: ['..www..', '.w...w.'],
  flame: ['..y.y..', '.yoyoy.', '..ooo..'],
  gem: ['...w...', '..aaa..', '...b...'],
  shards: ['w..a..w', '.a.w.a.'],
  dragon: ['g.....g', 'a.....a', 'ba...ab'],
  wings: ['w.....w', 'ww...ww', '.w...w.'],
  crown: ['g.g.g.g', 'ggggggg'],
  antenna: ['w.....w', 'a.....a', 'b.....b'],
  corona: ['w.w.w.w', '.wwwww.'],
  leaf: ['l.....l', '.lb.bl.', '..lll..'],
  antlers: ['t.t.t.t', '.ttttt.', '..t.t..'],
};
const COL = { w: '#ffffff', y: '#ffd060', o: '#ff7a2e', g: '#ffd84a', l: '#8af06a', t: '#8a6a40' };
// the crest of a helmet design `hd` (geardesign.js designOf), centred on X, resting on top = the top of the head
export function flairFront(g, GL, X, foot, dir, t, bob = 0) {
  const hd = GL.head; if (!hd) return; const kind = hd.T.crest, rows = PAT[kind]; if (!rows) return;
  const top = foot + bob - 44, side = dir === 'l' || dir === 'r', w = 7 * C, x0 = X - w / 2 + (side ? (dir === 'l' ? -1 : 1) * C : 0), flick = kind === 'flame' && Math.floor(t / 130) % 2;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < 7; c++) {
    const ch = rows[r][c]; if (ch === '.') continue; let col = ch === 'a' ? hd.acc : ch === 'b' ? hd.T.acc2 : COL[ch];
    if (flick && (ch === 'y' || ch === 'o')) col = ch === 'y' ? COL.o : COL.y;
    cellAt(g, x0 + c * C, top - (rows.length - r) * C, col);
  }
}
