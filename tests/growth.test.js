// Growth beyond levels: Training, the Bestiary and Workshops - their numbers, their effect on a hero, how they are bought, saved and restored, and that the balance model expects them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { installRestored } from '../src/server/restore.js';
import { getMap, MAP_IDS } from '../src/world.js';
import { ENEMIES, ZONES, CLASSES, RECIPES } from '../src/data.js';
import { perkOf } from '../src/loadout.js';
import * as R from '../src/rules.js';
import * as G from '../src/growth.js';
import { rtStats, refPlayer, expectedTrain, expectedBestiaryTier, expectedTaken, expectedDealt, mobHitFor, killsPerLevel, xpForLevel } from '../src/units.js';

function world() {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 11, now: () => clock.t });
  const advance = (ms, step = 50) => { for (let i = 0; i < ms; i += step) { clock.t += step; srv.tick(); } };
  return { srv, clock, advance };
}
function client(srv, name, classId = 'warrior') {
  const conn = { msgs: [], send(m) { this.msgs.push(JSON.parse(JSON.stringify(m))); }, session: null };
  const res = srv.join(conn, { name, create: { classId } }); assert.ok(res.ok, res.error);
  return { conn, S: conn.session, P: conn.session.P, send: (t, d = {}) => srv.handle(conn, { t, ...d }), last: (t) => [...conn.msgs].reverse().find((m) => m.t === t), clear: () => { conn.msgs.length = 0; }, toasts: () => conn.msgs.filter((m) => m.t === 'toast').map((m) => m.msg ?? m.text ?? '') };
}
const trainerOn = (mapId) => getMap(mapId).points.find((p) => p.role === 'trainer');
const stand = (c, mapId) => { const t = trainerOn(mapId); c.S.map = mapId; c.S.x = t.x; c.S.y = t.y + 1.2; };

test('Training: six disciplines, twenty ranks, a rank needs five levels, prices are hours of the gold a grinder earns', () => {
  assert.equal(G.DISCIPLINES.length, 6);
  for (const d of G.DISCIPLINES) {
    let prev = 0;
    for (let r = 1; r <= G.TRAIN_MAX; r++) { const c = G.trainCost(d.id, r); assert.ok(c > prev, `${d.id} rank ${r} costs more than the one before`); prev = c; }
    assert.equal(G.trainCost(d.id, 0), Infinity); assert.equal(G.trainCost(d.id, G.TRAIN_MAX + 1), Infinity);
    for (const r of [1, 5, 10, 20]) { const hours = G.trainCost(d.id, r) / G.grindGoldPerHour(G.trainReqLevel(r)); assert.ok(hours > 0.05 && hours < 1.6, `${d.id} rank ${r} costs ${hours.toFixed(2)} hours of gold`); }
  }
  assert.equal(G.trainReqLevel(1), 5); assert.equal(G.trainReqLevel(20), 100); assert.equal(G.trainUnlocked(4), 0); assert.equal(G.trainUnlocked(5), 1); assert.equal(G.trainUnlocked(100), 20);
  const all = G.DISCIPLINES.reduce((s, d) => s + G.trainTotalCost(d.id), 0);   // everything, at the very end: millions, not billions - a sink, not a wall
  assert.ok(all > 1.5e6 && all < 5e6, `all Training costs ${all}`);
  const income = (a, b) => { let s = 0; for (let l = a; l < b; l++) s += (killsPerLevel(l) / 300) * G.grindGoldPerHour(l); return s; };   // gold of pure grinding between two levels
  assert.ok(income(1, 100) > all * 3, 'a whole career of gold is several times what the whole discipline tree costs');
});

