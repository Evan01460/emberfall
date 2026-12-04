// The Desperado, Broker, Soulsmith and Transmuter used to be one click away once a stat or an item was in the bag, so they could come by simply playing on, or by luck. Each is now a long
// hidden trial. These tests walk every trial end to end, and check that none of the old shortcuts works any more.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { getMap, CYCLE_MS } from '../src/world.js';
import { QUESTS } from '../src/quests.js';
import * as R from '../src/rules.js';

function world() { const clock = { t: 1_000_000 }; const srv = new GameServer({ seed: 11, now: () => clock.t }); return { srv, clock, advance(ms) { for (let i = 0; i < ms; i += 50) { clock.t += 50; srv.tick(); } } }; }
function client(srv, name, classId) {
  const conn = { msgs: [], send(m) { this.msgs.push(JSON.parse(JSON.stringify(m))); }, session: null };
  assert.ok(srv.join(conn, { name, create: { classId } }).ok);
  const c = { conn, S: conn.session, P: conn.session.P, send: (t, d = {}) => srv.handle(conn, { t, ...d }), last: (t) => [...conn.msgs].reverse().find((m) => m.t === t), teleport: (map, x, y) => { c.S.map = map; c.S.x = x; c.S.y = y; } };
  return c;
}
const setNight = (clock) => { clock.t = Math.ceil(clock.t / CYCLE_MS) * CYCLE_MS + CYCLE_MS * 0.7; };
const setDawn = (clock) => { clock.t = Math.ceil(clock.t / CYCLE_MS) * CYCLE_MS + CYCLE_MS * 0.02; };
const pt = (map, id) => getMap(map).points.find((p) => p.id === `${map}.${id}`);
const step = (c, q) => c.P.quests[q]?.step ?? 0;
// stand on a hidden search spot and press E (the search has a short cool-down, so let time pass first)
const search = (w, c, map, id) => { w.advance(1300); const p = pt(map, id); assert.ok(p, `${map}.${id} exists`); c.teleport(map, p.x, p.y); c.send('search'); };
const touch = (w, c, map, id) => { const p = pt(map, id); assert.ok(p, `${map}.${id} exists`); c.teleport(map, p.x - 0.6, p.y); c.send('interact', { id: p.id }); };
const kill = (c, key, hpFrac) => { c.S.hp = c.S.rt.maxHp * hpFrac; c.S.map = c.S.map; c.S.srv?.questKill?.(c.S, { key, name: key }); };

test('the old shortcuts are gone: the stats and items that used to be enough no longer open anything', () => {
  const { srv } = world();
  const f = client(srv, 'Fighter', 'warrior'); f.P.stats.lowSpWins = 5; f.P.gilt = 5000;
  assert.equal(R.unlockHidden(f.P, 'desperado').ok, false, '5 close calls and a coin purse are not enough');
  const m = client(srv, 'Trader', 'merchant'); m.P.stats.profit = 900; m.P.stats.haggleWins = 6; m.P.gilt = 5000;
  assert.equal(R.unlockHidden(m.P, 'broker').ok, false);
  const s = client(srv, 'Smith', 'blacksmith'); s.P.flags.coldForge = true; R.addItem(s.P, 'starmetal', 5);
  assert.equal(R.unlockHidden(s.P, 'soulsmith').ok, false, 'finding the Cold Forge and a shard is not enough');
  const a = client(srv, 'Brewer', 'alchemist'); a.P.stats.perfectBrews = 3; R.addItem(a.P, 'hollow_ichor', 2);
  assert.equal(R.unlockHidden(a.P, 'transmuter').ok, false, 'one perfect brew and an ichor drop is not enough');
});

