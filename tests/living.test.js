import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { getMap, blockedAt, dist, MAP_IDS } from '../src/world.js';
import { ZONES } from '../src/data.js';
import { folkFor, folkPos, folkNow, FOLK_KINDS, route } from '../src/living.js';
import * as R from '../src/rules.js';

function world() {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 7, now: () => clock.t });
  const advance = (ms, step = 50) => { for (let i = 0; i < ms; i += step) { clock.t += step; srv.tick(); } };
  return { srv, clock, advance };
}
function client(srv, name, classId = 'warrior') {
  const conn = { msgs: [], send(m) { this.msgs.push(JSON.parse(JSON.stringify(m))); }, session: null }, res = srv.join(conn, { name, create: { classId } }); assert.ok(res.ok, res.error);
  const c = { conn, S: conn.session, P: conn.session.P, send: (t, d = {}) => srv.handle(conn, { t, ...d }), last: (t) => [...conn.msgs].reverse().find((m) => m.t === t), all: (t) => conn.msgs.filter((m) => m.t === t), clear: () => { conn.msgs.length = 0; }, teleport: (map, x, y) => { c.S.map = map; c.S.x = x; c.S.y = y; } };
  c.P.level = 30; srv.recalc(c.S); c.S.hp = c.S.rt.maxHp; return c;
}
const toasts = (c) => c.all('toast').map((m) => m.msg).join(' | ');
const nearTo = (m, x, y) => { for (const [dx, dy] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [1.4, 1.4], [-1.4, -1.4]]) if (!blockedAt(m, x + dx, y + dy, 0.3)) return [x + dx, y + dy]; return [x, y]; };

test('every village has people, and they only ever stand where a person can stand, whatever the time or event', () => {
  let checked = 0;
  for (const id of ['town', 'greenmeadow', 'frostpeak', 'saltmere', 'emberwaste']) {
    const folk = folkFor(id); if (!folk.length) continue; const m = getMap(id); assert.ok(folk.some((f) => f.kind === 'elder'), `${id} has an elder`);
    for (const f of folk) for (const ctx of [null, { raid: { t0: 1_020_000 } }, { festival: { t0: 1_020_000 } }]) for (let t = 0; t < 8 * 60000; t += 3000) { const p = folkPos(f, 1_000_000 + t, ctx); checked++; if (!p.hidden) assert.ok(!blockedAt(m, p.x, p.y, 0.05), `${f.id} (${f.kind}) is inside something at ${t}`); }
  }
  assert.ok(checked > 1000);
});
test('villagers keep a day: out on their rounds by day, indoors through the night, and the server and clients agree on where they are', () => {
  const folk = folkFor('town').filter((f) => f.door); assert.ok(folk.length >= 3);
  const day = 1_000_000 + 0.2 * 480000 - (1_000_000 % 480000) + 480000, night = day + 0.35 * 480000;           // phase ~0.28 (day) and ~0.63 (night)
  let out = 0, inside = 0; for (const f of folk) { if (!folkPos(f, day).hidden) out++; if (folkPos(f, night).hidden) inside++; }
  assert.ok(out >= folk.length - 1 && inside >= folk.length - 1, `day out=${out} night inside=${inside}`);
  for (const f of folk) assert.deepEqual(folkPos(f, 1_234_567), folkPos(f, 1_234_567));
});
test('the peddler really walks the road: he is at the village at one time and out along the road at another', () => {
  const f = folkFor('greenmeadow').find((x) => x.kind === 'peddler'); assert.ok(f, 'greenmeadow has a peddler'); const pts = []; for (let t = 0; t < f.tl.total; t += 4000) pts.push(folkPos(f, 1_000_000 + t));
  const far = Math.max(...pts.map((p) => dist(p.x, p.y, f.center[0], f.center[1]))); assert.ok(far > 12, `walks ${far.toFixed(0)} tiles out`);
  assert.ok(pts.some((p) => p.moving) && pts.some((p) => !p.moving));
});

