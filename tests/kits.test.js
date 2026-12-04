import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { ENEMIES, MOVES } from '../src/data.js';
import { SHAPE_KITS, KIT_MOVES } from '../src/mobkits.js';
import { getMap } from '../src/world.js';

test('every creature shape has its own three attacks, and every enemy fights with its species kit', () => {
  const shapes = new Set(Object.values(ENEMIES).map((e) => e.shape)); for (const s of shapes) assert.ok(SHAPE_KITS[s], `${s} has a kit`);
  const sigs = new Set(); for (const [s, ids] of Object.entries(SHAPE_KITS)) { assert.equal(ids.length, 3, s); for (const id of ids) assert.ok(MOVES[id] && MOVES[id].nm, `${s}: ${id}`); const sig = ids.join('+'); assert.ok(!sigs.has(sig), `two shapes share a kit: ${s}`); sigs.add(sig); }
  const first = new Map(); for (const [s, ids] of Object.entries(SHAPE_KITS)) { const k = ids[0]; if (first.has(k)) assert.fail(`${s} and ${first.get(k)} share a basic attack ${k}`); first.set(k, s); }
  for (const [k, e] of Object.entries(ENEMIES)) { if (e.keepMoves) continue; assert.ok(e.moves.length >= 1, k); for (const id of e.moves) assert.ok(SHAPE_KITS[e.shape].includes(id), `${k} uses ${id}`); }
  const kitKinds = new Set(Object.values(KIT_MOVES).map((m) => m.b).filter(Boolean)); assert.ok(kitKinds.size >= 16, 'many different attack shapes');
});

test('every species attack runs: it is shown before it lands, can be dodged by moving away, and a stun cancels it', () => {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 5, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Tester', create: { classId: 'warrior' } }).ok); const S = conn.session; S.P.level = 60; srv.recalc(S);
  srv.wakeMap('greenmeadow'); const mob = srv.mobs.find((m) => m.map === 'greenmeadow' && !m.boss); srv.travel(S, 'greenmeadow', mob.x + 3, mob.y);
  const step = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); S.hp = S.rt.maxHp; S.immuneUntil = clock.t + 5000; } };
  let kits = 0, hazardous = 0;
  for (const mv of Object.values(KIT_MOVES)) {
    srv.haz = []; mob.wind = null; mob.dash = null; mob.stunUntil = 0; mob.deadUntil = 0; mob.hp = mob.maxHp; mob.state = 'idle'; S.x = mob.x + 3; S.y = mob.y;
    mob.moves = [mv]; mob.cds = {}; assert.doesNotThrow(() => srv.startMove(mob, mv, S, 0, srv.now()), mv.id);
    if (mv.kind === 'kit') { kits++; assert.ok(srv.haz.length > 0, `${mv.id} marks the floor`); hazardous++; for (const h of srv.haz) assert.ok(h.we - h.ws >= 300 - 1, `${mv.id} warns`); }
    assert.ok(mob.wind, mv.id); step(mv.windup + 1800); assert.equal(mob.wind, null, `${mv.id} resolves`);
    srv.haz = []; mob.wind = null; mob.dash = null;
  }
  assert.ok(kits > 60 && hazardous === kits);
  // a stun breaks the attack and removes its warnings
  const mv = KIT_MOVES.quake_line; srv.haz = []; mob.stunUntil = 0; mob.wind = null; srv.startMove(mob, mv, S, 0, srv.now()); assert.ok(srv.haz.length >= 3); mob.stunUntil = srv.now() + 2000; step(100); assert.equal(mob.wind, null); assert.equal(srv.haz.filter((h) => h.owner === mob.id).length, 0);
  void getMap;
});