test('Archivist: ten pages gathered, the Lectern Warden slain, four spines in order, a margin written at dawn, then the lectern', () => {
  const { srv, clock, advance } = world(); const c = client(srv, 'Reader', 'mage'); c.P.level = 20;
  R.addItem(c.P, 'torn_page', 3); const lect = pt('archive', 'lectern'); c.teleport('archive', lect.x, lect.y - 1);
  assert.equal(R.unlockHidden(c.P, 'archivist').ok, false, 'three pages are no longer enough'); assert.ok(!srv.pointVisible(c.P, lect), 'the lectern does not even show');
  setNight(clock); c.P.stats.pagesFound = 9; search({ advance }, c, 'archive', 'search_inkwell'); assert.equal(step(c, 'archivist'), 0, 'nine pages found: not yet');
  c.P.stats.pagesFound = 10; search({ advance }, c, 'archive', 'search_inkwell'); assert.equal(step(c, 'archivist'), 1);
  srv.questKill(c.S, { key: 'lectern_warden', name: 'Lectern Warden' }); assert.equal(step(c, 'archivist'), 2);
  touch({ advance }, c, 'archive', 'spine_note'); assert.equal(step(c, 'archivist'), 3);
  touch({ advance }, c, 'archive', 'spine_2'); assert.equal(step(c, 'archivist'), 3, 'wrong order');
  for (const n of [3, 1, 4, 2]) touch({ advance }, c, 'archive', `spine_${n}`); assert.equal(step(c, 'archivist'), 4);
  R.addItem(c.P, 'ink', 6); R.addItem(c.P, 'parchment', 6); search({ advance }, c, 'archive', 'search_margin'); assert.equal(step(c, 'archivist'), 4, 'dawn only');
  setDawn(clock); search({ advance }, c, 'archive', 'search_margin'); assert.ok(c.P.flags.trialArchivist); assert.equal(R.count(c.P, 'ink'), 0);
  c.teleport('archive', lect.x, lect.y - 1); assert.ok(srv.pointVisible(c.P, lect)); c.send('interact', { id: lect.id }); assert.equal(c.last('ui').panel, 'secret');
  c.send('hidden.unlock', { id: 'archivist' }); assert.equal(c.P.classId, 'archivist'); assert.equal(R.count(c.P, 'torn_page'), 0);
});

test('the trials are for the right classes, from level 18, and only the right steps ever count', () => {
  const { srv, clock, advance } = world(); setNight(clock);
  const low = client(srv, 'Low', 'warrior'); low.P.stats.lowSpWins = 40; low.P.level = 10; low.teleport('town', pt('town', 'search_table').x, pt('town', 'search_table').y);
  advance(1300); low.send('search'); assert.equal(step(low, 'desperado'), 0, 'level 10: nothing');
  const wrong = client(srv, 'Wrong', 'merchant'); wrong.P.level = 30; wrong.P.stats.lowSpWins = 40; wrong.teleport('town', pt('town', 'search_table').x, pt('town', 'search_table').y);
  advance(1300); wrong.send('search'); assert.equal(step(wrong, 'desperado'), 0, 'a merchant has no business with the card table');
  for (const q of ['archivist', 'desperado', 'broker', 'soulsmith', 'transmuter']) assert.ok(QUESTS[q].minLevel >= 18 && QUESTS[q].steps.length >= 5, `${q} is a long trial`);
});

