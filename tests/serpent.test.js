import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { RAIDS } from '../src/raids.js';
import { getMap, dist } from '../src/world.js';
import { ENEMIES } from '../src/data.js';

function setup(raidId, wing) {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 33, now: () => clock.t }), R0 = RAIDS[raidId];
  const conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null }; assert.ok(srv.join(conn, { name: 'Raider', create: { classId: 'warrior' } }).ok); const S = conn.session;
  S.P.level = 99; srv.recalc(S);
  const gate = getMap(R0.entry.map).points.find((p) => p.role === 'raid2' && p.raid === raidId); srv.travel(S, R0.entry.map, gate.x, gate.y + 1.5);
  const advance = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); S.hp = S.rt.maxHp; S.immuneUntil = clock.t + 1000; } };
  srv.on_raid2_enter(S, { raid: R0.id });
  for (let wi = 0; wi < wing; wi++) { advance(1500); for (const b of srv.mobs.filter((m) => m.map === S.map && m.raidBoss)) { b.hp = 0; srv.killMob(b); } advance(500); advance(10000); }
  advance(3000);
  return { srv, S, conn, clock, advance, R0 };
}

test('the wyrmcrown worms are segmented giants: a head and a body that hunts round the arena, one health pool, hit once per attack', () => {
  const { srv, S, advance, conn } = setup('wyrmcrown', 1);
  const worms = srv.mobs.filter((m) => m.map === S.map && m.raidBoss); assert.equal(worms.length, 2); for (const w of worms) assert.ok(w.sg && w.sg.segs.length >= 15, 'segmented');
  const w = worms[0], start = [w.x, w.y]; let moved = 0, last = start; const seen = new Set();
  for (let i = 0; i < 400; i++) { advance(100); if (w.bs?.last) seen.add(w.bs.last); moved += dist(last[0], last[1], w.x, w.y); last = [w.x, w.y]; }
  assert.ok(moved > 60, 'it slithers around the arena (' + moved.toFixed(0) + ')');
  assert.ok(w.sg.segs.every((s, i) => i === 0 || dist(s.x, s.y, w.sg.segs[i - 1].x, w.sg.segs[i - 1].y) < 2.5), 'the body is one piece');
  // every part can be hit; an attack that covers the whole body still hits the boss once
  const seg = w.sg.segs[8]; S.x = seg.x + 0.3; S.y = seg.y; S.map = w.map;
  w.submerged = false; w.sg.subUntil = 0; w.immune = false; const hp0 = w.hp; srv.hit(S, seg, 40, 'blunt', { id: 'test' }, 0); assert.ok(w.hp < hp0, 'a body part hurts the boss');
  const big = srv.targetsFor(S, { x: w.x, y: w.y, r: 40 }).filter((t) => t === w || t.segOf === w); assert.equal(big.length, 1, 'a huge blast offers one target per boss');
  const msgs = conn.msgs.filter((m) => m.t === 'snap' && m.mobs?.some((x) => x.sg)); assert.ok(msgs.length, 'snapshots carry the body');
});