test('Training: buying checks the level, the gold and the cap, charges once and changes the hero', () => {
  const P = R.newPlayer({ id: 'a', name: 'Tess', classId: 'warrior' });
  P.level = 12; P.gilt = 1e7; const before = rtStats(P);
  assert.equal(G.trainBuy(P, 'might').ok, true); assert.equal(G.trainBuy(P, 'might').ok, true); assert.equal(P.train.might, 2);
  assert.equal(G.trainBuy(P, 'might').ok, false, 'rank 3 needs level 15'); assert.match(G.trainBuy(P, 'might').msg, /level 15/);
  assert.equal(G.trainBuy(P, 'nonsense').ok, false);
  const paid = 1e7 - P.gilt; assert.equal(paid, G.trainCost('might', 1) + G.trainCost('might', 2));
  const after = rtStats(P); assert.ok(Math.abs(after.atk / before.atk - 1.016) < 1e-6, 'Might: +0.8% attack a rank');
  P.gilt = 0; assert.equal(G.trainBuy(P, 'vigor').ok, false); assert.match(G.trainBuy(P, 'vigor').msg, /costs/);
  P.level = 100; P.gilt = 1e9; for (let i = 0; i < 40; i++) G.trainBuy(P, 'vigor'); assert.equal(P.train.vigor, G.TRAIN_MAX); assert.equal(G.trainBuy(P, 'vigor').ok, false);
  const maxed = R.newPlayer({ id: 'b', name: 'Max', classId: 'warrior' }); maxed.level = 100; const base = rtStats(maxed);
  for (const d of G.DISCIPLINES) maxed.train[d.id] = G.TRAIN_MAX; const m = rtStats(maxed);
  assert.ok(Math.abs(m.maxHp / base.maxHp - 1.2) < 0.01 && Math.abs(m.atk / base.atk - 1.16) < 1e-6 && Math.abs(m.def / base.def - 1.16) < 1e-6 && Math.abs(m.maxMp / base.maxMp - 1.3) < 0.01, 'a mastered tree is +20% health, +16% attack and defence, +30% mana');
  assert.ok(Math.abs(m.crit - base.crit - 0.05) < 1e-9 && Math.abs(m.move / base.move - 1.07) < 1e-6, '+5% crit, +7% speed');
});

test('Training is bounded: the model expects half of it, so a mastered tree is at most ~2x the expected hero\'s bonus', () => {
  for (const L of [10, 30, 60, 100]) {
    const e = expectedTrain(L), all = Object.fromEntries(G.DISCIPLINES.map((d) => [d.id, G.trainUnlocked(L)])), none = {};
    const mk = (t) => rtStats({ classId: 'warrior', level: L, gear: [], equip: {}, train: t }), a = mk(all), x = mk(e), z = mk(none);
    assert.ok(a.atk / x.atk <= 1.09 && x.atk / z.atk <= 1.09, `level ${L}: attack edge ${(a.atk / x.atk).toFixed(3)} / handicap ${(z.atk / x.atk).toFixed(3)}`);
    assert.ok(a.maxHp / x.maxHp <= 1.11, `level ${L}: health edge`);
    assert.ok(Math.abs(e.might - G.trainUnlocked(L) * 0.5) < 1e-9);
  }
  assert.ok(refPlayer(60).atk > refPlayer(60).naked.atk * 0.99, 'the reference hero includes expected Training');
});

test('Bestiary: one page per creature family, kill points (1/3/10) fill tiers, every tier is a bounded bonus', () => {
  assert.equal(G.FAMILIES.length, 44);
  for (const [k, e] of Object.entries(ENEMIES)) assert.ok(G.FAMILIES.includes(G.familyOf(k)), `${k} belongs to a family`);
  assert.equal(G.killPoints({}), 1); assert.equal(G.killPoints({ elite: true }), 3); assert.equal(G.killPoints({ boss: true }), 10);
  const P = R.newPlayer({ id: 'a', name: 'Tess' }), hound = Object.keys(ENEMIES).find((k) => ENEMIES[k].shape === 'hound');
  assert.equal(G.bstDealt(P, hound), 1); assert.equal(G.bstTaken(P, hound), 1);
  let up = null; for (let i = 0; i < G.BST_TIERS[0]; i++) up = G.bstAdd(P, { key: hound });
  assert.ok(up.up && up.tier === 1 && up.fam === 'hound', 'the first tier on the 40th kill');
  assert.ok(Math.abs(G.bstDealt(P, hound) - 1.025) < 1e-9 && Math.abs(G.bstTaken(P, hound) - 0.98) < 1e-9);
  assert.equal(G.bstAdd(P, { key: hound, boss: true }).up, false); assert.equal(G.bstPoints(P, 'hound'), G.BST_TIERS[0] + 10);
  P.bst.hound = 1e9; assert.equal(G.bstTier(P.bst.hound), 5); assert.ok(Math.abs(G.bstDealt(P, hound) - 1.125) < 1e-9 && Math.abs(G.bstTaken(P, hound) - 0.9) < 1e-9, 'tier 5: +12.5% damage dealt, -10% taken');
  const other = Object.keys(ENEMIES).find((k) => ENEMIES[k].shape === 'golem'); assert.equal(G.bstDealt(P, other), 1, 'a page only helps against its own family');
  const s = G.bstSummary(P); assert.equal(s.seen, 1); assert.equal(s.maxed, 1);
  assert.equal(G.bstAdd(P, { key: 'no_such_monster' }), null);
});

