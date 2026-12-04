// Enemies are built for the player who is expected to meet them (their level, the gear they could have made by then): the first zones are playable bare, the mid-game
// assumes gear, and the late game is brutal without it. Role (ordinary / elite / boss) decides how many hits that player takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
import { ITEMS, ZONES, fits } from '../src/data.js';
import { rtStats, enemyStats, mobHitFor, calcDamage, refPlayer, gearReliance, expectedTier, expectedUp, expectedTrain, typicalPower, hitsToKill, HP_SCALE } from '../src/units.js';
import { GameServer } from '../src/server/gameserver.js';

const SL = ['weapon', 'head', 'chest', 'legs', 'feet', 'ring', 'charm'];
function player(L, geared, cls = 'warrior', up = expectedUp(L), para = 0) {
  const P = R.newPlayer({ id: 'x', name: 'x', classId: cls }); P.level = L; P.para = para; P.train = expectedTrain(L);   // (the model's hero has done about half of the Training his level allows)
  const t = geared ? expectedTier(L) : null;
  if (t) for (const s of SL) { let best = null, bs = -1; for (const [id, it] of Object.entries(ITEMS)) { if (!id.startsWith(`${t}_`) || it.slot !== s || !fits(id, cls)) continue; const sc = (it.atk ?? 0) * 3 + (it.def ?? 0) * 2 + (it.hp ?? 0) / 5; if (sc > bs) { bs = sc; best = id; } } if (best) R.equip(P, R.addGear(P, { id: best, q: 0.85, up }).uid); }
  return rtStats(P);
}
const foe = (L, role) => { const z = Object.values(ZONES).find((q) => q.lvl >= L - 1 && q.enemies?.length && !q.dungeon && !q.raid && !q.spire), key = role === 'mob' ? z.enemies[0] : role === 'elite' ? (z.elite ?? z.enemies[0]) : (z.boss ?? z.enemies[0]), lv = L + (role === 'mob' ? 0 : 2), st = enemyStats(key, lv, role); return { st, mob: { level: lv, role, atk: st.atk, atk0: st.atk, boss: role === 'boss', elite: role === 'elite' }, lv }; };
// how many of its ordinary hits (a typical move; bosses use bigger ones) a player takes, and how hard he hits back (damage factor)
const hitsToDie = (P, role, L) => { const { mob, lv } = foe(L, role); return P.maxHp / (mobHitFor(mob, typicalPower(lv) * (role === 'boss' ? 1.5 : role === 'elite' ? 1.3 : 1), P) * 1.3 * HP_SCALE); };
const hitBack = (P, role, L) => calcDamage(100, P.atk, foe(L, role).st.def) / 100;

test('the expected player: bare in the first zones, fully geared from level 50, and growing with level', () => {
  assert.equal(gearReliance(5), 0); assert.ok(gearReliance(25) > 0.2 && gearReliance(25) < 0.8); assert.equal(gearReliance(50), 1); assert.equal(gearReliance(100), 1);
  let last = 0; for (const L of [1, 10, 20, 35, 50, 70, 100]) { const r = refPlayer(L); assert.ok(r.hp > last, `HP rises at ${L}`); last = r.hp; }
  assert.equal(expectedTier(3), null, 'no gear yet'); assert.ok(expectedTier(100));
});

test('roles: a boss lets the expected player take fewer hits than an elite, and an elite fewer than an ordinary monster', () => {
  for (const L of [3, 15, 40, 70, 100]) { assert.ok(hitsToKill('boss', L) < hitsToKill('elite', L) && hitsToKill('elite', L) < hitsToKill('mob', L), `level ${L}`); }
});

test('first zones are playable without gear, and gear makes them easier', () => {
  for (const L of [3, 8, 14]) {
    const bare = player(L, false); assert.ok(hitsToDie(bare, 'mob', L) >= 11, `bare level ${L} survives ordinary monsters (${hitsToDie(bare, 'mob', L).toFixed(1)})`);
    assert.ok(hitsToDie(bare, 'boss', L) >= 4, `bare level ${L} survives a few boss hits`); assert.ok(hitBack(bare, 'mob', L) >= 1.2, 'and still hurts them');
  }
  const L = 14; assert.ok(hitsToDie(player(L, true), 'mob', L) > hitsToDie(player(L, false), 'mob', L) * 1.5, 'gear helps early');
});

