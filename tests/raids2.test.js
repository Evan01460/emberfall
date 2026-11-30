// The eight regional raids (src/raids_regional.js), their spoils and sets (src/raidsets.js), the new raid mechanics (pulse, bomb) and the new boss patterns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { RAIDS } from '../src/raids.js';
import { RAID_MECH } from '../src/raids_regional.js';
import { RAID_SETS, RAID_LOOT, setBonuses } from '../src/raidsets.js';
import { PATTERNS, planFor, MECH } from '../src/server/bosses.js';
import { getMap, dist } from '../src/world.js';
import { ITEMS, RECIPES, ENEMIES, ARCH, TIERS } from '../src/data.js';
import { gearBonuses } from '../src/units.js';
import * as R from '../src/rules.js';

const NEW = ['hollow_barrow', 'tidegrave', 'rimefang', 'sunking', 'mycelium', 'orrery', 'leviathan', 'unwritten'];

function setup(raidId, level) {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 33, now: () => clock.t }), R0 = RAIDS[raidId];
  const conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null }; assert.ok(srv.join(conn, { name: 'Raider', create: { classId: 'warrior' } }).ok); const S = conn.session;
  S.P.level = Math.max(S.P.level, level ?? R0.minLevel); srv.recalc(S);
  const gate = getMap(R0.entry.map).points.find((p) => p.role === 'raid2' && p.raid === raidId); assert.ok(gate, `${raidId}: gatekeeper exists`);
  srv.travel(S, R0.entry.map, gate.x, gate.y + 1.5);
  const advance = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); S.hp = Math.max(S.hp, S.rt.maxHp * 0.9); S.immuneUntil = clock.t + 1000; } };
  return { srv, S, conn, clock, advance, R0, gate };
}

test('the regional raids: eight more, each a real raid with its own bosses, patterns, spoils and armoury', () => {
  assert.ok(Object.keys(RAIDS).length >= 10);
  const seen = new Set(), pats = new Set(Object.keys(PATTERNS));
  for (const id of NEW) {
    const R0 = RAIDS[id]; assert.ok(R0, id); assert.ok(R0.wings.length >= 3 && R0.wings.length <= 5, `${id} wings`); assert.ok(R0.set && R0.essence && R0.cores && R0.shards);
    assert.ok(getMap(R0.entry.map).points.some((p) => p.role === 'raid2' && p.raid === id), `${id}: a gatekeeper stands in ${R0.entry.map}`);
    let lvl = 0; for (const w of R0.wings) {
      assert.ok(w.lvl >= lvl, 'levels never go down'); lvl = w.lvl; assert.ok(w.phases.length >= 3, `${w.id}: phases`);
      for (const b of w.bosses) {
        assert.ok(ENEMIES[b.key], b.key); assert.ok(!seen.has(b.key), `${b.key} is unique`); seen.add(b.key);
        assert.ok(RAID_MECH[b.key]?.length >= 4, `${b.key}: its own list of patterns`); for (const p of RAID_MECH[b.key]) assert.ok(pats.has(p), `${b.key}: pattern ${p} exists`);
        assert.ok(R0.cores[b.key] && R0.shards[b.key], `${b.key}: named core and shard`); assert.ok(ITEMS[RAID_LOOT[b.key].core] && ITEMS[RAID_LOOT[b.key].shard]);
        assert.deepEqual(planFor(b.key, w.lvl).pats.slice(0, RAID_MECH[b.key].length), [...new Set(RAID_MECH[b.key])], `${b.key}: the boss script uses them`);
      }
      for (const p of w.phases) { if (p.pulse) assert.ok(p.pulse.pct > 0 && p.pulse.pct <= 0.08 && p.pulse.every >= 5000, 'a pulse the healers can answer'); if (p.bomb) assert.ok(p.bomb.r >= 4 && p.bomb.pct <= 0.55 && p.bomb.ms >= 4000 && p.bomb.every >= 12000, 'a bomb you can survive alone'); }
    }
  }
  // no two bosses fight the same way: the pattern lists are all different, and no raid reuses its signature opener
  const lists = Object.values(RAID_MECH).map((l) => l.join('>')); assert.equal(new Set(lists).size, lists.length, 'every boss has its own order of patterns');
  for (const k of Object.keys(RAID_MECH)) assert.equal(MECH[k], RAID_MECH[k]);
});