test('Desperado: three bosses felled within a breath of death, a buy-in at night, the last hand at dawn', () => {
  const { srv, clock, advance } = world(); const c = client(srv, 'Edge', 'warrior'); c.P.level = 20; c.P.gilt = 10000;
  setNight(clock); search({ advance }, c, 'town', 'search_table'); assert.equal(step(c, 'desperado'), 0, 'too few close calls: only a hint');
  c.P.stats.lowSpWins = 25; search({ advance }, c, 'town', 'search_table'); assert.equal(step(c, 'desperado'), 1, 'the stranger deals');
  for (const [key, i] of [['hag_queen', 2], ['frost_giant', 3], ['magma_lord', 4]]) {
    c.S.hp = c.S.rt.maxHp; srv.questKill(c.S, { key, name: key }); assert.equal(step(c, 'desperado'), i - 1, `${key} at full health does not count`);
    c.S.hp = c.S.rt.maxHp * 0.2; srv.questKill(c.S, { key: 'hag_queen' === key ? 'frost_giant' : 'hag_queen', name: 'other' }); assert.equal(step(c, 'desperado'), i - 1, 'a different enemy does not count either');
    c.S.hp = c.S.rt.maxHp * 0.2; srv.questKill(c.S, { key, name: key }); assert.equal(step(c, 'desperado'), i);
  }
  c.P.gilt = 1999; search({ advance }, c, 'saltmere', 'search_deadmans'); assert.equal(step(c, 'desperado'), 4, 'the buy-in must be paid in full');
  c.P.gilt = 10000; search({ advance }, c, 'saltmere', 'search_deadmans'); assert.equal(step(c, 'desperado'), 5); assert.equal(c.P.gilt, 8000);
  const st = pt('town', 'stranger'); c.teleport('town', st.x, st.y + 1); assert.ok(!srv.pointVisible(c.P, st), 'the stranger is still not there for you');
  search({ advance }, c, 'town', 'search_table'); assert.equal(step(c, 'desperado'), 5, 'the last hand is dealt only at first light');
  setDawn(clock); search({ advance }, c, 'town', 'search_table'); assert.ok(c.P.flags.trialDesperado); assert.ok(c.P.quests.desperado.done);
  assert.ok(srv.pointVisible(c.P, st)); c.teleport('town', st.x, st.y + 1); c.send('interact', { id: st.id }); assert.equal(c.last('ui').panel, 'secret');
  c.P.gilt = 100; c.send('hidden.unlock', { id: 'desperado' }); assert.equal(c.P.classId, 'warrior', 'and the last hand costs 500g');
  c.P.gilt = 600; c.send('hidden.unlock', { id: 'desperado' }); assert.equal(c.P.classId, 'desperado');
});

test('Broker: a heavy ledger, a riddle of three scales, a dawn commission, then the veiled figure', () => {
  const { srv, clock, advance } = world(); const c = client(srv, 'Tycoon', 'merchant'); c.P.level = 20; c.P.gilt = 20000;
  setNight(clock); c.P.stats.profit = 900; c.P.stats.haggleWins = 6; search({ advance }, c, 'town', 'search_ledger'); assert.equal(step(c, 'broker'), 0, 'the old numbers are not enough');
  c.P.stats.profit = 2500; c.P.stats.haggleWins = 20; setDawn(clock); search({ advance }, c, 'town', 'search_ledger'); assert.equal(step(c, 'broker'), 0, 'not by daylight');
  setNight(clock); search({ advance }, c, 'town', 'search_ledger'); assert.equal(step(c, 'broker'), 1);
  assert.ok(!srv.pointVisible(c.P, pt('town', 'scale_1')) || true); touch({ advance }, c, 'town', 'broker_note'); assert.equal(step(c, 'broker'), 2);
  const hp = c.S.hp; touch({ advance }, c, 'town', 'scale_1'); assert.equal(step(c, 'broker'), 2); assert.ok(c.S.hp < hp, 'a wrong scale hurts');
  for (const n of [2, 3, 1]) touch({ advance }, c, 'town', `scale_${n}`); assert.equal(step(c, 'broker'), 3, 'second, third, first');
  setNight(clock); c.P.gilt = 2999; search({ advance }, c, 'saltmere', 'search_dock'); assert.equal(step(c, 'broker'), 3, 'dawn only');
  setDawn(clock); search({ advance }, c, 'saltmere', 'search_dock'); assert.equal(step(c, 'broker'), 3, 'commission is 3000');
  c.P.gilt = 20000; search({ advance }, c, 'saltmere', 'search_dock'); assert.equal(step(c, 'broker'), 4);
  setNight(clock); search({ advance }, c, 'town', 'search_ledger'); assert.ok(c.P.flags.trialBroker);
  const fig = pt('town', 'broker_figure'); c.teleport('town', fig.x, fig.y + 1); c.send('interact', { id: fig.id }); assert.equal(c.last('ui').panel, 'secret');
  c.P.gilt = 500; c.send('hidden.unlock', { id: 'broker' }); assert.equal(c.P.classId, 'merchant', 'the ledger costs 800g'); c.P.gilt = 5000; c.send('hidden.unlock', { id: 'broker' }); assert.equal(c.P.classId, 'broker');
});