test('the mid-game takes gear into account: a bare player struggles, a geared one is comfortable', () => {
  for (const L of [28, 40, 52]) {
    const bare = player(L, false), gear = player(L, true);
    assert.ok(hitsToDie(gear, 'mob', L) > hitsToDie(bare, 'mob', L) * 1.8, `level ${L}: gear almost triples the hits you survive`);
    assert.ok(hitsToDie(gear, 'boss', L) >= 10 && hitsToDie(gear, 'boss', L) <= 28, `level ${L}: a geared warrior takes about ${hitsToDie(gear, 'boss', L).toFixed(0)} boss hits`);
    assert.ok(hitBack(gear, 'mob', L) > hitBack(bare, 'mob', L) * 1.2, `level ${L}: gear also hits harder`);
  }
});

test('the late game is extremely hard without gear, and well-tuned with it', () => {
  for (const L of [72, 90, 100]) {
    const bare = player(L, false), gear = player(L, true);
    assert.ok(hitsToDie(bare, 'mob', L) <= 15 && hitsToDie(bare, 'boss', L) <= 7, `level ${L}: bare dies to ${hitsToDie(bare, 'mob', L).toFixed(1)} / ${hitsToDie(bare, 'boss', L).toFixed(1)} hits`);
    assert.ok(hitBack(bare, 'boss', L) <= 0.5 && hitBack(gear, 'boss', L) >= 1.5, `level ${L}: bare hits for ${hitBack(bare, 'boss', L).toFixed(2)}x, geared for ${hitBack(gear, 'boss', L).toFixed(2)}x`);
    assert.ok(hitsToDie(gear, 'mob', L) >= 30 && hitsToDie(gear, 'mob', L) <= 55 && hitsToDie(gear, 'boss', L) >= 12 && hitsToDie(gear, 'boss', L) <= 26, `level ${L}: geared`);
  }
});

test('classes in robes are squishier than plate, but not worlds apart', () => {
  const L = 100, w = hitsToDie(player(L, true, 'warrior'), 'mob', L), m = hitsToDie(player(L, true, 'mage'), 'mob', L);
  assert.ok(w > m && w < m * 4, `warrior ${w.toFixed(0)} vs mage ${m.toFixed(0)}`);
});

test('every spawned monster carries its role and the base attack the hit model measures enrage and heroic against', () => {
  const srv = new GameServer({ seed: 3, now: () => 1_000_000 }); srv.wakeMap('greenmeadow');
  const mobs = srv.mobs.filter((m) => m.map === 'greenmeadow'); assert.ok(mobs.length);
  for (const m of mobs) { assert.ok(['mob', 'elite', 'boss'].includes(m.role), `${m.key}: ${m.role}`); assert.equal(m.atk0, m.atk); assert.equal(m.role, m.boss ? 'boss' : m.elite ? 'elite' : 'mob'); }
});

test('a raised attack (enrage, heroic) hits harder, and a level-100 boss does not one-shot a geared player', () => {
  const L = 100, P = player(L, true), { mob } = foe(L, 'boss'), base = mobHitFor(mob, 40, P), mad = mobHitFor({ ...mob, atk: mob.atk * 1.45 }, 40, P);
  assert.ok(mad > base * 1.4 && mad < base * 1.5);
  assert.ok(base * 1.3 * HP_SCALE < P.maxHp * 0.15, 'one big boss hit stays under 15% of a geared player\'s health');
});

test('there is no ceiling: better than expected is always better, with diminishing but never zero returns', () => {
  const L = 100, exp = player(L, true), best = player(L, true, 'warrior', 99, 100), mid = player(L, true, 'warrior', 60, 30);
  assert.ok(hitBack(best, 'boss', L) > hitBack(mid, 'boss', L) && hitBack(mid, 'boss', L) > hitBack(exp, 'boss', L), 'more attack, more damage - the old 2.2x ceiling is gone');
  assert.ok(hitBack(exp, 'boss', L) < 3 && hitBack(best, 'boss', L) > 2.5, `expected ${hitBack(exp, 'boss', L).toFixed(2)}x, best ${hitBack(best, 'boss', L).toFixed(2)}x`);
  assert.ok(hitsToDie(best, 'boss', L) > hitsToDie(mid, 'boss', L) && hitsToDie(mid, 'boss', L) > hitsToDie(exp, 'boss', L), 'more defence and health, more hits survived');
  assert.ok(hitsToDie(best, 'boss', L) < hitsToDie(exp, 'boss', L) * 4, 'but not immortal: the best gear is a few times tougher, not infinitely');
  assert.ok(mobHitFor({ level: L, role: 'mob', atk: 1, atk0: 1 }, 10, { def: 1e6, maxHp: 1e6 }) >= 1, 'a hit is never below 1');
});
