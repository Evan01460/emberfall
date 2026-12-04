// Levelling pace: a long road (more playtime than before) that stays varied - elites, bosses, dungeons, raids and region goals are the fast lane.
import test from 'node:test';
import assert from 'node:assert/strict';
import { killsPerLevel, xpSlow, xpSlowActivity, PACE, computeRewards, killXpAt, xpForLevel } from '../src/units.js';
import { Rng } from '../src/rng.js';
import { ENEMIES } from '../src/data.js';

const total = (a, b) => { let s = 0; for (let l = a; l < b; l++) s += killsPerLevel(l); return s; };

test('the road is long: ~130 hours of pure killing to level 100, never a level that gets faster than the one before', () => {
  const hours = (n) => n / 300;
  assert.ok(hours(total(1, 30)) > 1.6 && hours(total(1, 30)) < 3, `to 30: ${hours(total(1, 30)).toFixed(1)} h`);
  assert.ok(hours(total(1, 100)) > 110 && hours(total(1, 100)) < 160, `to 100: ${hours(total(1, 100)).toFixed(0)} h`);
  for (let l = 1; l < 99; l++) assert.ok(killsPerLevel(l + 1) >= killsPerLevel(l) * 0.999, `level ${l + 1} is not quicker than ${l}`);
  assert.ok(killsPerLevel(1) < 12, 'the very first levels are still a couple of minutes each');
  assert.ok(PACE(1) >= 1.5 && PACE(100) <= 2, 'stretched, not strangled');
});

test('grinding pays what the target says: the XP a level needs / the kills it should take', () => {
  for (const L of [10, 30, 60, 90]) { const need = xpForLevel(L), kills = need / (xpSlow(L) * killXpAt(L)); assert.ok(Math.abs(kills / killsPerLevel(L) - 1) < 0.02 || xpSlow(L) >= 3, `level ${L}: ${kills.toFixed(0)} vs ${killsPerLevel(L).toFixed(0)}`); }
});

test('variety is the fast lane: elites ~4x and bosses up to ~12x a kill, and activity XP is the old payout, worth PACE x more than a grind kill would suggest', () => {
  const key = Object.keys(ENEMIES).find((k) => ENEMIES[k].boss), ek = Object.keys(ENEMIES).find((k) => ENEMIES[k].tough && !ENEMIES[k].boss), rng = new Rng(2);
  const lvl = 40, one = (k, f) => computeRewards([{ key: k, level: lvl, ...f }], lvl, rng).xp, plain = one(Object.keys(ENEMIES)[5], {});
  assert.ok(one(ek, { elite: true }) <= plain * 4.2 + 1, 'elite capped near 4 kills'); assert.ok(one(key, { boss: true }) <= killXpAt(lvl) * xpSlow(lvl) * 12 + 1, 'boss capped near 12 kills');
  for (const L of [10, 50, 90]) assert.ok(Math.abs(xpSlowActivity(L) / xpSlow(L) - PACE(L)) < 1e-9);
});