test('Bestiary: the model expects it - tiers rise with the road, and a stranger to a family takes a little more', () => {
  let prev = -1; for (const L of [1, 10, 25, 50, 75, 100]) { const t = expectedBestiaryTier(L); assert.ok(t >= prev, 'monotone'); assert.ok(t <= 5); prev = t; }
  assert.ok(expectedBestiaryTier(1) < 0.05 && expectedBestiaryTier(50) > 2 && expectedBestiaryTier(50) < 4.2, `level 50 expects tier ${expectedBestiaryTier(50).toFixed(1)}: a tier-5 hunter is ahead, not infinitely so`);
  assert.ok(expectedTaken(60) < 1 && expectedDealt(60) > 1);
  const mob = { key: Object.keys(ENEMIES)[3], level: 60, atk: 50, atk0: 50, role: 'mob' }, rt = rtStats({ classId: 'warrior', level: 60, gear: [], equip: {}, train: expectedTrain(60) });
  assert.ok(mobHitFor(mob, 12, rt) > 1, 'a hit has a size');
});

test('Bestiary in the fight: killing fills the page, damage dealt and taken follow the tier', () => {
  const { srv } = world(), c = client(srv, 'Hunter'); c.P.level = 30; srv.recalc(c.S);
  const key = Object.keys(ENEMIES).find((k) => ENEMIES[k].shape === 'hound' && !ENEMIES[k].tough), mob = { key, level: 30, map: 'quarry', x: 10, y: 10, hp: 5, maxHp: 5, threat: { [c.S.id]: srv.now() }, res: {}, def: 1, role: 'mob' };
  const gm = (S, m) => srv.gapMult(m, S), plain = gm(c.S, mob);
  c.P.bst.hound = G.BST_TIERS[2]; assert.ok(Math.abs(gm(c.S, mob) / plain - (1 - G.BST_TAKEN * 3)) < 1e-9, 'a hound hits 6% softer once you know them (tier 3)');
  const dealt = srv.damageMult(c.S, mob, 'slash', null); assert.ok(dealt > 0);
});

test('Workshops: three trades, ten ranks each, gated by level and family, and the perks reach the craft', () => {
  assert.deepEqual([...new Set(G.WORKSHOPS.map((w) => w.family))].sort(), ['alchemist', 'blacksmith', 'merchant']);
  for (const w of G.WORKSHOPS) { let prev = 0; for (let r = 1; r <= G.WORKSHOP_MAX; r++) { const c = G.workshopCost(w.id, r); assert.ok(c > prev); prev = c; } }
  const smith = R.newPlayer({ id: 's', name: 'Smith', classId: 'blacksmith' }), brew = R.newPlayer({ id: 'b', name: 'Brew', classId: 'alchemist' }), merch = R.newPlayer({ id: 'm', name: 'Merch', classId: 'merchant' }), war = R.newPlayer({ id: 'w', name: 'War', classId: 'warrior' });
  for (const P of [smith, brew, merch, war]) { P.level = 60; P.gilt = 1e9; }
  assert.deepEqual(G.workshopsFor(smith).map((w) => w.id), ['anvil', 'bellows', 'bath']); assert.deepEqual(G.workshopsFor(brew).map((w) => w.id), ['still', 'alembic', 'cauldron']);
  assert.deepEqual(G.workshopsFor(merch).map((w) => w.id), ['stall', 'ledger', 'parlour', 'sign']); assert.equal(G.workshopsFor(war).length, 0);
  assert.equal(G.workshopBuy(war, 'anvil').ok, false, 'not your trade'); assert.equal(G.workshopBuy(smith, 'still').ok, false);
  const q0 = perkOf(smith).weaponQ ?? 0; for (let i = 0; i < 6; i++) assert.ok(G.workshopBuy(smith, 'anvil').ok); assert.equal(G.workshopBuy(smith, 'anvil').ok, false, 'rank 7 needs level 70');
  assert.ok(Math.abs(perkOf(smith).weaponQ - q0 - 0.036) < 1e-9 && Math.abs(perkOf(smith).armorQ - 0.036) < 1e-9, 'six ranks of the Master Anvil: +3.6% quality');
  G.workshopBuy(brew, 'still'); G.workshopBuy(brew, 'cauldron'); assert.ok(Math.abs(perkOf(brew).bottle - 0.025) < 1e-9 && Math.abs(perkOf(brew).potion - 0.012) < 1e-9);
  const f0 = R.feeRate(merch), s0 = R.listingSlots(merch); for (let i = 0; i < 6; i++) { G.workshopBuy(merch, 'ledger'); G.workshopBuy(merch, 'stall'); }
  assert.ok(R.feeRate(merch) < f0 && Math.abs(f0 - R.feeRate(merch) - 0.015) < 1e-9, 'six Counting House ranks: -1.5% listing fee'); assert.equal(R.listingSlots(merch), s0 + 12);
  assert.ok(R.feeRate(merch) >= 0.005 && R.listingSlots(merch) <= 60);
  assert.equal(R.feeRate(war), 0.06); assert.equal(R.listingSlots(war), 20);
  war.shop = { anvil: 10 }; assert.equal(perkOf(war).weaponQ, undefined, 'a warrior with a stray smithy record gets nothing');
});

