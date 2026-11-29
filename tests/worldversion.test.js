import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap } from '../src/world.js';
import { PROTOCOL, WORLD_HASH } from '../src/version.js';

// FNV-1a over the shape and tiles of a few maps that between them exercise every generator (hand-built core, outdoor engine, dungeon, cave, raid arena).
export function worldHash() {
  let h = 2166136261 >>> 0; const mix = (v) => { h ^= v & 0xff; h = Math.imul(h, 16777619) >>> 0; };
  for (const id of ['town', 'quarry', 'greenmeadow', 'far_p03', 'aurelia_crown', 'rlm_reef_02', 'far_d02_1', 'ironhold', 'vc_1', 'hollow_reach']) { const m = getMap(id); mix(m.w); mix(m.h); for (let i = 0; i < m.tiles.length; i++) mix(m.tiles[i]); for (const p of m.points) { mix(Math.round(p.x * 2)); mix(Math.round(p.y * 2)); } for (const d of m.decor) { mix(d.x); mix(d.y); mix(d.solid ? 1 : 0); mix(d.v ?? 0); mix(d.kind.length); } for (let i = 0; i < m.solid.length; i++) mix(m.solid[i]); }
  return h.toString(16);
}
test('the maps are part of the version: change the generators and you must bump PROTOCOL and update WORLD_HASH', () => {
  assert.equal(worldHash(), WORLD_HASH, `The generated maps changed (fingerprint ${worldHash()}). Client and server build maps independently, so a server running other map code strands players behind invisible walls. Bump PROTOCOL in src/version.js and set WORLD_HASH = '${worldHash()}'. (PROTOCOL is now ${PROTOCOL}.)`);
});