test('berry bushes, fairy rings and hives pay out once and then need time; the cook fire makes a meal of a fish', () => {
  const { srv, clock } = world(), a = client(srv, 'Forager'), m = getMap('greenmeadow'); a.teleport('greenmeadow', 20, 20);
  const bush = m.decor.find((d) => d.kind === 'berrybush'), id = `dec:${bush.x},${bush.y}`, [px, py] = nearTo(m, bush.x + 0.5, bush.y + 0.5); a.teleport('greenmeadow', px, py);
  a.send('interact', { id }); assert.ok(R.count(a.P, 'berries') >= 2, 'berries picked'); const n = R.count(a.P, 'berries'); a.send('interact', { id }); assert.equal(R.count(a.P, 'berries'), n, 'a bush does not refill at once');
  clock.t += 8 * 60000; a.send('interact', { id }); assert.ok(R.count(a.P, 'berries') > n, 'and it does after a while');
  const fire = m.decor.find((d) => d.kind === 'cookfire'), [fx, fy] = nearTo(m, fire.x + 0.5, fire.y + 0.5); a.teleport('greenmeadow', fx, fy); R.addItem(a.P, 'fish', 1); a.S.hp = 10;
  a.send('interact', { id: `dec:${fire.x},${fire.y}` }); assert.equal(R.count(a.P, 'fish'), 0, 'the fish was cooked'); assert.ok(a.S.hp > 10 && a.S.buff?.id === 'fed', 'and fed you');
});
test('fishing is a two-step: cast, wait for the bite, then reel it in in time; too early or too late loses the fish', () => {
  const { srv, advance } = world(), a = client(srv, 'Angler'), m = getMap('greenmeadow'), spot = m.decor.find((d) => d.kind === 'fishspot'); assert.ok(spot, 'there is a fishing spot');
  const id = `dec:${spot.x},${spot.y}`, bank = [[0, -2], [0, 2], [-2, 0], [2, 0], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => [spot.x + 0.5 + dx, spot.y + 0.5 + dy]).find(([x, y]) => !blockedAt(m, x, y, 0.3)); a.teleport('greenmeadow', bank[0], bank[1]);
  a.send('interact', { id }); assert.ok(a.S.fish, 'line is cast'); a.send('interact', { id }); assert.ok(/spooks/.test(toasts(a)) && !a.S.fish, 'too early');
  a.clear(); advance(1600); a.send('interact', { id }); assert.ok(a.S.fish, 'cast again'); advance(7000); assert.ok(/bite/i.test(toasts(a)), 'a bite is announced'); advance(2500); assert.ok(!a.S.fish, 'it got away while nobody was looking');
  for (let i = 0; i < 4 && !a.P.stats.fished; i++) { advance(1600); a.send('interact', { id }); a.S.fish.bite = srv.now() + 300; advance(400); a.send('interact', { id }); }
  assert.ok(a.P.stats.fished >= 1, 'reeling in on time lands something');
});

