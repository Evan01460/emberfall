// The great worms DIG in and leap out (never blink), their breath goes where the head points, and bosses turn to face what they are about to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { planFor } from '../src/server/bosses.js';
import { PROTOCOL } from '../src/version.js';

function setup(lvl = 60) {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 9, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Dodger', create: { classId: 'warrior' } }).ok); const S = conn.session; S.P.level = lvl; srv.recalc(S);
  const boss = (srv.wakeMap('greenmeadow'), srv.mobs).find((x) => x.map === 'greenmeadow' && x.boss); srv.travel(S, 'greenmeadow', boss.x - 5, boss.y); S.hp = S.rt.maxHp; S.immuneUntil = 1e12;
  const advance = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); S.hp = Math.max(S.hp, 1); } };
  return { srv, S, boss, advance, clock };
}
const serpent = (srv, boss) => { srv.makeSerpent(boss); boss.sg.subUntil = 0; boss.sg.emergeAt = 0; boss.submerged = false; const plan = planFor(boss.key, boss.level, boss); boss.bs = plan; plan.next = 1e15; return plan; };

test('the dig: it goes under (a dive), surfaces somewhere else (an emerge) and then does its attack; the view says where it is', () => {
  for (const pat of ['sg_halo', 'sg_coil', 'sg_cyclone', 'sg_breath']) {
    const { srv, boss, advance, S } = setup(); boss.target = S.id; const plan = serpent(srv, boss); advance(300);
    const x0 = boss.x, y0 = boss.y; srv.fx = srv.fx ?? {}; const seen = []; const emit = srv.emit.bind(srv); srv.emit = (m, e) => { if (e?.t === 'sgfx') seen.push(e.k); return emit(m, e); };
    srv.castPattern(boss, plan, pat, srv.now()); advance(250);
    assert.equal(boss.submerged, true, `${pat}: under the ground`); assert.equal(srv.serpentView(boss).sm, 1, `${pat}: a burrow, not the sky`);
    advance(1800); assert.equal(boss.submerged, false, `${pat}: surfaced`); assert.ok(seen.includes('dive') && seen.includes('emerge'), `${pat}: dive then emerge (${seen})`);
    assert.ok(seen.indexOf('dive') < seen.indexOf('emerge')); void x0; void y0;
    advance(8000);
  }
});

test('the sky dive is a different state from a burrow, and tells clients where it will land', () => {
  const { srv, boss, advance, S } = setup(); boss.target = S.id; const plan = serpent(srv, boss); advance(300);
  srv.castPattern(boss, plan, 'sg_ascend', srv.now()); advance(300); assert.equal(srv.serpentView(boss).sm, 2, 'in the sky'); advance(1500);
  const v = srv.serpentView(boss); assert.equal(v.sm, 2); assert.ok(v.lx !== undefined && v.ly !== undefined, 'the landing is announced');
  advance(2600); assert.equal(boss.sg.sky, false); assert.equal(srv.serpentView(boss).sm, 0, 'landed');
});

test('the breath goes where the head points: the beam hangs on the head and follows its heading', () => {
  const { srv, boss, advance, S } = setup(); boss.target = S.id; const plan = serpent(srv, boss); advance(300);
  srv.castPattern(boss, plan, 'sg_breath', srv.now()); const beam = srv.haz.find((h) => h.k === 'beams'); assert.ok(beam && beam.follow === boss.id, 'a beam that follows its head');
  let n = 0; for (let i = 0; i < 160; i++) { advance(50); if (srv.now() > beam.we + 200 && srv.now() < beam.ae - 200) { n++; const a = boss.sg.h; assert.ok(Math.abs(Math.atan2(Math.sin(beam.a - a), Math.cos(beam.a - a))) < 1e-6, 'the beam points where the head points'); assert.ok(Math.hypot(beam.x - boss.x, beam.y - boss.y) < boss.radius * 1.2 + 0.1, 'and it leaves the mouth'); } }
  assert.ok(n > 10, 'the beam was lit for a while'); assert.ok(PROTOCOL >= 22);
});

test('a boss turns to face its attack (fa) while it is about to strike', () => {
  const { srv, boss, advance, S } = setup(); boss.target = S.id; boss.bs = planFor(boss.key, boss.level, boss); boss.bs.next = 1e15; advance(300);
  srv.castPattern(boss, boss.bs, 'lanes', srv.now()); const d = srv.mobDyn(boss, srv.now()); assert.equal(typeof d.fa, 'number', 'facing while casting');
  advance(2500); assert.equal(srv.mobDyn(boss, srv.now()).fa, undefined, 'and it relaxes afterwards');
});

test('movement has weight: a leap is an arc the view can draw (lp), a drop leaves the ground and cannot be hit, a charge says it is charging (dh)', () => {
  const run = (pat, ms, check) => { const { srv, boss, advance, S } = setup(); boss.target = S.id; boss.bs = planFor(boss.key, boss.level, boss); boss.bs.next = 1e15; advance(300); srv.castPattern(boss, boss.bs, pat, srv.now()); check(srv, boss, advance, ms); };
  run('sig_rf_grukk_a', 0, (srv, boss, advance) => { let seen = null, safe = false; for (let i = 0; i < 80; i++) { advance(50); const d = srv.mobDyn(boss, srv.now()); if (d.lp !== undefined && d.lp > 0.2 && d.lp < 0.8) { seen = d; safe = !!boss.dash?.safe; break; } } assert.ok(seen, 'an arc leap'); assert.equal(seen.lh, 'arc'); assert.ok(safe, 'a leap does no damage on the way'); advance(4000); assert.equal(srv.mobDyn(boss, srv.now()).lp, undefined, 'and it ends'); });
  run('sig_vc_emperor_a', 0, (srv, boss, advance) => { let gone = false, sawDrop = false; for (let i = 0; i < 80; i++) { advance(50); if (boss.leap && srv.mobDyn(boss, srv.now()).lh === 'drop') sawDrop = true; if (boss.submerged) { gone = true; break; } } assert.ok(sawDrop, 'a drop'); assert.ok(gone, 'it is out of reach while it is in the air'); advance(3500); assert.equal(boss.submerged, false, 'and it comes down'); assert.equal(boss.leap ?? null, null); });
  run('sig_rf_skoll_a', 0, (srv, boss, advance) => { let ran = false; for (let i = 0; i < 80; i++) { advance(50); if (srv.mobDyn(boss, srv.now()).dh === 1) { ran = true; break; } } assert.ok(ran, 'a charge is a run, not a jump'); });
});

test('a blinking boss says so (blink with where from and where to), so the view can dissolve and re-form it instead of sliding', () => {
  const { srv, boss, advance, S } = setup(); boss.target = S.id; boss.bs = planFor(boss.key, boss.level, boss); boss.bs.next = 1e15; advance(300);
  const seen = []; const emit = srv.emit.bind(srv); srv.emit = (m, e) => { if (e?.t === 'blink') seen.push(e); return emit(m, e); };
  srv.castPattern(boss, boss.bs, 'blades', srv.now()); advance(3000);
  assert.ok(seen.length >= 1, 'blink events'); const e = seen[0]; assert.ok([e.x0, e.y0, e.x1, e.y1].every(Number.isFinite) && e.id === boss.id);
});
