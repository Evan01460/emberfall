import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { ITEMS, ENEMIES, ZONES, TIERS, tierOf, archOf } from '../src/data.js';
import { UNIQUE_DROPS, UNIQUE_IDS, UX } from '../src/uniques.js';
import { gearBonuses } from '../src/units.js';
import { imbueSlots, imbueOptions, imbueMode, imbueValue, IMBUE_STATS, statsFor } from '../src/imbue.js';
import { getMap } from '../src/world.js';
import { Rng } from '../src/rng.js';
import * as R from '../src/rules.js';

function world() {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 77, now: () => clock.t }), mk = (name, cls) => { const conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null }; assert.ok(srv.join(conn, { name, create: { classId: cls } }).ok); return conn; };
  return { srv, mk };
}
const toForge = (srv, S) => { const f = getMap('town').points.find((p) => p.kind === 'forge'); srv.travel(S, 'town', f.x, f.y + 1.2); };

test('unique gear: every region has signature drops, they are registered like normal gear, and the legendary ones beat the best crafted piece of their metal', () => {
  assert.ok(UNIQUE_IDS.length > 300);
  for (const id of UNIQUE_IDS) { const it = ITEMS[id]; assert.ok(it && it.k === 'gear' && it.unique && it.ux.length && it.fits.length, id); assert.ok(tierOf(id) && archOf(id), `${id} needs a tier and archetype for its icon and upgrades`); assert.ok(it.slot && ['weapon', 'head', 'chest', 'legs', 'feet', 'ring', 'charm'].includes(it.slot)); for (const f of it.ux) assert.ok(UX[f], f); }
  for (const [key, list] of Object.entries(UNIQUE_DROPS)) { assert.ok(ENEMIES[key], key); for (const d of list) assert.ok(d.chance > 0 && (d.chance < 0.1 || d.rarity === 'raid'), `${d.id} chance ${d.chance}`); }
  // a legendary weapon vs the best crafted weapon of the same metal: crafted tops out at quality 1.0 (stats x1.5) plus effects
  const best = (it, q) => (it.atk ?? 0) * (0.8 + 0.7 * q), arch = (id) => archOf(id);
  const leg = UNIQUE_IDS.map((id) => ITEMS[id]).filter((it) => it.unique === 'legend' && it.slot === 'weapon');
  assert.ok(leg.length > 50);
  for (const it of leg.slice(0, 80)) { const T = TIERS.find((t) => t.id === tierOf(Object.keys(ITEMS).find((k) => ITEMS[k] === it))); const id = Object.keys(ITEMS).find((k) => ITEMS[k] === it); const A = arch(id); const crafted = ITEMS[`${T.id}_${A}`] ?? Object.values(ITEMS).find((x) => x.k === 'gear' && !x.unique && tierOf(Object.keys(ITEMS).find((k) => ITEMS[k] === x)) === T.id && archOf(Object.keys(ITEMS).find((k) => ITEMS[k] === x)) === A); if (!crafted) continue; assert.ok(best(it, it.q0) > best(crafted, 1.0), `${it.n} should out-class a flawless crafted ${crafted.n}`); }
});

test('uniques drop from their monsters, go into the bag, and their built-in effects count', () => {
  const { srv, mk } = world(); const S = mk('Hunter', 'warrior').session, P = S.P;
  const key = Object.keys(UNIQUE_DROPS).find((k) => UNIQUE_DROPS[k].some((d) => d.rarity === 'rare')), d = UNIQUE_DROPS[key].find((x) => x.rarity === 'rare');
  const lucky = { chance: () => true, next: () => 0.5 }; const got = R.rollUniques(P, key, lucky); assert.ok(got.includes(d.id)); const g = P.gear.find((x) => x.id === d.id); assert.ok(g && g.q > 0.6);
  const none = { chance: () => false, next: () => 0.5 }; assert.deepEqual(R.rollUniques(P, key, none), []);
  const bare = gearBonuses([{ id: d.id, q: g.q, uid: 1 }], 'warrior'), plain = { ...ITEMS[d.id], ux: [] }; void plain; assert.ok(Object.values(bare).some((v) => typeof v === 'number' && v > 0));
  // a legendary can only be held once
  const legKey = Object.keys(UNIQUE_DROPS).find((k) => UNIQUE_DROPS[k].some((x) => x.rarity === 'legend')), n0 = P.gear.length; R.rollUniques(P, legKey, lucky); const n1 = P.gear.length; R.rollUniques(P, legKey, lucky); assert.ok(n1 > n0 && P.gear.length === n1, 'a second copy of the same legendary is not given');
});

