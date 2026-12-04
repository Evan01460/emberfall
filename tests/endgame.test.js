// Content after level 100: Paragon levels and Heroic raids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { RAIDS } from '../src/raids.js';
import { getMap } from '../src/world.js';
import { MAX_LEVEL } from '../src/data.js';
import { rtStats } from '../src/units.js';
import * as R from '../src/rules.js';

function join(level = MAX_LEVEL) {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 5, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Elder', create: { classId: 'warrior' } }).ok); const S = conn.session; S.P.level = level; srv.recalc(S);
  return { srv, S, conn, clock };
}

test('Paragon: past level 100 experience fills a bar, each full bar is a level worth +1% HP and damage', () => {
  const { S } = join(); const P = S.P; P.xp = 0; delete P.para; delete P.pxp;
  const base = rtStats(P); assert.equal(R.xpNeed(P), R.paraNeed(P));
  assert.deepEqual(R.gainXp(P, R.paraNeed(P) - 1), [], 'no ordinary level-ups past 100'); assert.equal(P.para ?? 0, 0);
  R.gainXp(P, 1); assert.equal(P.para, 1); assert.equal(P.pxp, 0);
  const s1 = rtStats(P); assert.ok(Math.abs(s1.maxHp / base.maxHp - 1.01) < 0.002, 'one level: +1% HP'); assert.ok(Math.abs(s1.dmgMult / base.dmgMult - 1.01) < 1e-6, '+1% damage');
  R.gainXp(P, R.paraNeed(P) + R.paraNeed({ para: 2 }) + R.paraNeed({ para: 3 }) + 5); assert.equal(P.para, 4); assert.equal(P.pxp, 5, 'leftover carries over');
  P.para = 99; P.pxp = 0; R.gainXp(P, R.paraNeed(P)); assert.equal(P.para, 100); R.gainXp(P, R.paraNeed(P) + 1); assert.equal(P.para, 101, 'there is no last Paragon level'); assert.ok(R.xpNeed(P) > R.paraNeed({ para: 99 }), 'each costs more than the last');
  assert.ok(Math.abs(rtStats(P).maxHp / base.maxHp - 2.01) < 0.003 && rtStats(P).dmgMult / base.dmgMult > 2, 'past 100 it keeps adding +1% each');
});

test('Paragon: below level 100 nothing changes; a new level is announced once and the HUD sees the bar', () => {
  const lo = join(60); const before = lo.S.P.xp; R.gainXp(lo.S.P, 10); assert.equal(lo.S.P.xp, before + 10); assert.equal(lo.S.P.para ?? 0, 0); assert.equal(lo.S.P.pxp ?? 0, 0);
  const { srv, S, conn } = join(); S.P.xp = 0; R.gainXp(S.P, R.paraNeed(S.P) + 7); S.dirtyMe = true; srv.lastMe = 0; srv.tick(); srv.tick();
  const toasts = conn.msgs.filter((m) => m.t === 'toast' && /PARAGON 1/.test(m.msg ?? '')); assert.equal(toasts.length, 1, 'announced exactly once');
  const me = srv.meView(S); assert.equal(me.para, 1); assert.equal(me.xp, 7); assert.equal(me.xpNeed, R.paraNeed(S.P));
});

test('Heroic raids: level-100 only, tougher bosses, richer spoils', () => {
  const id = Object.keys(RAIDS)[0], R0 = RAIDS[id];
  const run = (level, heroic) => {
    const { srv, S, clock } = join(level); const gate = getMap(R0.entry.map).points.find((p) => p.role === 'raid2' && p.raid === id); srv.travel(S, R0.entry.map, gate.x, gate.y + 1.5);
    srv.on_raid2_enter(S, { raid: id, heroic }); const r = srv.raids[id]; return { srv, S, r, clock, boss: r && srv.mobs.find((m) => m.raidBoss) };
  };
  const low = run(Math.max(R0.minLevel, 50), true); assert.equal(low.r, undefined, 'a level-50 hero cannot enter heroic');
  const norm = run(MAX_LEVEL, false), hero = run(MAX_LEVEL, true);
  assert.ok(norm.r && hero.r && hero.r.heroic && !norm.r.heroic);
  assert.ok(hero.boss.maxHp / norm.boss.maxHp > 2.4 && hero.boss.maxHp / norm.boss.maxHp < 2.8, 'about 2.6x health');
  assert.ok(hero.boss.atk > norm.boss.atk * 1.4, 'hits harder');
  const g0 = norm.S.P.gilt, g1 = hero.S.P.gilt; norm.srv.raidLoot2(norm.S, norm.r, 0, false); hero.srv.raidLoot2(hero.S, hero.r, 0, false);
  assert.ok(hero.S.P.gilt - g1 > (norm.S.P.gilt - g0) * 2, 'heroic pays 2.5x gilt'); assert.ok((hero.S.P.pxp ?? 0) + (hero.S.P.para ?? 0) * 1e6 > 0, 'and fills the Paragon bar');
  assert.equal(norm.srv.raid2Status(norm.S, id).heroic, true, 'the gate offers Heroic to level 100');
});
