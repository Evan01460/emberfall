// Levelling pace: a very long road (level 50 takes days of play) that stays varied - elites, bosses, dungeons, raids, region goals, bounties and requests are the fast lane,
// and everything that pays XP for something other than a kill is priced in "minutes of grinding".
import test from 'node:test';
import assert from 'node:assert/strict';
import { killsPerLevel, xpSlow, activityXp, grindXpPerMinute, VARIETY, GRIND_KILLS_PER_HOUR, PACE, computeRewards, killXpAt, xpForLevel } from '../src/units.js';
import { Rng } from '../src/rng.js';
import { ENEMIES } from '../src/data.js';
import { adventureGoals } from '../src/adventure.js';
import { ZONES } from '../src/data.js';

const total = (a, b) => { let s = 0; for (let l = a; l < b; l++) s += killsPerLevel(l); return s; };
const hours = (n) => n / GRIND_KILLS_PER_HOUR;

test('the road is very long: about 30 hours of pure killing to level 50 ("days" of real play), and it never gets quicker', () => {
  assert.ok(hours(total(1, 10)) > 0.3 && hours(total(1, 10)) < 0.8, `to 10: ${hours(total(1, 10)).toFixed(1)} h - the first levels still come in minutes`);
  assert.ok(hours(total(1, 30)) > 4 && hours(total(1, 30)) < 8, `to 30: ${hours(total(1, 30)).toFixed(1)} h`);
  assert.ok(hours(total(1, 50)) > 25 && hours(total(1, 50)) < 36, `to 50: ${hours(total(1, 50)).toFixed(1)} h`);
  assert.ok(hours(total(1, 100)) > 250 && hours(total(1, 100)) < 550, `to 100: ${hours(total(1, 100)).toFixed(0)} h`);
  for (let l = 1; l < 99; l++) assert.ok(killsPerLevel(l + 1) >= killsPerLevel(l) * 0.999, `level ${l + 1} is not quicker than ${l}`);
  assert.ok(killsPerLevel(1) < 14, 'the very first level is a couple of minutes');
  assert.ok(PACE(1) >= 1.5 && PACE(100) <= 6 && PACE(50) <= 10, 'stretched, not strangled');
  for (let l = 1; l < 100; l++) assert.ok(PACE(l) > 0, 'pace is defined everywhere');
});

test('grinding pays what the target says: the XP a level needs / the kills it should take', () => {
  for (const L of [10, 30, 60, 90]) { const need = xpForLevel(L), kills = need / (xpSlow(L) * killXpAt(L)); assert.ok(Math.abs(kills / killsPerLevel(L) - 1) < 0.02 || xpSlow(L) >= 3, `level ${L}: ${kills.toFixed(0)} vs ${killsPerLevel(L).toFixed(0)}`); }
});

test('elites ~4x and bosses up to ~12x a kill', () => {
  const key = Object.keys(ENEMIES).find((k) => ENEMIES[k].boss), ek = Object.keys(ENEMIES).find((k) => ENEMIES[k].tough && !ENEMIES[k].boss), rng = new Rng(2);
  const lvl = 40, one = (k, f) => computeRewards([{ key: k, level: lvl, ...f }], lvl, rng).xp, plain = one(Object.keys(ENEMIES)[5], {});
  assert.ok(one(ek, { elite: true }) <= plain * 4.2 + 1, 'elite capped near 4 kills'); assert.ok(one(key, { boss: true }) <= killXpAt(lvl) * xpSlow(lvl) * 12 + 1, 'boss capped near 12 kills');
});

test('activities pay minutes of grinding x VARIETY - the same rate at every level, so variety is ~1.5x faster and never 10x faster', () => {
  assert.equal(VARIETY, 1.5);
  for (const L of [1, 10, 30, 50, 75, 100]) {
    const perMin = grindXpPerMinute(L), levelMinutes = xpForLevel(L) / perMin;                     // minutes of grinding that one level takes
    assert.ok(Math.abs(levelMinutes - (killsPerLevel(L) / GRIND_KILLS_PER_HOUR) * 60) / levelMinutes < 1e-9, `level ${L}: grind minutes per level`);
    assert.ok(Math.abs(activityXp(L, 20) / (perMin * 20) - VARIETY) < 0.01, `level ${L}: 20 minutes of activity are worth ${VARIETY}x of grinding`);
    assert.ok(activityXp(L, 0.0001) >= 1, 'always at least one point');
  }
  // a whole region's goals (+ its mastery) are worth roughly an hour of grinding, never several levels
  const z = Object.values(ZONES).find((x) => x.lvl >= 30 && x.lvl <= 40 && !x.dungeon && x.enemies?.length), a = adventureGoals(z.id), sum = a.goals.reduce((s, g) => s + g.xp, 0) + a.mastery.xp;
  const lvlXp = xpForLevel(z.lvl); const grindMin = sum / grindXpPerMinute(z.lvl); assert.ok(grindMin > 40 && grindMin < 140, `a region's goals (about 45 minutes of play) pay ${grindMin.toFixed(0)} minutes of grinding at level ${z.lvl}`);
});

test('every flat XP payout in the game is relative to the level, so no activity out-levels the grind however deep the road gets', () => {
  // a dungeon clear (14 min), a help request (~7 min), an errand (6 min): each pays its minutes x 1.5 at EVERY level - never a fixed number that the XP curve overtakes
  for (let L = 1; L <= 100; L += 3) for (const min of [6, 7, 14]) { const x = activityXp(L, min), g = grindXpPerMinute(L) * min; assert.ok(x >= g * 1.45 - 1 && x <= g * 1.55 + 1, `${min} min at level ${L}: ${x} vs ${g.toFixed(0)}`); }
});