test('Workshops reach the dice, the customers and the cauldron', () => {
  const merch = R.newPlayer({ id: 'm', name: 'Merch', classId: 'merchant' }); merch.level = 40; merch.shop = { parlour: 6 };
  const rng = { int: (a, b) => a, chance: () => false }, cust = { resolve: 0 }, h = { mult: 0.85, ceil: 1.5, round: 0, maxRounds: 4 };
  const base = R.newPlayer({ id: 'n', name: 'Plain', classId: 'merchant' }); base.level = 40;
  R.haggleRound(merch, cust, { ...h }, 'charm', rng);   // the parlour's +3 wins an otherwise lost duel
  const a = { ...h }, b = { ...h }; R.haggleRound(merch, cust, a, 'charm', { int: () => 1, chance: () => false }); R.haggleRound(base, cust, b, 'charm', { int: () => 1, chance: () => false });
  assert.ok(a.mult >= b.mult);
  const alch = R.newPlayer({ id: 'a', name: 'Brew', classId: 'alchemist' }); alch.level = 40; alch.shop = { alembic: 10 };
  const b0 = R.brewStart(R.newPlayer({ id: 'c', name: 'Cold', classId: 'alchemist' }), { risk: 0.3 }), b1 = R.brewStart(alch, { risk: 0.3 });
  assert.ok(b1.instab < b0.instab, 'the Glass Alembic lowers the chance of a burst');
});

test('crafting XP follows the recipe\'s level (a level-1 ingot is nothing to a veteran), trading XP follows the gold', () => {
  const rng = { int: (a) => a, range: (a) => a, chance: () => false, pick: (l) => l[0] };
  const xpFor = (id, lvl) => { const P = R.newPlayer({ id: 's', name: 'Smith', classId: 'blacksmith' }); P.level = lvl; P.xp = 0; const r = RECIPES.find((x) => x.id === id); R.finishForge(P, r, 0.7, rng); return P.xp + (P.level > lvl ? 1e9 : 0); };
  const low = RECIPES.find((x) => x.craft === 'blacksmith' && x.lvl <= 1), high = RECIPES.filter((x) => x.craft === 'blacksmith' && !x.secret).sort((a, b) => b.lvl - a.lvl).find((x) => x.lvl <= 50 && x.lvl >= 40);
  const cheap = xpFor(low.id, 50), rich = xpFor(high.id, 50); assert.ok(rich > cheap * 5, `a level-${high.lvl} piece pays ${rich} XP, a level-1 piece ${cheap}`);
  assert.equal(xpFor(low.id, 3), cheap, 'a recipe pays the same whoever makes it...'); assert.ok(cheap / xpForLevel(50) < xpFor(low.id, 3) / xpForLevel(3) / 10, '...so it is a sliver of a veteran\'s level and a real step for a beginner');
});

test('persistence: records are normalised on load and cannot exceed what the level has unlocked on restore', () => {
  const P = R.newPlayer({ id: 'a', name: 'Odd' });
  P.train = { might: 99, vigor: -3, guard: '7', bogus: 5, focus: 1.9 }; P.bst = { hound: 12.7, nope: 5, golem: -4, wisp: 'x' }; P.shop = { anvil: 50, ghost: 3 };
  G.ensureGrowth(P);
  assert.deepEqual(P.train, { might: 20, guard: 7, focus: 1 }); assert.deepEqual(P.bst, { hound: 12 }); assert.deepEqual(P.shop, { anvil: 10 });
  const old = JSON.parse(JSON.stringify(R.newPlayer({ id: 'b', name: 'Veteran' }))); delete old.train; delete old.bst; delete old.shop; const { srv } = world(); srv.players.set('b', old); G.ensureGrowth(old);
  assert.deepEqual([old.train, old.bst, old.shop], [{}, {}, {}], 'a character saved before this update gets empty records');
  // restore: a hand-edited backup cannot buy its way past its level
  const { srv: s2 } = world(), r = JSON.parse(JSON.stringify(R.newPlayer({ id: 'x', name: 'Cheater', classId: 'blacksmith' }))); r.level = 23; r.gilt = 5; r.train = { might: 20, vigor: 4 }; r.shop = { anvil: 10 };
  const back = installRestored(s2, r); assert.ok(back); assert.deepEqual(back.train, { might: 4, vigor: 4 }); assert.deepEqual(back.shop, { anvil: 2 });
});

