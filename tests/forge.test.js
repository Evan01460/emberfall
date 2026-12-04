// The Soulsmith's own basic attack: two quick hammer swings, then a slam that stuns and leaves the target more vulnerable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../src/skilldata.js';
import { BASICS } from '../src/data.js';
import { GameServer } from '../src/server/gameserver.js';

test('the forge combo is swing, swing, slam - the slam hits hardest, stuns, and marks the target', () => {
  const c = COMBOS.forge; assert.equal(c.steps.length, 3);
  assert.ok(c.steps[2].power > c.steps[0].power * 2 && c.steps[2].stun > 0 && c.steps[2].vuln.v > 0);
  assert.equal(c.steps[0].dir, -c.steps[1].dir, 'the two swings go opposite ways');
  assert.equal(BASICS.soulsmith.combo, 'forge'); assert.equal(BASICS.soulsmith.vfx, 'forge_swing'); assert.equal(BASICS.soulsmith.type, 'blunt');
});

test('three clicks: the third one stuns and marks what it hits', () => {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 9, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Smith', create: { classId: 'warrior' } }).ok); const S = conn.session; S.P.classId = 'soulsmith'; S.P.level = 30; srv.recalc(S); S.hp = S.rt.maxHp; S.immuneUntil = 1e12;
  srv.wakeMap('greenmeadow'); const m = srv.mobs.find((x) => x.map === 'greenmeadow' && !x.boss); srv.travel(S, 'greenmeadow', m.x - 1.4, m.y); for (const x of srv.mobs) if (x.map === 'greenmeadow') { x.hp = x.maxHp = 1e9; x.atk = 0; x.script = { mode: 'hold' }; }
  const near = () => srv.mobs.filter((x) => x.map === 'greenmeadow' && Math.hypot(x.x - S.x, x.y - S.y) < 3);
  const vfx = [];
  for (let i = 0; i < 3; i++) { clock.t += 900; const from = conn.msgs.length; srv.handle(conn, { t: 'atk', a: 0, tx: m.x, ty: m.y }); for (let j = 0; j < 4; j++) { clock.t += 50; srv.tick(); } vfx.push(conn.msgs.slice(from).flatMap((q) => q.ev ?? []).filter((e) => e.t === 'dmg' && e.k === 'mob').reduce((a, e) => a + e.v, 0)); }
  assert.ok(vfx.every((d) => d > 0), `every swing lands (${vfx})`);
  assert.ok(vfx[2] > vfx[0], `the slam hits harder than the opener (${vfx})`);
  assert.ok(near().some((x) => x.stunUntil > clock.t), 'the slam stuns'); assert.ok(near().some((x) => x.vulnUntil > clock.t), 'and leaves it vulnerable');
});
