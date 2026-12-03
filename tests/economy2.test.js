// Ore and gear no longer flow too freely: gathering fatigue, vendor daily caps, shop gear pricing, renown gating and a daily limit per piece.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { WARES, shopPrice, RENOWN_NEED } from '../src/wares.js';
import { VENDOR_DAILY_CAP } from '../src/economy.js';
import { ITEMS, NODE_TYPES } from '../src/data.js';
import * as R from '../src/rules.js';
import { getMap } from '../src/world.js';

const mk = () => { const clock = { t: 5 * 86400000 }, srv = new GameServer({ seed: 9, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null }; assert.ok(srv.join(conn, { name: 'Buyer', create: { classId: 'warrior' } }).ok); return { srv, S: conn.session, conn, clock }; };

test('ore: gathering tires you out, resting restores it, and a vein holds one or two ore', () => {
  const rng = { chance: () => false, int: (a, b) => b, pick: (l) => l[0], next: () => 0.5 };
  const key = Object.keys(NODE_TYPES).find((k) => NODE_TYPES[k].item === 'iron_ore'), ore = NODE_TYPES[key]; assert.ok(ore, 'an iron vein exists');
  assert.ok(ore.qty[1] <= 2, 'a vein holds one or two ore'); assert.ok(ore.respawn >= 300, `veins stay empty for a long time (${ore.respawn}s)`);
  const Q = R.newPlayer({ id: 'a', name: 'Digger', classId: 'warrior' }); let t = 0, yields = [];
  for (let i = 0; i < 30; i++) { const before = Q.items.iron_ore ?? 0; R.gatherYield(Q, key, rng, (t += 1000)); yields.push((Q.items.iron_ore ?? 0) - before); }
  assert.equal(Q.gtired, true, '30 veins in 30 seconds: your arms are tired'); assert.ok(yields.every((y) => y >= 1), 'always at least one ore');
  const n = Q.gfat.n; R.gatherYield(Q, key, rng, t + 30 * 60000); assert.ok(Q.gfat.n < n, 'half an hour of rest recovers'); assert.equal(Q.gtired, false);
});

test('vendor ore is capped per day', () => {
  const { srv, S, conn } = mk(); assert.ok(VENDOR_DAILY_CAP.iron_ore > 0 && VENDOR_DAILY_CAP.coal > 0);
  const npc = srv.mapPointsFor?.(S) ?? null; void npc; S.vendor = { x: S.x, y: S.y, ware: null }; S.P.gilt = 1e9;
  const cap = VENDOR_DAILY_CAP.iron_ore; srv.on_vendor_buy(S, { itemId: 'iron_ore', qty: cap }); const got = S.P.items.iron_ore ?? 0;
  srv.on_vendor_buy(S, { itemId: 'iron_ore', qty: 1 }); assert.equal(S.P.items.iron_ore ?? 0, got, 'the town sells no more today');
  assert.ok(conn.msgs.some((m) => m.t === 'toast' && /left to sell you today/.test(m.msg)));
});

test('shop gear: priced by the gold a level earns, gated by renown, one of each per day', () => {
  assert.deepEqual(RENOWN_NEED.slice(0, 1), [0]); assert.ok(RENOWN_NEED[1] > 0 && RENOWN_NEED[2] > RENOWN_NEED[1]);
  assert.ok(shopPrice(50, 0) > shopPrice(10, 0) * 4, 'prices climb steeply with the town level');
  const key = Object.keys(WARES).find((k) => WARES[k].gear.some((id) => (ITEMS[id].renownNeed ?? 0) > 0)); assert.ok(key, 'some wares need trust');
  const { srv, S, clock } = mk(); const W = WARES[key], high = W.gear.find((id) => ITEMS[id].renownNeed > 0), cheap = W.gear.find((id) => !ITEMS[id].renownNeed);
  S.vendor = { x: S.x, y: S.y, ware: key }; S.P.gilt = 1e12; S.P.renown = {};
  let view = srv.wareView(key, S.P); assert.equal(view.gear.find((g) => g.id === high).locked, true);
  const n0 = S.P.gear.length; srv.on_vendor_ware(S, { kind: 'gear', id: high }); assert.equal(S.P.gear.length, n0, 'no trust, no sale');
  srv.on_vendor_ware(S, { kind: 'gear', id: cheap }); assert.equal(S.P.gear.length, n0 + 1, 'the open piece sells');
  srv.on_vendor_ware(S, { kind: 'gear', id: cheap }); assert.equal(S.P.gear.length, n0 + 1, 'only one a day'); assert.equal(srv.wareView(key, S.P).gear.find((g) => g.id === cheap).sold, true);
  clock.t += 86400000; assert.equal(srv.wareView(key, S.P).gear.find((g) => g.id === cheap).sold, false, 'tomorrow the shelf is full again');
  S.P.renown[key] = ITEMS[high].renownNeed; assert.equal(srv.wareView(key, S.P).gear.find((g) => g.id === high).locked, false); srv.on_vendor_ware(S, { kind: 'gear', id: high }); assert.equal(S.P.gear.length, n0 + 2, 'with enough renown the good piece sells');
});

test('the Exchange view is slim: a supply summary for every item, full listings and history only for the selected item and your own', () => {
  const { srv, S, conn } = mk(); const board = getMap('town').points.find((p) => p.kind === 'exchange'); srv.travel(S, 'town', board.x + 1, board.y); srv.interact?.(S, { id: board.id }) ?? srv.handle(conn, { t: 'interact', id: board.id });
  const v0 = srv.marketView(S, 'main'), bytes = JSON.stringify(v0).length; assert.ok(bytes < 260000, `the market view is ${bytes} bytes`); assert.equal(v0.sel, null); assert.equal(v0.hist, null); assert.ok(Object.keys(v0.sup).length > 100, 'a supply line for every item on sale');
  assert.equal(v0.listings.filter((l) => !l.mine).length, 0, 'no other player\'s listings until an item is selected');
  const itemWithStock = Object.keys(v0.sup)[0]; srv.handle(conn, { t: 'market.sel', id: itemWithStock }); const v1 = conn.msgs.filter((m) => m.t === 'market').at(-1).view;
  assert.equal(v1.sel, itemWithStock); assert.ok(v1.listings.length > 0 && v1.listings.every((l) => l.itemId === itemWithStock || l.mine), 'only the selected item\'s listings'); assert.ok(Array.isArray(v1.hist) && v1.hist.length > 1);
  assert.equal(v1.sup[itemWithStock][0], srv.markets.main.listings.filter((l) => l.itemId === itemWithStock).reduce((n, l) => n + l.qty, 0), 'the summary counts every unit for sale');
  const before = conn.msgs.length; srv.handle(conn, { t: 'market.sel', id: 'not_an_item' }); assert.equal(conn.msgs.length, before, 'an unknown item is ignored');
});

test('the Shadow Key: in a SOLO world the gate keeper cuts one for any class (no other Blacksmith to ask), for materials and a fee; never in multiplayer', () => {
  const { srv, S, conn } = mk(); srv.solo = true; const gate = getMap('archive').points.find((p) => p.kind === 'gate'); assert.ok(gate, 'the Archive has its sealed gate');
  assert.notEqual(R.craftFamily(S.P), 'blacksmith', 'the test player is not a smith');
  srv.travel(S, 'archive', gate.x, gate.y + 1); S.P.items.hollow_key = 0; S.P.gilt = 1e6;
  srv.on_interact(S, { id: gate.id }); assert.equal(S.map, 'archive', 'no materials: the gate stays shut'); assert.equal(R.count(S.P, 'hollow_key'), 0);
  assert.ok(conn.msgs.some((m) => m.t === 'toast' && /old keeper/.test(m.msg) && /Starmetal/.test(m.msg)), 'the keeper says what he needs');
  R.addItem(S.P, 'starmetal', 1); R.addItem(S.P, 'iron_ingot', 3); R.addItem(S.P, 'ink', 2); S.P.gilt = 100;
  srv.on_interact(S, { id: gate.id }); assert.equal(S.map, 'archive', 'materials but no fee: still shut'); assert.equal(R.count(S.P, 'starmetal'), 1, 'nothing is taken until he can be paid');
  S.P.gilt = 1000; srv.on_interact(S, { id: gate.id });
  assert.equal(S.map, 'hollow_reach', 'with the materials and the fee the key is cut and the gate opens'); assert.equal(R.count(S.P, 'hollow_key'), 1, 'the key is kept');
  assert.equal(R.count(S.P, 'starmetal'), 0); assert.equal(R.count(S.P, 'iron_ingot'), 0); assert.equal(R.count(S.P, 'ink'), 0); assert.equal(S.P.gilt, 1000 - 400);
  srv.travel(S, 'archive', gate.x, gate.y + 1); srv.on_interact(S, { id: gate.id }); assert.equal(S.map, 'hollow_reach', 'with the key in the pack it is free'); assert.equal(S.P.gilt, 600);
  // multiplayer (the online host and the P2P host never set `solo`): no keeper, whatever you carry
  const o = mk(), og = gate; assert.equal(o.srv.solo, false, 'a GameServer is multiplayer unless it is told it is solo');
  o.srv.travel(o.S, 'archive', og.x, og.y + 1); o.S.P.items.hollow_key = 0; o.S.P.gilt = 1e6; R.addItem(o.S.P, 'starmetal', 1); R.addItem(o.S.P, 'iron_ingot', 3); R.addItem(o.S.P, 'ink', 2);
  o.srv.on_interact(o.S, { id: og.id }); assert.equal(o.S.map, 'archive', 'online: the gate stays shut'); assert.equal(R.count(o.S.P, 'hollow_key'), 0, 'no key is cut'); assert.equal(R.count(o.S.P, 'starmetal'), 1, 'nothing is taken'); assert.equal(o.S.P.gilt, 1e6);
  assert.ok(o.conn.msgs.some((m) => m.t === 'toast' && /only a Blacksmith/.test(m.msg)));
});
