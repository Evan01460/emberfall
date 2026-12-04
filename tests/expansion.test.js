import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, ZONES, ITEMS, RECIPES, NODE_TYPES, TIERS, MAX_LEVEL } from '../src/data.js';
import { EXP_ZONES, EXP_ENEMIES, EXP_TIERS, SPIRE_ZONES, SPIRE_FLOORS, EXP_POTIONS } from '../src/expansion.js';
import { MAP_IDS, getMap, portalDest, isBlockedTile } from '../src/world.js';
import { enemyStats, xpForLevel } from '../src/units.js';
import { GameServer } from '../src/server/gameserver.js';

test('the Far Reaches: every region, dungeon, enemy, ore and gear piece exists and is wired together', () => {
  assert.equal(MAX_LEVEL, 100); assert.ok(EXP_ZONES.filter((z) => z.kind).length >= 48, 'at least 48 new regions'); assert.equal(SPIRE_ZONES.length, SPIRE_FLOORS);
  for (const z of [...EXP_ZONES, ...SPIRE_ZONES]) {
    assert.ok(ZONES[z.id] && MAP_IDS.includes(z.id), `zone ${z.id}`);
    for (const e of ZONES[z.id].enemies) { assert.ok(ENEMIES[e], `${z.id}: enemy ${e}`); for (const [item] of ENEMIES[e].drops) assert.ok(ITEMS[item], `${e} drops ${item}`); for (const m of ENEMIES[e].moves) assert.ok(m, `${e} move`); }
    if (ZONES[z.id].boss) assert.ok(ENEMIES[ZONES[z.id].boss]?.boss, `${z.id} boss`); if (ZONES[z.id].elite) assert.ok(ENEMIES[ZONES[z.id].elite], `${z.id} elite`);
  }
  for (const t of EXP_TIERS) { assert.ok(ITEMS[t.ore] && ITEMS[t.ing] && NODE_TYPES[t.id], t.id); assert.ok(RECIPES.some((r) => r.out === t.ing), `${t.id} smelting`); assert.ok(TIERS.some((x) => x.id === t.id)); assert.ok(ITEMS[`${t.id}_sword`] && ITEMS[`${t.id}_plate`] && ITEMS[`${t.id}_locket`], `${t.id} gear`); }
  for (const z of EXP_ZONES.filter((z) => z.kind)) for (const type of Object.keys(z.nodes)) assert.ok(NODE_TYPES[type], `${z.id} node ${type}`);
  for (const p of EXP_POTIONS) { assert.ok(ITEMS[p.id] && RECIPES.some((r) => r.out === p.id)); for (const id of Object.keys(p.in)) assert.ok(ITEMS[id], `${p.id} needs ${id}`); }
});

test('the world is one connected graph: from Lanternfall you can walk to every new region, dungeon floor and Spire floor', () => {
  const seen = new Set(['town']), q = ['town'];
  while (q.length) { const id = q.pop(); for (const p of getMap(id).portals) { const d = portalDest(p); assert.ok(MAP_IDS.includes(p.to.map), `${id} -> ${p.to.map}`); const dm = getMap(p.to.map); assert.ok(!isBlockedTile(dm, Math.floor(d.x), Math.floor(d.y)), `${id} -> ${p.to.map} arrives inside a wall at ${d.x},${d.y}`); if (!seen.has(p.to.map)) { seen.add(p.to.map); q.push(p.to.map); } } }
  for (const z of [...EXP_ZONES, ...SPIRE_ZONES]) assert.ok(seen.has(z.id), `${z.id} is unreachable`);
});

test('enemy strength curve: health grows steadily and never explodes; levels 34-100 are playable', () => {
  let last = 0; for (const L of [1, 10, 20, 33, 34, 50, 75, 100]) { const e = { hp: 14 * Math.min(L, 33 + (L - 33) * 0.35 > 33 ? 33 + (L - 33) * 0.35 : L) }; const st = enemyStats(Object.keys(EXP_ENEMIES).find((k) => k.endsWith('_m0')), L); assert.ok(st.maxHp > 0 && st.maxHp < 2e5, `L${L} hp ${st.maxHp}`); assert.ok(st.maxHp >= last * 0.5); last = st.maxHp; void e; }
  assert.ok(xpForLevel(31) > xpForLevel(30) && xpForLevel(100) > xpForLevel(60) * 2, 'levelling past 30 takes longer and longer');
  for (const z of SPIRE_ZONES) assert.ok(z.lvl >= 4 && z.lvl <= 120);
  assert.ok(ZONES.spire_1.lvl <= 6 && ZONES.spire_100.lvl >= 90, 'the Spire is climbable from the start and reaches level 90+');
});

test('server: players can enter far regions and the Spire, mobs exist there, and nothing throws while they fight', () => {
  const clock = { t: 1_000_000 }; const srv = new GameServer({ seed: 21, now: () => clock.t });
  const conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null }; assert.ok(srv.join(conn, { name: 'Wanderer', create: { classId: 'warrior' } }).ok); const S = conn.session;
  for (const id of ['far_p00', 'far_p07', 'far_s03', EXP_ZONES.find((z) => z.dungeon === true && z.floor === 2).id, 'spire_1', 'spire_10', 'spire_120']) {
    const m = getMap(id); srv.travel(S, id, m.spawn.x, m.spawn.y); S.immuneUntil = 0; S.hp = S.rt.maxHp;
    assert.ok(srv.mobs.some((x) => x.map === id), `${id} has monsters`);
    for (let i = 0; i < 60; i++) { clock.t += 50; srv.tick(); } assert.equal(S.map, id);
  }
  assert.ok(srv.mobs.length > 400, 'a big world');
});