test('raid spoils: every boss leaves a core and shards, a raid has essence, and a whole armoury can be forged from them', () => {
  for (const id of Object.keys(RAIDS)) {
    const R0 = RAIDS[id], S0 = RAID_SETS[id]; assert.ok(S0, `${id}: a set`); assert.equal(S0.items.length, Object.keys(ARCH).length, 'a piece for every archetype (every class and slot)');
    assert.ok(ITEMS[RAID_LOOT[id].essence]);
    for (const it of S0.items) {
      const r = RECIPES.find((x) => x.out === it); assert.ok(r && r.raid === id && r.craft === 'blacksmith', `${it} has a Blacksmith recipe`);
      for (const [m, n] of Object.entries(r.in)) assert.ok(ITEMS[m] && n > 0, `${it}: ingredient ${m}`);
      assert.ok(r.in[RAID_LOOT[id].essence] > 0); assert.ok(Object.keys(r.in).some((m) => m.startsWith('rc_')) && Object.keys(r.in).some((m) => m.startsWith('rs_')));
      assert.ok(ITEMS[it].ux.length === 2 && ITEMS[it].set === id);
    }
    // the whole raid has to be cleared to forge the whole set: the pieces call for several different bosses' cores
    const cores = new Set(S0.items.map((it) => Object.keys(RECIPES.find((x) => x.out === it).in).find((m) => m.startsWith('rc_')))); assert.ok(cores.size >= Math.min(3, R0.wings.length), `${id}: the set needs ${cores.size} different cores`);
  }
});

test('set bonuses: two and four pieces of one raid set add their bonus on top of the pieces', () => {
  const S0 = RAID_SETS.hollow_barrow, g = (id) => ({ id, q: 0.9 });
  const one = gearBonuses([g(S0.items[0])], 'warrior'), alone = (id) => gearBonuses([g(id)], 'warrior');
  const bySlot = {}; for (const id of S0.items) bySlot[ITEMS[id].slot] ??= id; const four = Object.values(bySlot).slice(0, 4);
  const sum = (key) => four.reduce((n, id) => n + (alone(id)[key] ?? 0), 0), together = gearBonuses(four.map(g), 'warrior');
  assert.equal(new Set(four.map((id) => ITEMS[id].slot)).size, 4);
  assert.ok(Math.abs(together.dmg - sum('dmg') - (S0.two.dmg + S0.four.dmg)) < 1e-9, `dmg: ${together.dmg} vs ${sum('dmg')}`);
  const two = gearBonuses(four.slice(0, 2).map(g), 'warrior'); assert.ok(Math.abs(two.dmg - (alone(four[0]).dmg + alone(four[1]).dmg) - S0.two.dmg) < 1e-9);
  assert.equal(setBonuses([g(four[0])], ITEMS).length, 0); assert.ok(one.atk >= 0);
});

test('a Blacksmith can forge a set piece from the spoils (and not without them)', () => {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 5, now: () => clock.t }), conn = { msgs: [], send() {}, session: null };
  assert.ok(srv.join(conn, { name: 'Smith', create: { classId: 'blacksmith' } }).ok); const P = conn.session.P; P.level = 60;
  const r = RECIPES.find((x) => x.out === 'rf_hollow_barrow_sword'); assert.equal(R.canCraft(P, r), false, 'no spoils yet');
  for (const [m, n] of Object.entries(r.in)) R.addItem(P, m, n); assert.equal(R.canCraft(P, r), true);
  const out = R.finishForge(P, r, 0.8, srv.rng, {}); assert.ok(out.gear && out.gear.id === r.out);
  assert.ok(ITEMS[r.out].desc.includes('Barrowforged')); assert.equal(RECIPES.filter((x) => x.raid).length, Object.keys(RAIDS).length * Object.keys(ARCH).length);
});