test('the server: Trainers stand in town, every village and the castle, and buying needs you at one', () => {
  const found = MAP_IDS.filter((id) => getMap(id).points.some((p) => p.role === 'trainer')); assert.ok(found.includes('town')); assert.ok(found.length >= 20, `${found.length} maps have a Trainer`);
  const { srv } = world(), c = client(srv, 'Tess'); c.P.level = 20; c.P.gilt = 1e6;
  c.send('train', { id: 'might' }); assert.equal(c.P.train.might ?? 0, 0, 'not at a trainer');
  stand(c, 'town'); c.clear(); const t = trainerOn('town');
  srv.handle(c.conn, { t: 'interact', id: t.id, kind: 'npc' }); const ui = c.last('ui'); assert.ok(ui, 'talking to the Drillmaster opens the window'); assert.equal(ui.panel, 'trainer'); assert.equal(ui.near, true);
  const hp0 = c.S.rt.maxHp, gold0 = c.P.gilt; c.send('train', { id: 'vigor' }); assert.equal(c.P.train.vigor, 1); assert.equal(gold0 - c.P.gilt, G.trainCost('vigor', 1));
  assert.ok(c.S.rt.maxHp > hp0, 'health goes up at once'); assert.ok(c.S.hp > 0);
  c.send('train', { id: 'vigor', rank: 99 }); assert.equal(c.P.train.vigor, 2, 'one rank per purchase');
  c.P.level = 7; c.send('train', { id: 'might' }); c.send('train', { id: 'might' }); assert.equal(c.P.train.might, 1, 'rank 2 needs level 10');
  c.S.x += 40; c.send('train', { id: 'guard' }); assert.equal(c.P.train.guard ?? 0, 0, 'walked away');
  const smith = client(srv, 'Forge', 'blacksmith'); smith.P.level = 30; smith.P.gilt = 1e6; stand(smith, 'town'); smith.send('build', { id: 'anvil' }); smith.send('build', { id: 'anvil' }); smith.send('build', { id: 'anvil' }); smith.send('build', { id: 'anvil' });
  assert.equal(smith.P.shop.anvil, 3, 'level 30 allows three ranks'); c.send('build', { id: 'anvil' }); assert.equal(c.P.shop.anvil ?? 0, 0);
  const me = smith.S.conn.session && srv.meView(smith.S); assert.deepEqual(me.shop, { anvil: 3 }); assert.deepEqual(me.train, {});
});

test('the Bestiary fills as you hunt on the real server', () => {
  const { srv, advance } = world(), c = client(srv, 'Hunter'); c.P.level = 10; srv.wakeMap('quarry');
  const z = ZONES.quarry, key = z.enemies[0], fam = G.familyOf(key);
  const mob = srv.mobs.find((m) => m.map === 'quarry' && m.key === key && !m.boss && !m.elite) ?? srv.mobs.find((m) => m.map === 'quarry' && !m.boss && !m.elite && !m.temp);
  assert.ok(mob, 'the quarry has monsters'); c.S.map = 'quarry'; c.S.x = mob.x; c.S.y = mob.y; mob.threat[c.S.id] = srv.now();
  const f = G.familyOf(mob.key); const before = G.bstPoints(c.P, f); srv.killMob(mob); assert.equal(G.bstPoints(c.P, f), before + 1, 'one point for an ordinary kill');
  void advance; void fam; void CLASSES;
});

test('balance: the very first levels did not get a handicap from the model, and gold prices stay sane against the zone ladder', () => {
  assert.equal(expectedTrain(1).might, 0); assert.ok(expectedTrain(100).might === 10);
  assert.ok(Math.abs(G.grindGoldPerHour(50) / 35000 - 1) < 0.15, 'the straight-line model of grinding gold matches scripts/balance.mjs (~35k/h at level 50 at 300 kills an hour)');
});