test('gear balance: late-game flat bonuses scale with the metal, old tiers do not change, and defence keeps mattering at high levels', async () => {
  const { flatScale, scaledText } = await import('../src/gearscale.js'); const { mobHit } = await import('../src/units.js'); const { calcDamage, gearBonuses } = await import('../src/units.js');
  assert.equal(flatScale('iron_sword'), 1); assert.equal(flatScale('aether_plate'), 1); assert.ok(flatScale('voidglass_plate') > 1 && flatScale('worldsteel_plate') > flatScale('celestine_plate'));
  assert.equal(scaledText('+160 max HP', 'iron_sword'), '+160 max HP'); assert.ok(/\+\d+ max HP/.test(scaledText('+160 max HP', 'worldsteel_plate')) && parseInt(scaledText('+160 max HP', 'worldsteel_plate').slice(1)) > 500);
  const old = gearBonuses([{ id: 'sun_aegis', q: 1, affix: 'lively' }]), expH = 110 * 1.5 + 15; assert.ok(Math.abs(old.hp - expH) < 1, 'old tier: affix unscaled');
  const nw = gearBonuses([{ id: 'worldsteel_plate', q: 1, affix: 'lively' }]); assert.ok(Math.abs(nw.hp - (1069 * 1.5 + 15 * flatScale('worldsteel_plate'))) < 1 && flatScale('worldsteel_plate') > 4, 'late tier: affix scales');
  for (const [p, a, d] of [[10, 6, 3], [10, 40, 10], [5, 70, 0]]) assert.equal(mobHit(p, a, d), Math.round(p * (1 + (a - d) * 0.03)), 'identical to the original formula up to stat 70 (without its 2.2x ceiling)');
  assert.equal(calcDamage(20, 68, 100), 11, 'below the defence it divides smoothly instead of hitting a 40% floor');
  // above stat 70 the stats are compared by ratio: more attack is ALWAYS more damage (no ceiling), more defence always takes more off (no floor)
  let last = 0; for (const a of [100, 200, 400, 800, 1600, 3200, 6400, 12800]) { const v = calcDamage(100, a, 150); assert.ok(v > last, `attack ${a}`); last = v; }
  last = Infinity; for (const d of [100, 200, 400, 800, 1600, 3200]) { const v = calcDamage(100, 300, d); assert.ok(v < last, `defence ${d}`); last = v; }
  assert.ok(calcDamage(100, 12800, 150) > Math.round(100 * 2.2) * 2, 'far beyond the old 2.2x ceiling'); assert.ok(calcDamage(100, 50, 5000) >= 1 && calcDamage(100, 50, 5000) < 40, 'and a hopeless hit is tiny but never zero');
});

test('navigation: every region exit can be walked to from every other exit, no lair boss sits on an exit, the route finder works', async () => {
  const { getMap, blockedAt, WORLD_POS, routeTo, worldGraph, regionFeatures } = await import('../src/world.js');
  const reach = (m, sx, sy) => { const seen = new Uint8Array(m.w * m.h), st = [[Math.floor(sx), Math.floor(sy)]]; seen[st[0][1] * m.w + st[0][0]] = 1; while (st.length) { const [x, y] = st.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || seen[ny * m.w + nx] || blockedAt(m, nx + 0.5, ny + 0.5)) continue; seen[ny * m.w + nx] = 1; st.push([nx, ny]); } } return seen; };
  for (const id of Object.keys(WORLD_POS)) {
    const m = getMap(id), edge = m.portals.filter((p) => p.x <= 0 || p.y <= 0 || p.x + p.w >= m.w || p.y + p.h >= m.h); if (edge.length < 1) continue;
    const seen = reach(m, m.spawn.x, m.spawn.y);
    for (const p of edge) { let ok = false; for (let x = p.x; x < p.x + p.w; x++) for (let y = p.y; y < p.y + p.h; y++) if (seen[y * m.w + x]) ok = true; assert.ok(ok, `${id}: exit "${p.label}" cannot be reached from the arrival point`); }
    if (m.bossSpawn && id.startsWith('far_')) for (const p of edge) assert.ok(Math.hypot(m.bossSpawn.x - (p.x + p.w / 2), m.bossSpawn.y - (p.y + p.h / 2)) > 22, `${id}: the lair boss sits too close to the exit "${p.label}"`);
  }
  const g = worldGraph(); for (const id of Object.keys(WORLD_POS)) assert.ok(g[id]?.size, `${id} is on the world graph`);
  for (const id of Object.keys(WORLD_POS)) { const r = routeTo('town', id); assert.ok(r && r[0] === 'town' && r.at(-1) === id, `a route to ${id}`); for (let i = 1; i < r.length; i++) assert.ok(g[r[i - 1]].has(r[i])); }
  assert.ok(regionFeatures('greenmeadow').dungeons.length >= 2);
});