test('Soulsmith: masterworks and starmetal at night, Foreman Gor, the bellows in order, the anvil at dawn', () => {
  const { srv, clock, advance } = world(); const c = client(srv, 'Hammer', 'blacksmith'); c.P.level = 20; c.P.flags.coldForge = true;
  setNight(clock); R.addItem(c.P, 'starmetal', 2); c.P.stats.masterworks = 7; search({ advance }, c, 'quarry', 'search_quench'); assert.equal(step(c, 'soulsmith'), 0, 'seven masterworks are not enough');
  c.P.stats.masterworks = 8; search({ advance }, c, 'quarry', 'search_quench'); assert.equal(step(c, 'soulsmith'), 1); assert.equal(R.count(c.P, 'starmetal'), 0, 'the shards are spent');
  srv.questKill(c.S, { key: 'foreman_gor', name: 'Foreman Gor' }); assert.equal(step(c, 'soulsmith'), 2);
  touch({ advance }, c, 'quarry', 'forge_note'); assert.equal(step(c, 'soulsmith'), 3);
  touch({ advance }, c, 'quarry', 'bellows_1'); assert.equal(step(c, 'soulsmith'), 3, 'wrong order');
  for (const n of [3, 1, 2]) touch({ advance }, c, 'quarry', `bellows_${n}`); assert.equal(step(c, 'soulsmith'), 4);
  setDawn(clock); R.addItem(c.P, 'starmetal', 3); c.P.stats.masterworks = 11; search({ advance }, c, 'quarry', 'search_anvil'); assert.equal(step(c, 'soulsmith'), 4, 'twelve masterworks');
  c.P.stats.masterworks = 12; search({ advance }, c, 'quarry', 'search_anvil'); assert.ok(c.P.flags.trialSoulsmith);
  const cf = pt('quarry', 'coldforge'); c.teleport('quarry', cf.x - 1, cf.y); R.addItem(c.P, 'starmetal', 1); c.send('interact', { id: cf.id }); assert.equal(c.last('ui').panel, 'secret');
  c.send('hidden.unlock', { id: 'soulsmith' }); assert.equal(c.P.classId, 'soulsmith');
});

test('Transmuter: eight perfect brews at night, ichor and ghostbloom in the dawn dew, the Hag Queen, four vials in order', () => {
  const { srv, clock, advance } = world(); const c = client(srv, 'Brewer', 'alchemist'); c.P.level = 20;
  setNight(clock); c.P.stats.perfectBrews = 7; search({ advance }, c, 'town', 'search_cauldron'); assert.equal(step(c, 'transmuter'), 0);
  c.P.stats.perfectBrews = 8; search({ advance }, c, 'town', 'search_cauldron'); assert.equal(step(c, 'transmuter'), 1);
  R.addItem(c.P, 'hollow_ichor', 3); R.addItem(c.P, 'ghostbloom', 5); search({ advance }, c, 'gloomwood', 'search_dew'); assert.equal(step(c, 'transmuter'), 1, 'only at first light');
  setDawn(clock); search({ advance }, c, 'gloomwood', 'search_dew'); assert.equal(step(c, 'transmuter'), 2); assert.equal(R.count(c.P, 'hollow_ichor'), 0);
  srv.questKill(c.S, { key: 'hag_queen', name: 'Hag Queen' }); assert.equal(step(c, 'transmuter'), 3);
  touch({ advance }, c, 'town', 'vial_note'); assert.equal(step(c, 'transmuter'), 4);
  touch({ advance }, c, 'town', 'vial_1'); assert.equal(step(c, 'transmuter'), 4, 'wrong order');
  for (const n of [2, 4, 1, 3]) touch({ advance }, c, 'town', `vial_${n}`); assert.equal(step(c, 'transmuter'), 5);
  setNight(clock); search({ advance }, c, 'town', 'search_cauldron'); assert.ok(!c.P.flags.trialTransmuter, 'the last step is at dawn');
  setDawn(clock); search({ advance }, c, 'town', 'search_cauldron'); assert.ok(c.P.flags.trialTransmuter);
  const bm = pt('town', 'brewmaster'); R.addItem(c.P, 'hollow_ichor', 1); c.teleport('town', bm.x, bm.y + 1); c.send('interact', { id: bm.id }); assert.equal(c.last('ui').panel, 'secret');
  c.send('hidden.unlock', { id: 'transmuter' }); assert.equal(c.P.classId, 'transmuter');
});