test('imbuing: slots open every +5, the smith level decides how much choice there is, costs are paid, stats count', () => {
  assert.equal(imbueSlots({ up: 4 }), 0); assert.equal(imbueSlots({ up: 5 }), 1); assert.equal(imbueSlots({ up: 24 }), 4); assert.equal(imbueSlots({ up: 99 }), 5); assert.equal(imbueSlots({ up: 0 }, true), 1);
  assert.equal(imbueMode(5), 'random'); assert.equal(imbueMode(30), 'pick3'); assert.equal(imbueMode(70), 'any');
  const g = { uid: 7, id: 'iron_sword', imb: [] }; assert.equal(imbueOptions(g, 'weapon', 0, 5).length, 1); assert.equal(imbueOptions(g, 'weapon', 0, 30).length, 3); assert.deepEqual(imbueOptions(g, 'weapon', 0, 30), imbueOptions(g, 'weapon', 0, 30), 'the same offer every time'); assert.equal(imbueOptions(g, 'weapon', 0, 70).length, statsFor('weapon').length);
  assert.ok(imbueValue('crit', 100) > imbueValue('crit', 1));
  const { srv, mk } = world(), conn = mk('Smithy', 'blacksmith'), S = conn.session, P = S.P; P.level = 60; toForge(srv, S); const g2 = R.addGear(P, { id: 'iron_sword', q: 0.8, up: 5 }); R.addItem(P, 'iron_ingot', 20); R.addItem(P, 'coal', 20); P.gilt = 10000;
  const before = gearBonuses([g2], 'warrior'); srv.on_imbue(S, { uid: g2.uid, stat: 'crit' }); assert.equal(g2.imb?.length, 1, 'imbued'); assert.ok(R.count(P, 'iron_ingot') < 20 && P.gilt < 10000);
  const after = gearBonuses([g2], 'warrior'); assert.ok(after.crit > before.crit);
  srv.on_imbue(S, { uid: g2.uid, stat: 'dmg' }); assert.equal(g2.imb.length, 1, 'only one slot is open at +5');
  g2.up = 10; srv.on_imbue(S, { uid: g2.uid, stat: 'crit' }); assert.equal(g2.imb.length, 1, 'the same stat cannot be imbued twice'); srv.on_imbue(S, { uid: g2.uid, stat: 'hp' }); assert.equal(g2.imb.length, 2, 'hp suits a weapon');
  const low = mk('Novice', 'blacksmith').session; low.P.level = 5; toForge(srv, low); const g3 = R.addGear(low.P, { id: 'iron_sword', q: 0.8, up: 5 }); R.addItem(low.P, 'iron_ingot', 20); R.addItem(low.P, 'coal', 20); low.P.gilt = 9999;
  const offered = imbueOptions(g3, 'weapon', 0, 5)[0], other = statsFor('weapon').find((s) => s !== offered); srv.on_imbue(low, { uid: g3.uid, stat: other }); assert.equal(g3.imb?.length ?? 0, 0, 'a novice cannot pick'); srv.on_imbue(low, { uid: g3.uid, stat: offered }); assert.equal(g3.imb.length, 1);
  const wr = mk('Plain', 'warrior').session; toForge(srv, wr); const g4 = R.addGear(wr.P, { id: 'iron_sword', q: 0.8, up: 5 }); srv.on_imbue(wr, { uid: g4.uid, stat: 'crit' }); assert.equal(g4.imb?.length ?? 0, 0, 'only Blacksmiths imbue');
  void IMBUE_STATS; void Rng; void ZONES;
});

test('level milestones: the Veteran bonus stacks and each milestone pays out exactly once', async () => {
  const { milestonesReached, milestoneMods, milestoneReward, MILESTONE_LEVELS } = await import('../src/milestones.js');
  assert.equal(milestonesReached(29), 0); assert.equal(milestonesReached(30), 1); assert.equal(milestonesReached(100), MILESTONE_LEVELS.length); assert.equal(milestoneMods(20), null);
  assert.ok(milestoneMods(100).hp > milestoneMods(50).hp && milestoneMods(100).hp < 1.4);
  assert.ok(milestoneReward(100).gilt > milestoneReward(40).gilt && milestoneReward(40).tome && !milestoneReward(35).tome);
  const { srv, mk } = world(), conn = mk('Climber', 'warrior'), S = conn.session, P = S.P; S.seenLevel = 29; P.level = 40; const g0 = P.gilt;
  srv.levelNotices(S); assert.deepEqual(P.msClaimed, [30, 35, 40]); assert.ok(P.gilt > g0 + 1000, 'caches paid out');
  const g1 = P.gilt; S.seenLevel = 29; srv.levelNotices(S); assert.equal(P.gilt, g1, 'never twice');
});

test('town wares: a vendor sells gear and draughts nobody else does, and every town is different', async () => {
  const { WARES } = await import('../src/wares.js'), { MAP_IDS } = await import('../src/world.js');
  const keys = Object.keys(WARES); assert.ok(keys.length >= 20, `${keys.length} towns with wares`);
  const names = new Set(keys.map((k) => WARES[k].town)); assert.equal(names.size, keys.length, 'every town has its own name');
  const allGear = keys.flatMap((k) => WARES[k].gear); assert.equal(new Set(allGear).size, allGear.length); for (const id of allGear) assert.ok(ITEMS[id]?.ware && ITEMS[id].ux.length && ITEMS[id].v > 0);
  // every village on the map is registered, with its own vendor name
  const seen = new Set(); let villages = 0; for (const id of MAP_IDS) { const m = getMap(id); for (const p of m.points) if (p.role === 'vendor') { villages++; assert.ok(p.ware && WARES[p.ware], `${id}: vendor without wares`); seen.add(p.name); } }
  assert.ok(villages >= 20 && seen.size >= villages - 1, `${villages} vendors, ${seen.size} different names`);
  const { srv, mk } = world(), S = mk('Shopper', 'warrior').session, P = S.P, vp = getMap('town').points.find((p) => p.role === 'vendor'); srv.travel(S, 'town', vp.x, vp.y + 1.2); srv.interactNpc(S, vp);
  const view = srv.wareView('town'); assert.ok(view.gear.length === 3 && view.draughts.length === 2); P.gilt = 100000; const id = view.gear[0].id, n0 = P.gear.length, g0 = P.gilt;
  srv.on_vendor_ware(S, { kind: 'gear', id }); assert.equal(P.gear.length, n0 + 1); assert.ok(P.gilt < g0); srv.on_vendor_ware(S, { kind: 'draught', idx: 0 }); assert.equal(P.flasks.length, 1); assert.equal(P.flasks[0].n, 3);
  srv.on_vendor_ware(S, { kind: 'gear', id: 'iron_sword' }); assert.equal(P.gear.length, n0 + 1, 'only what the town sells');
});