test('the elder gives a daily errand: gather, slay or deliver; it can be accepted, completed and paid once a day', () => {
  const { srv, clock } = world(), a = client(srv, 'Helper'), m = getMap('greenmeadow'), elder = folkFor('greenmeadow').find((f) => f.kind === 'elder');
  const stand = () => { const p = folkPos(elder, srv.now(), null); const [x, y] = nearTo(m, p.x, p.y); a.teleport('greenmeadow', x, y); return p; };
  stand(); a.clear(); a.send('interact', { id: elder.id }); const d = a.last('ui'); assert.equal(d.panel, 'dialog'); assert.ok(d.actions?.[0]?.msg.op === 'accept');
  a.send('errand', { op: 'accept', id: elder.id }); const e = a.P.errands.greenmeadow; assert.ok(e && !e.done, 'accepted'); const gold0 = a.P.gilt;
  if (e.kind === 'gather') R.addItem(a.P, e.item, e.n); else if (e.kind === 'slay') for (let i = 0; i < e.n; i++) srv.livingKill(a.S, { map: 'greenmeadow', temp: false }); else { const t = folkFor('greenmeadow').find((f) => f.id === e.tgt); assert.ok(t, 'a delivery has a recipient'); const p = folkPos(t, srv.now(), null); const [x, y] = nearTo(m, p.x, p.y); a.teleport('greenmeadow', x, y); a.send('interact', { id: t.id }); assert.ok(e.delivered, 'the message was delivered'); }
  stand(); a.send('errand', { op: 'claim', id: elder.id }); assert.ok(e.done && a.P.gilt > gold0, `paid (${e.kind})`);
  a.clear(); a.send('errand', { op: 'claim', id: elder.id }); assert.equal(a.P.gilt, gold0 + e.gold, 'not paid twice');
  clock.t += 24 * 3600000; stand(); a.send('interact', { id: elder.id }); assert.ok(a.last('ui').actions?.[0], 'a new errand the next day');
});
test('you cannot talk to someone who is not beside you or who is indoors', () => {
  const { srv } = world(), a = client(srv, 'Far'), elder = folkFor('greenmeadow').find((f) => f.kind === 'elder'); a.teleport('greenmeadow', 3, 3); a.clear(); a.send('interact', { id: elder.id }); assert.ok(!a.last('ui'), 'too far to talk'); assert.ok(/closer/i.test(toasts(a)));
});

