// Starmetal in a SOLO world: a hidden quest wakes the fallen star in the Whispering Quarry for any class. Multiplayer never sees it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import * as R from '../src/rules.js';
import { getMap, isNight } from '../src/world.js';
import { QUESTS, questDone } from '../src/quests.js';

const DAY = 86400000;
const mk = (solo, cls = 'warrior') => {
  const clock = { t: 5 * DAY }; for (let i = 0; i < 2000 && !isNight(clock.t); i++) clock.t += 60000;   // start at night
  const srv = new GameServer({ seed: 9, now: () => clock.t, solo }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Wanderer', create: { classId: cls } }).ok); const S = conn.session; S.P.level = 10; S.P.items.coal = 0; return { srv, S, conn, clock };
};
const quarry = getMap('quarry'), spot = quarry.points.find((p) => p.id === 'quarry.search_scorch'), star = quarry.points.find((p) => p.id === 'quarry.starfall');
const toasts = (conn) => conn.msgs.filter((m) => m.t === 'toast').map((m) => m.msg);

test('the star quest is defined and its spot stands on open ground', () => {
  assert.ok(QUESTS.starquest?.solo && spot && star); assert.equal(R.count(R.newPlayer({ id: 'a', name: 'A', classId: 'warrior' }), 'starmetal'), 0);
  assert.ok(quarry.points.filter((p) => p.id !== spot.id && Math.hypot(p.x - spot.x, p.y - spot.y) < 1.2).length === 0, 'no other point within search reach');
});

test('solo, any class: scorched stones (night) → slag brute → coal on the star → 2 starmetal, then the star keeps shedding shards', () => {
  for (const cls of ['warrior', 'mage', 'merchant']) {
    const { srv, S, conn, clock } = mk(true, cls); assert.notEqual(R.craftFamily(S.P), 'blacksmith');
    srv.travel(S, 'quarry', star.x - 1, star.y); assert.equal(srv.pointVisible(S.P, star), false, 'the star is not there for you yet');
    srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 0, 'prying at a star you have not woken gives nothing');
    // 1: by day the stones say come back at night; at night they give up their secret
    srv.travel(S, 'quarry', spot.x, spot.y); const day = clock.t; while (isNight(clock.t)) clock.t += 60000; S.searchAt = 0; srv.on_search(S);
    assert.equal(S.P.quests?.starquest?.step ?? 0, 0, 'daylight: nothing'); assert.ok(toasts(conn).some((m) => /only shows itself at night/.test(m)));
    clock.t = day; S.searchAt = 0; srv.on_search(S); assert.equal(S.P.quests.starquest.step, 1, 'night: the glass');
    // 2: the Slag Brute (killing any other creature does nothing)
    srv.questKill(S, { key: 'rock_hound' }); assert.equal(S.P.quests.starquest.step, 1); srv.questKill(S, { key: 'slag_brute' }); assert.equal(S.P.quests.starquest.step, 2);
    // 3: the star is now there to touch, and wants coal
    srv.travel(S, 'quarry', star.x - 1, star.y); assert.equal(srv.pointVisible(S.P, star), true);
    srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 0, 'no coal, no star'); assert.ok(toasts(conn).some((m) => /five coal/.test(m)));
    R.addItem(S.P, 'coal', 6); const g0 = S.P.gilt; srv.on_interact(S, { id: star.id });
    assert.equal(R.count(S.P, 'starmetal'), 2); assert.equal(R.count(S.P, 'coal'), 1); assert.equal(S.P.gilt, g0 + 300); assert.ok(questDone(S.P, 'starquest')); assert.ok(S.P.titles.includes('Star-Touched')); assert.equal(S.P.flags.starSeen, true);
    // afterwards: a shard every few minutes
    srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 3, 'the awake star sheds a shard'); srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 3, 'then it needs time');
    clock.t += 5 * 60000; srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 4);
    assert.ok(S.P.qlog.filter((e) => e.q === 'starquest').length === 3, 'the journal has all three entries');
  }
});

test('multiplayer: no star quest, no star, whatever you do', () => {
  const { srv, S, conn, clock } = mk(false); assert.equal(srv.solo, false);
  srv.travel(S, 'quarry', spot.x, spot.y); S.searchAt = 0; srv.on_search(S); assert.equal(S.P.quests?.starquest, undefined, 'the stones are just stones');
  S.P.quests = { starquest: { step: 2 } }; R.addItem(S.P, 'coal', 9); srv.travel(S, 'quarry', star.x - 1, star.y);
  assert.equal(srv.pointVisible(S.P, star), false); srv.questKill(S, { key: 'slag_brute' }); assert.equal(S.P.quests.starquest.step, 2);
  srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 0); assert.equal(R.count(S.P, 'coal'), 9, 'nothing consumed');
  S.P.flags.starSeen = true; assert.equal(srv.pointVisible(S.P, star), false, 'even a stray flag opens nothing online');
  srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 0);
  void conn; void clock;
});

test('a Blacksmith still reaches the star through the Cold Forge, as before (solo or online)', () => {
  for (const solo of [true, false]) {
    const { srv, S } = mk(solo, 'blacksmith'); S.P.flags.coldForge = true; srv.travel(S, 'quarry', star.x - 1, star.y);
    assert.equal(srv.pointVisible(S.P, star), true); srv.on_interact(S, { id: star.id }); assert.equal(R.count(S.P, 'starmetal'), 1);
  }
});
