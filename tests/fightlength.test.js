// Fight-length balance, measured on the live server with scripts/fightsim.mjs: every class variant is geared as the model expects, spends 20 s on a dummy, and the real monsters of its
// level band are timed against that damage. These tests pin the bands the HP_CAL table (src/units.js) was fitted to, so a later change to damage or monster numbers cannot quietly
// turn the standing world into a pushover or a slog.
import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, variants } from '../scripts/fightsim.mjs';
import { calFor, CAL_LEVELS, HP_CAL, enemyStats } from '../src/units.js';
import { GameServer } from '../src/server/gameserver.js';
import { ZONES } from '../src/data.js';

const VARS = Object.fromEntries(variants().map((v) => [v.id, v]));
const BASE = ['warrior/brute', 'mage/pyromancer', 'archer/ranger', 'blacksmith/weaponsmith'];
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

test('HP_CAL is a sane table: one factor per level on the grid, elites cut hardest, interpolated smoothly', () => {
  for (const r of ['mob', 'elite', 'boss']) { assert.equal(HP_CAL[r].length, CAL_LEVELS.length); assert.ok(HP_CAL[r].every((x) => x > 0.05 && x < 2.5)); }
  assert.equal(calFor('mob', 1), HP_CAL.mob[0]); assert.equal(calFor('boss', 100), HP_CAL.boss.at(-1)); assert.equal(calFor('mob', 500), HP_CAL.mob.at(-1), 'clamped past the grid');
  for (let L = 1; L < 100; L++) for (const r of ['mob', 'elite', 'boss']) assert.ok(Math.abs(calFor(r, L + 1) - calFor(r, L)) < 0.25, `${r} ${L}: no cliffs between neighbouring levels`);
  for (let L = 5; L <= 100; L += 5) assert.ok(calFor('elite', L) < calFor('mob', L), 'elites are cut more than ordinary monsters (their base health was ~10x)');
});

test('the standing world uses the calibration, summons and raids do not', () => {
  const srv = new GameServer({ seed: 3, now: () => 1e6 }), z = ZONES.quarry;
  const world = srv.newMob('quarry', z, 40, 20, false, false, { forceKey: 'rock_hound', forceLevel: 40 }), temp = srv.newMob('quarry', z, 40, 20, false, false, { forceKey: 'rock_hound', forceLevel: 40, temp: true });
  const raw = enemyStats('rock_hound', 40, 'mob').maxHp;
  assert.equal(temp.maxHp, raw, 'a summon keeps its authored health'); assert.equal(world.maxHp, Math.round(raw * calFor('mob', 40)), 'a zone monster is scaled to the target fight length');
});

test('geared on-level fights land in their bands: ordinary monster seconds, elite under two minutes, boss a few minutes - and nobody is a one-shot or a slog', () => {
  for (const L of [20, 60, 100]) for (const id of BASE) {
    const r = audit(VARS[id], L, 'expected');
    assert.ok(r.mob.ttk > 2 && r.mob.ttk < 24, `${id} L${L}: monster ${r.mob.ttk.toFixed(1)} s`);
    assert.ok(r.elite.ttk > 12 && r.elite.ttk < 130, `${id} L${L}: elite ${r.elite.ttk.toFixed(0)} s`);
    assert.ok(r.boss.ttk > 40 && r.boss.ttk < 360, `${id} L${L}: boss ${r.boss.ttk.toFixed(0)} s`);
    assert.ok(r.mob.hitPct > 0.5 && r.mob.hitPct < 14, `${id} L${L}: a monster's hit takes ${r.mob.hitPct.toFixed(1)}% of health`);
    assert.ok(r.boss.hitPct > r.mob.hitPct, 'a boss hits harder than an ordinary monster');
  }
});

test('gear is worth having at every stage and decisive late: bare players fight 2x longer by mid-game and 3x+ by the end, and take bigger bites', () => {
  for (const [L, ratio] of [[20, 1.5], [60, 2.5], [100, 3]]) {
    const t = (g) => med(BASE.map((id) => audit(VARS[id], L, g).mob.ttk)), h = (g) => med(BASE.map((id) => audit(VARS[id], L, g).mob.hitPct));
    assert.ok(t('bare') > t('expected') * ratio, `L${L}: bare ${t('bare').toFixed(0)} s vs geared ${t('expected').toFixed(0)} s`);
    assert.ok(h('bare') > h('expected') * 1.4, `L${L}: bare ${h('bare').toFixed(1)}% vs geared ${h('expected').toFixed(1)}% a hit`);
  }
  const bare1 = audit(VARS['warrior/brute'], 1, 'bare'); assert.ok(bare1.mob.ttk < 16 && bare1.mob.hitPct < 20, 'the first fights are playable with nothing but your class');
});

test('class spread: no base ascension path is a weapon-less decoration (damage within 3x of the median) and tanks do take less', () => {
  const ids = Object.keys(VARS).filter((id) => VARS[id].kind === 'base');
  for (const L of [30, 80]) {
    const rows = ids.map((id) => ({ id, ...audit(VARS[id], L, 'expected') })), m = med(rows.map((r) => r.mob.ttk));
    for (const r of rows) assert.ok(r.mob.ttk < m * 3 && r.mob.ttk > m / 3, `${r.id} L${L}: ${r.mob.ttk.toFixed(1)} s vs median ${m.toFixed(1)} s`);
    const hit = (id) => rows.find((r) => r.id === id).mob.hitPct;
    assert.ok(hit('warrior/bulwark') < hit('mage/pyromancer') * 0.6 && hit('warrior/brute') < hit('archer/ranger') * 0.7, 'plate takes clearly less than cloth and leather');
    assert.ok(hit('mage/pyromancer') < hit('warrior/brute') * 6, 'but the cloth caster is not made of paper either');
  }
});

test('the power ladder survives: mythic > hidden > base in damage, on a real fight', () => {
  const ttk = (id) => audit(VARS[id], 60, 'expected').mob.ttk, b = med(BASE.map(ttk)), hid = med(['desperado', 'archivist', 'soulsmith', 'broker'].map(ttk)), myth = med(['apostle', 'void_sovereign', 'titan_forgemaster', 'philosopher', 'gilded'].map(ttk));
  assert.ok(hid < b, `hidden ${hid.toFixed(1)} s vs base ${b.toFixed(1)} s`); assert.ok(myth < hid * 0.75, `mythic ${myth.toFixed(1)} s vs hidden ${hid.toFixed(1)} s`);
});
