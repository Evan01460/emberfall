// The world is one landmass: the world map lays regions out on a grid, and the real exits must agree with it. Each exit leads to the neighbour in that direction, every two
// neighbours that are not divided by a deliberate mountain wall are joined by a road, and every gate and every arrival point is solid, reachable ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONES } from '../src/data.js';
import { WORLD_POS, getMap, worldGraph, reachableFrom, blockedAt } from '../src/world.js';

const IDS = Object.keys(WORLD_POS), DELTA = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const sideOf = (m, p) => (p.y < 3 ? 'n' : p.y + (p.h ?? 1) > m.h - 3 ? 's' : p.x < 3 ? 'w' : p.x + (p.w ?? 1) > m.w - 3 ? 'e' : '?');
// the only neighbours without a road: separated by a mountain wall on purpose (a 16-level and a 62-level jump)
const WALLS = new Set(['far_p01|far_p30', 'far_s00|moonspire']);

test('the world map is geometry: no two regions share a cell, every exit leads to the neighbour in its direction, everything is connected', () => {
  const cells = new Map(); for (const id of IDS) { const k = WORLD_POS[id].join(','); assert.ok(!cells.has(k), `${id} and ${cells.get(k)} are on the same cell`); cells.set(k, id); }
  let gates = 0;
  for (const id of IDS) { const m = getMap(id); for (const p of m.portals) { const to = p.to?.map; if (!(to in WORLD_POS)) continue; gates++; const s = sideOf(m, p); assert.notEqual(s, '?', `${id}: the gate to ${to} is not on an edge`); const [dx, dy] = DELTA[s]; assert.deepEqual([WORLD_POS[to][0] - WORLD_POS[id][0], WORLD_POS[to][1] - WORLD_POS[id][1]], [dx, dy], `${id} -> ${to}: the exit on the ${s} side must lead to the cell on that side`); } }
  assert.ok(gates > 250, `${gates} gates`);
  const g = worldGraph(), seen = new Set(['town']), q = ['town']; while (q.length) { const u = q.pop(); for (const n of g[u] ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); } } assert.equal(seen.size, IDS.length, 'every region can be walked to from Lanternfall');
  // neighbours: a road, unless it is one of the deliberate walls
  for (const id of IDS) for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = cells.get(`${WORLD_POS[id][0] + dx},${WORLD_POS[id][1] + dy}`); if (!o) continue; const k = [id, o].sort().join('|'); assert.ok(g[id].has(o) || WALLS.has(k), `${id} and ${o} sit side by side but have no road (and no wall)`); if (g[id].has(o)) assert.ok(!WALLS.has(k), `${k} should be a wall`); }
  for (const k of WALLS) { const [a, b] = k.split('|'); assert.ok(!g[a].has(b), `${k} is a wall`); assert.ok(Math.abs((ZONES[a]?.lvl ?? 0) - (ZONES[b]?.lvl ?? 0)) >= 15, `${k} separates regions of very different level`); }
});

test('every gate can be walked to, and every arrival is solid ground connected to its map', () => {
  const bad = [];
  for (const id of IDS) {
    const m = getMap(id), reach = reachableFrom(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y));
    for (const p of m.portals) {
      const cx = Math.floor(p.x + p.w / 2), cy = Math.floor(p.y + p.h / 2); let ok = false;
      for (let j = -3; j <= 3 && !ok; j++) for (let i = -3; i <= 3 && !ok; i++) { const x = cx + i, y = cy + j; if (x >= 0 && y >= 0 && x < m.w && y < m.h && reach[y * m.w + x]) ok = true; }
      if (!ok) bad.push(`${id}: the gate to ${p.to.map} cannot be reached`);
      if (p.to.x === 0 && p.to.y === 0) continue;                                     // (a dungeon mouth: its landing is filled in when the region is built)
      const dm = getMap(p.to.map), dr = reachableFrom(dm, Math.floor(dm.spawn.x), Math.floor(dm.spawn.y)), ax = Math.floor(p.to.x), ay = Math.floor(p.to.y);
      if (blockedAt(dm, p.to.x, p.to.y, 0.3)) bad.push(`${id} -> ${p.to.map}: you would arrive inside something solid`); else if (!dr[ay * dm.w + ax]) bad.push(`${id} -> ${p.to.map}: you would arrive cut off from the rest of the map`);
    }
  }
  assert.deepEqual(bad, []);
});