// ── help requests: a villager needs a hand, and you go and do something about it ──────────────────────────────────────────────────────────────────────
import { helperIds } from '../src/server/help.js';
const helperOf = (srv, map) => { const slot = srv.helpSlot(); const id = helperIds(map, slot)[0]; return id ? folkFor(map).find((f) => f.id === id) : null; };
// walk up to a villager at a moment when they are standing about outdoors
function reach(srv, a, f, map) { const m = getMap(map); for (let k = 0; k < 400; k++) { const p = folkPos(f, srv.now(), null); if (!p.hidden) { const [x, y] = nearTo(m, p.x, p.y); a.teleport(map, x, y); return p; } srv.now = () => srv.now0 + k * 7000; } return null; }
test('help requests: every half hour one or two villagers need help, the same ones for everyone, and the rest of the village does not', () => {
  const { srv } = world(), slot = srv.helpSlot();
  for (const map of ['greenmeadow', 'town', 'frostpeak']) { const ids = helperIds(map, slot); assert.ok(ids.length >= 1 && ids.length <= 2, `${map}: ${ids.length}`); assert.deepEqual(ids, helperIds(map, slot), 'deterministic'); for (const id of ids) assert.ok(['villager', 'child', 'guard'].includes(folkFor(map).find((f) => f.id === id).kind), 'not the elder, bard or peddler'); }
  const seen = new Set(); for (let k = 0; k < 40; k++) for (const id of helperIds('greenmeadow', slot + k)) seen.add(id); assert.ok(seen.size >= 2, 'it rotates between people');
});
function completeRequest({ srv, a, b, advance }, map, f) {
  assert.ok(reach(srv, a, f, map), 'found them'); a.clear(); b.clear();
  a.send('interact', { id: f.id }); const d = a.last('ui'); assert.equal(d.panel, 'dialog'); const acc = d.actions?.find((x) => x.msg.op === 'accept'); assert.ok(acc, `${map}: an offer`);
  a.send('help', acc.msg); const h = a.P.help; assert.ok(h && h.folk === f.id, 'accepted'); assert.ok(a.all('toast').some((m) => /Request accepted/.test(m.msg)));
  assert.equal(b.all('announce').length, 0, 'nobody else is told'); advance(1200);
  assert.ok(a.all('snap').some((x) => x.hq && /Helping/.test(x.hq.ti)), 'the tracker'); assert.ok(!b.all('snap').some((x) => x.hq), 'a bystander has no tracker');
  const gold0 = a.P.gilt;
  if (h.kind === 'gather') R.addItem(a.P, h.item, h.n);
  else if (h.kind === 'pests') for (let i = 0; i < h.n; i++) srv.helpKill(a.S, { map, key: h.mk, temp: false, x: a.S.x, y: a.S.y });
  else if (h.kind === 'deliver') { const t = folkFor(map).find((q) => q.id === h.tgt); const p = reach(srv, a, t, map); assert.ok(p); a.send('interact', { id: t.id }); assert.ok(h.delivered); }
  else {
    const act = srv.actors.find((x) => x.owner === a.S.id); assert.ok(act, `${h.kind}: an object in the world`); assert.ok(!b.all('snap').at(-1)?.ac?.length, 'only the owner sees it');
    a.teleport(map, act.x - 1, act.y);
    if (h.kind === 'rescue') { a.send('interact', { id: `ev:${act.id}` }); assert.ok(!h.found, 'the bandits hold them'); for (const mob of srv.mobs.filter((x) => x.hq === h.id)) { mob.threat[a.S.id] = srv.now(); mob.hp = 0; srv.killMob(mob); } assert.ok(h.cleared, 'the bandits are down'); }
    a.send('interact', { id: `ev:${act.id}` });
    if (h.kind === 'lostpet') {                                                  // walk it home in steps, the way a player would; it follows in your footsteps
      assert.ok(h.following, 'it follows'); const f2 = folkFor(map).find((q) => q.id === h.folk);
      for (let i = 0; i < 300 && !h.ready; i++) { const p = folkPos(f2, srv.now(), null); if (p.hidden) break; const dx = p.x - a.S.x, dy = p.y - a.S.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, 2.4 / d); const [x, y] = nearTo(getMap(map), a.S.x + dx * k, a.S.y + dy * k); a.teleport(map, x, y); advance(700); }
    }
    assert.ok(h.ready || h.found, `${h.kind}: done`);
  }
  assert.ok(srv.helpIsReady(a.P, h), `${h.kind}: ready to report`); assert.ok(srv.helpSnap(a.S, srv.now()).hp?.some(([id, t]) => id === f.id && t === 'done'), 'a ? over the villager'); advance(100);
  assert.ok(reach(srv, a, f, map)); a.clear(); a.send('interact', { id: f.id }); const cl = a.last('ui').actions?.find((x) => x.msg.op === 'claim'); assert.ok(cl, 'claim offered'); a.send('help', cl.msg);
  assert.ok(a.P.gilt > gold0 && !a.P.help && a.P.stats.helped >= 1, `${h.kind}: paid`); const g1 = a.P.gilt; a.send('help', cl.msg); assert.equal(a.P.gilt, g1, 'not twice');
  a.clear(); a.send('interact', { id: f.id }); assert.ok(!a.last('ui').actions?.some((x) => x.msg.op === 'accept'), 'done with them for this half hour');
  return h.kind;
}
test('help requests: accepting, doing the thing and reporting back pays once, and nothing is announced to anyone', () => {
  const { srv, clock, advance } = world(), a = client(srv, 'Helper'), b = client(srv, 'Bystander'), ctx = { srv, a, b, advance }; srv.now0 = clock.t; b.teleport('frostpeak', 20, 20);
  for (const map of ['greenmeadow', 'town']) { const f = helperOf(srv, map); assert.ok(f, `${map}: somebody needs help`); srv.now = () => clock.t; completeRequest(ctx, map, f); clock.t += 3 * 3600000; srv.now = () => clock.t; srv.now0 = clock.t; }
});
test('help requests: every kind of request can be completed (lost item, lost pet, rescue, pests, gather, deliver)', () => {
  const { srv, clock, advance } = world(), a = client(srv, 'Helper'), b = client(srv, 'Bystander'), ctx = { srv, a, b, advance }; b.teleport('frostpeak', 20, 20); const got = new Set();
  const maps = ['greenmeadow', 'town', 'saltmere', 'gloomwood', 'sunscorch', 'frostpeak', 'mistfen', 'ironhold'], want = ['lostitem', 'lostpet', 'rescue', 'pests', 'gather', 'deliver'];
  outer: for (let slot = 1000; slot < 1100; slot++) for (const map of maps) for (const id of helperIds(map, slot)) {
    const f = folkFor(map).find((q) => q.id === id), kind = srv.helpOffer(map, f, slot).kind; if (got.has(kind)) continue;
    clock.t = Math.max(clock.t, slot * 1800000 + 180000); srv.now = () => clock.t; srv.now0 = clock.t; a.P.help = null; a.P.helpDone = {}; got.add(completeRequest(ctx, map, f)); if (got.size === want.length) break outer;
  }
  assert.deepEqual([...got].sort(), [...want].sort());
});
test('help requests: only one at a time, you can give it up, and it lapses; the elder errand and everything else still work', () => {
  const { srv, clock, advance } = world(), a = client(srv, 'Helper'); srv.now0 = clock.t; srv.now = () => clock.t;
  const f = helperOf(srv, 'greenmeadow'); reach(srv, a, f, 'greenmeadow'); a.send('interact', { id: f.id }); a.send('help', { op: 'accept', id: f.id }); const h = a.P.help; assert.ok(h);
  const other = folkFor('greenmeadow').find((q) => q.id !== f.id && q.kind === 'villager' && helperIds('greenmeadow', srv.helpSlot()).includes(q.id)); if (other) { reach(srv, a, other, 'greenmeadow'); a.send('help', { op: 'accept', id: other.id }); assert.equal(a.P.help, h, 'one at a time'); }
  reach(srv, a, f, 'greenmeadow'); a.send('help', { op: 'abandon', id: f.id }); assert.equal(a.P.help, null, 'given up'); assert.equal(srv.actors.filter((x) => x.owner === a.S.id).length, 0, 'its objects are cleaned up');
  a.send('help', { op: 'accept', id: f.id }); assert.ok(a.P.help); clock.t += 51 * 60000; srv.now = () => clock.t; advance(100); assert.equal(a.P.help, null, 'lapsed'); assert.equal(srv.mobs.filter((x) => x.hq).length, 0);
  a.send('help', { op: 'claim', id: f.id }); assert.ok(true);
});
test('the old world events are gone: nothing starts by itself, nothing is announced to the whole world', () => {
  const { srv, advance } = world(), a = client(srv, 'Watcher'); a.teleport('greenmeadow', 30, 30); a.clear(); advance(15 * 60000, 500);
  assert.equal(a.all('announce').filter((m) => /Caravan|Raiders|Festival|Child|Ambush/i.test(m.title)).length, 0); assert.equal(srv.events, undefined); assert.equal(typeof srv.startRandomEvent, 'undefined');
});
test('building detail: every door that opens onto ground has a doormat, lanterns beside it where there is wall, and shops hang the sign of their trade', () => {
  let doors = 0, mats = 0, signs = 0;
  for (const id of ['town', 'greenmeadow', 'frostpeak', 'saltmere']) {
    const m = getMap(id); for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) if (m.tiles[y * m.w + x] === 10 && [0, 1, 7, 11].includes(m.tiles[(y + 1) * m.w + x])) { doors++; if (m.decor.some((d) => d.kind === 'doormat' && d.x === x && d.y === y + 1)) mats++; }
    signs += m.decor.filter((d) => d.kind === 'shopsign').length; for (const d of m.decor.filter((q) => ['walllamp', 'shopsign', 'windowbox', 'doormat'].includes(q.kind))) assert.ok(!d.solid, `${d.kind} must not block anything`);
  }
  assert.ok(doors >= 5 && mats >= doors - 1, `${mats}/${doors} doors have a mat`); assert.ok(signs >= 2, 'shops have their signs');
});
test('no village can freeze the game: the peddler\'s route search always finishes (the Archipelago hub used to loop for ever)', () => {
  for (const id of ['rlm_reef_00', 'rlm_gear_00', 'rlm_spore_00', 'rlm_wyrm_00', 'rlm_star_00', 'saltmere', 'sunscorch']) { const t = Date.now(); folkFor(id); assert.ok(Date.now() - t < 5000, `${id} took ${Date.now() - t} ms`); }
  const m = getMap('rlm_reef_00'), rt = route(m, [54, 77], [6, 58]); assert.ok(rt === null || rt.length >= 2);
});