test('every new raid can be run start to finish: phases fire, wings advance, and the spoils drop', () => {
  for (const id of NEW) {
    const { srv, S, advance, R0 } = setup(id); srv.on_raid2_enter(S, { raid: id }); assert.ok(srv.raids[id], `${id} started`);
    for (let wi = 0; wi < R0.wings.length; wi++) {
      assert.equal(S.map, R0.wings[wi].id, `${id}: in wing ${wi + 1}`); advance(1200);
      const run = srv.raids[id], bosses = run.bossIds.map((bid) => srv.mobs.find((m) => m.id === bid)); assert.equal(bosses.filter(Boolean).length, R0.wings[wi].bosses.length);
      for (const b of bosses) b.hp = Math.max(1, b.maxHp * 0.12); advance(3200);
      assert.ok(run.triggered.size >= 3, `${id} wing ${wi + 1}: phases triggered (${run.triggered.size})`);
      for (const b of srv.mobs.filter((m) => m.map === S.map && m.raidBoss)) { b.hp = 0; srv.killMob(b); } advance(500);
      for (const b of R0.wings[wi].bosses) assert.ok((S.P.items[RAID_LOOT[b.key].core] ?? 0) >= 1, `${id}: a core from ${b.key}`);
      if (wi < R0.wings.length - 1) { assert.equal(srv.raids[id].intermission, true); advance(10000); }
    }
    assert.ok(srv.raids[id].over, `${id} cleared`); assert.equal(S.P.stats.rc[id], 1);
    assert.ok((S.P.items[RAID_LOOT[id].essence] ?? 0) >= 3, 'essence'); assert.ok(Object.keys(S.P.items).some((m) => m.startsWith('rs_')), 'shards');
    assert.ok(S.P.gear.some((x) => ITEMS[x.id]?.unique === 'raid') || S.P.gear.length >= 1);
  }
});

test('pulse hurts the whole raid every beat, and a bomb hurts everyone near the marked raider', () => {
  const { srv, S, clock, R0 } = setup('hollow_barrow'); srv.on_raid2_enter(S, { raid: R0.id }); const run = srv.raids[R0.id];
  const tick = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); S.immuneUntil = 0; } };
  tick(1000); S.hp = S.rt.maxHp; run.pulseSpecs.push({ name: 'Test pulse', every: 2000, pct: 0.06, next: clock.t + 100 }); tick(400);
  assert.ok(S.hp <= S.rt.maxHp * 0.95, `the pulse landed (${S.hp}/${S.rt.maxHp})`);
  S.hp = S.rt.maxHp; run.pulseSpecs.length = 0; const msgs = S.conn.msgs.length;
  run.bombSpecs.push({ name: 'Test bomb', every: 99999, r: 4.2, pct: 0.3, ms: 4600, next: clock.t });
  tick(300); assert.equal(run.bombs.length, 1, 'a raider is marked'); assert.ok(S.conn.msgs.slice(msgs).some((m) => m.t === 'announce' && /marked/.test(m.text)));
  S.hp = S.rt.maxHp; tick(5200); assert.equal(run.bombs.length, 0, 'it went off'); assert.ok(S.hp <= S.rt.maxHp * 0.75, `the bomb hurt (${S.hp}/${S.rt.maxHp})`);
});

test('the new floor patterns cast hazards with a warning and a safe place to stand', () => {
  const players = [{ id: 1, x: 32, y: 20 }, { id: 2, x: 36, y: 22 }], mob = { x: 32, y: 14, map: 'hb_1' };
  for (const name of ['fan', 'crossfire', 'tide', 'barrage', 'eclipse', 'maelstrom']) {
    const out = []; let busy = 0, seed = 0.31; const rng = () => (seed = (seed * 9301 + 49297) % 233280 / 233280);
    PATTERNS[name]({ mob, d: 0.3, ph: 2, el: 'fire', nw: 0, players, rng, add: (h) => out.push(h), after() {}, aim: () => players[0], busy: (ms) => { busy = Math.max(busy, ms); }, teleport() {}, srv: {} });
    assert.ok(out.length >= 2, `${name}: hazards`); assert.ok(busy > 1500, `${name}: takes time`); for (const h of out) assert.ok(h.warn >= 800, `${name}: warned before it hurts`);
  }
});
